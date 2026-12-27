-- 0.7 • Cross-project agenda and task discussion.

begin;

set local search_path = pg_catalog;

-- Due dates use each board's local calendar. Never return a board or a roster
-- just to populate the overview.
create function tracker_internal.today() returns jsonb
language sql stable set search_path='' as $$
  with boards as materialized (
    select p.id,p.plan,(current_timestamp at time zone (p.plan#>>'{project,timeZone}'))::date as today
    from tracker_internal.project_memberships m join tracker_internal.projects p on p.id=m.project_id
    where m.user_id=auth.uid() and p.archived_at is null
  )
  select jsonb_build_object('tasks',coalesce(jsonb_agg(jsonb_build_object(
     'projectId',b.id,'project',b.plan#>>'{project,name}','taskId',t->>'id','title',t->>'title',
     'due',t->>'dueDate','late',(t->>'dueDate')::date < b.today,'blocked',exists (
       select 1 from jsonb_array_elements(b.plan->'tasks') d where t->'dependsOn' ? (d->>'id') and d->>'status'<>'done'
     )
  ) order by t->>'dueDate',b.id,t->>'id'),'[]'::jsonb))
  from boards b cross join lateral jsonb_array_elements(b.plan->'tasks') t
  where t->>'status'<>'done' and (t->>'dueDate')::date<=b.today
$$;

-- Discussion is scoped to a board and task. It is never part of plan JSON,
-- templates, usage events or the text sent to a planner.
create table tracker_internal.task_comments (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references tracker_internal.projects on delete cascade,
  task_id text not null,
  author uuid references auth.users on delete set null,
  nonce uuid not null,
  message text not null check(char_length(btrim(message)) between 1 and 1500),
  mentions uuid[] not null default '{}' check(cardinality(mentions)<=5),
  created_at timestamptz not null default clock_timestamp(),
  unique(author,nonce)
);
create index discussion_order on tracker_internal.task_comments(project_id,task_id,created_at desc,id desc);
create index discussion_rate on tracker_internal.task_comments(author,created_at desc);
alter table tracker_internal.task_comments enable row level security;
revoke all on tracker_internal.task_comments from public,anon,authenticated;
alter table tracker_internal.activity drop constraint activity_kind_check,
  add constraint activity_kind_check check(kind in ('joined','paired','declined','unpaired','assigned','ready','updated','progress','completed','reopened','archived','restored','milestone','mention')),
  add column comment_id uuid references tracker_internal.task_comments on delete cascade;
create index mention_activity on tracker_internal.activity(comment_id) where comment_id is not null;

create function tracker_internal.prune_comments() returns trigger
language plpgsql set search_path='' as $$
begin
  delete from tracker_internal.task_comments c where c.project_id=new.id
    and not exists (select 1 from jsonb_array_elements(new.plan->'tasks') t where t->>'id'=c.task_id);
  return new;
end $$;
create trigger prune_task_comments after update of plan on tracker_internal.projects
for each row when (old.plan is distinct from new.plan) execute function tracker_internal.prune_comments();

create function tracker_internal.discussion(op text,body jsonb) returns jsonb
language plpgsql set search_path='' as $$
declare
  actor uuid:=auth.uid(); pid uuid:=(body->>'id')::uuid; tid text:=body->>'taskId';
  board tracker_internal.projects; member tracker_internal.project_memberships; subject_name text;
  previous tracker_internal.task_comments; cid uuid; msg text; targets uuid[];
  page_at timestamptz:=(body->>'beforeAt')::timestamptz; page_id uuid:=(body->>'beforeId')::uuid;
  members jsonb; items jsonb; write_ok boolean;
begin
  if (page_at is null)<>(page_id is null) or octet_length(body::text)>12000 then raise exception 'invalid_request'; end if;
  if op='discussion' then
    select * into board from tracker_internal.projects where id=pid;
  else
    -- The same lock serializes task deletion, membership changes and mentions.
    select * into board from tracker_internal.projects where id=pid for update;
  end if;
  member:=tracker_internal.access_for(pid);
  if member.role is null or board.id is null then raise exception 'forbidden'; end if;
  select t->>'title' into subject_name from jsonb_array_elements(board.plan->'tasks') t where t->>'id'=tid;
  if subject_name is null then raise exception 'stale'; end if;
  write_ok:=member.role<>'viewer' and board.archived_at is null;
  if op<>'discussion' and not write_ok then raise exception 'forbidden'; end if;
  if op='comment' then
    if jsonb_typeof(body->'message') is distinct from 'string' or jsonb_typeof(body->'mentions') is distinct from 'array'
       or body->>'requestId' is null then raise exception 'invalid_request'; end if;
    msg:=btrim(body->>'message',E' \r\n\t');
    if char_length(msg) not between 1 and 1500 or msg ~ U&'[\202A-\202E\2066-\2069]' or jsonb_array_length(body->'mentions')>5
      then raise exception 'invalid_request'; end if;
    select coalesce(array_agg(distinct uid order by uid),'{}') into targets from (
      select value::uuid as uid from jsonb_array_elements_text(body->'mentions')
    ) x;
    if exists (select 1 from unnest(targets) who where who=actor or not exists (
      select 1 from tracker_internal.project_memberships m where m.project_id=pid and m.user_id=who
    )) then raise exception 'invalid_mention'; end if;
    select * into previous from tracker_internal.task_comments where author=actor and nonce=(body->>'requestId')::uuid;
    if previous.id is not null then
      if (previous.project_id,previous.task_id,previous.message,previous.mentions) is distinct from
        (pid,tid,msg,targets) then raise exception 'invalid_request'; end if;
    else
      if (select count(*) from tracker_internal.task_comments where author=actor and created_at>now()-interval '1 minute')>=20
        then raise exception 'comment_rate'; end if;
      insert into tracker_internal.task_comments(project_id,task_id,author,nonce,message,mentions)
      values(pid,tid,actor,(body->>'requestId')::uuid,msg,targets) returning id into cid;
      insert into tracker_internal.activity(project_id,recipient,actor,kind,task_id,subject,comment_id)
        select pid,who,actor,'mention',tid,subject_name,cid from unnest(targets) who;
    end if;
  elsif op='delete_comment' then
    delete from tracker_internal.task_comments c where c.project_id=pid and c.task_id=tid and c.id=(body->>'commentId')::uuid
      and (c.author=actor or member.role='owner');
    if not found then raise exception 'forbidden'; end if;
  elsif op<>'discussion' then raise exception 'invalid_request'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',m.user_id,'me',m.user_id=actor,
    'name',coalesce(nullif(pr.display_name,'Member'),nullif(left(split_part(u.email,'@',1),32),''),'Member'),
    'person',ident.j->>'name') order by m.joined_at,m.user_id),'[]') into members
    from tracker_internal.project_memberships m
    left join tracker_internal.profiles pr on pr.id=m.user_id
    left join auth.users u on u.id=m.user_id
    left join lateral (select j from jsonb_array_elements(board.plan->'people') j where j->>'id'=m.person_id) ident on true
    where m.project_id=pid;
  select coalesce(jsonb_agg(jsonb_build_object('id',a.id,'author',a.author,'message',a.message,'mentions',a.mentions,
    'at',a.created_at,'deletable',write_ok and (a.author is not distinct from actor or member.role='owner'))
    order by a.created_at desc,a.id desc),'[]') into items
    from (select * from tracker_internal.task_comments c where c.project_id=pid and c.task_id=tid
      and (page_at is null or (c.created_at,c.id)<(page_at,page_id))
      order by c.created_at desc,c.id desc limit 31) a;
  return jsonb_build_object('members',members,'items',items-30,'more',jsonb_array_length(items)>30,'canWrite',write_ok);
end $$;
revoke all on function tracker_internal.today(),tracker_internal.prune_comments(),tracker_internal.discussion(text,jsonb) from public,anon,authenticated;

create or replace function tracker_internal.handle(op text, body jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid();
begin
  if actor is null or not exists(select 1 from auth.users where id=actor) then raise exception 'unauthorized'; end if;
  if jsonb_typeof(body) is distinct from 'object' or octet_length(body::text)>2650000 then raise exception 'invalid_request'; end if;
  if op='overview' then return tracker_internal.overview(actor);
  elsif op='today' then return tracker_internal.today();
  elsif op in ('discussion','comment','delete_comment') then return tracker_internal.discussion(op,body);
  elsif op='profile' then
    if (body-'displayName')<>'{}' or jsonb_typeof(body->'displayName') is distinct from 'string' or
       length(btrim(body->>'displayName'))>60 or body->>'displayName' ~ '[[:cntrl:]]' or
       body->>'displayName' ~ U&'[\202A-\202E\2066-\2069]' then raise exception 'invalid_profile'; end if;
    perform tracker_internal.ensure_account(actor);
    update tracker_internal.profiles set display_name=coalesce(nullif(btrim(body->>'displayName'),''),'Member') where id=actor;
    return jsonb_build_object('updated',true);
  elsif op in ('ai_info','ai_claim','ai_finish') then return tracker_internal.planner(op,body);
  elsif op='get' then return tracker_internal.get_project((body->>'id')::uuid);
  elsif op in ('inbox','read_activity') then return tracker_internal.inbox(op,body);
  elsif op in ('create','save','status','advance','archive','restore') then return tracker_internal.write_project(op,body);
  elsif op in ('members','invite','join','remove','revoke','accept','decline','pair','unpair') then return tracker_internal.sharing(op,body);
  else raise exception 'invalid_request';
  end if;
end $$;

commit;
