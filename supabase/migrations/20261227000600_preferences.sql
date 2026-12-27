-- 0.17 • Account defaults, personal project views and public template authors.

begin;

set local search_path = pg_catalog;

-- Preferences follow a person, including when several people share a project.
-- Deleting a membership also forgets that person's view of the project.
create table tracker_internal.account_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  revision bigint not null default 1 check (revision>0),
  settings jsonb not null check (jsonb_typeof(settings)='object')
);
create table tracker_internal.project_preferences (
  project_id uuid not null,
  user_id uuid not null,
  revision bigint not null default 1 check (revision>0),
  settings jsonb not null check (jsonb_typeof(settings)='object'),
  primary key(project_id,user_id),
  foreign key(project_id,user_id) references tracker_internal.project_memberships(project_id,user_id) on delete cascade
);
-- Never use a login ID, account label, team name or email as a public identity.
create table tracker_internal.hub_authors (
  creator uuid primary key references auth.users(id) on delete cascade,
  public_id uuid not null default gen_random_uuid() unique,
  revision bigint not null default 1 check (revision>0),
  name text not null default '' check (length(name)<=48),
  bio text not null default '' check (length(bio)<=180)
);
alter table tracker_internal.account_preferences enable row level security;
alter table tracker_internal.project_preferences enable row level security;
alter table tracker_internal.hub_authors enable row level security;
revoke all on tracker_internal.account_preferences,tracker_internal.project_preferences,
  tracker_internal.hub_authors from public, anon, authenticated;

-- On older installations, reuse a pen name only when every visible post uses it.
insert into tracker_internal.hub_authors(creator,name)
select creator,case when min(byline)=max(byline) then min(byline) else '' end
from tracker_internal.hub_templates where creator is not null and access='public' and not held group by creator;

create function tracker_internal.assert_preferences(doc jsonb, personal boolean) returns void
language plpgsql immutable set search_path='' as $$
declare field text; val jsonb; layout jsonb:=doc->'layout';
begin
  if jsonb_typeof(doc) is distinct from 'object' or (doc-array['layout','theme','mode','language'])<>'{}'
    or (doc ? 'language' and (not personal or jsonb_typeof(doc->'language')<>'string'
      or doc->>'language' not in ('en','vi','fr','ja','ko','pt','es','zh-Hans')))
    or (doc ? 'theme')<>(doc ? 'mode')
    or (doc ? 'theme' and (jsonb_typeof(doc->'theme')<>'string' or jsonb_typeof(doc->'mode')<>'string'
      or doc->>'theme' not in ('tabby-cat','white-pearl','calico-cat','ginger-cat','black-cat','russian-blue')
      or doc->>'mode' not in ('system','light','dark')))
    then raise exception 'invalid_preferences'; end if;
  if layout is null then return; end if;
  if jsonb_typeof(layout)<>'object' or layout='{}' or layout->(layout->>'start')='false'
    then raise exception 'invalid_preferences'; end if;
  for field,val in select key,value from jsonb_each(layout) loop
    if (case
      when field='start' then val in ('"auto"','"list"','"eisenhower"','"gantt"','"map"','"io"')
      when field='density' then val in ('"compact"','"regular"')
      when field in ('priority','due','owner','estimate') then val in ('"auto"','"show"','"hide"')
      when field in ('eisenhower','gantt','map','io','assistant','workflows','compactSidebar') then jsonb_typeof(val)='boolean'
      else false end) is not true then raise exception 'invalid_preferences'; end if;
  end loop;
end $$;

create function tracker_internal.preferences(op text, body jsonb) returns jsonb
language plpgsql set search_path='' as $$
declare
  actor uuid:=auth.uid();
  pid uuid;
  personal tracker_internal.account_preferences;
  custom tracker_internal.project_preferences;
  author tracker_internal.hub_authors;
  target text:=body->>'scope';
  settings jsonb:=body->'values';
  label text;
  intro text;
begin
  -- userId is only a guard against session changes. All lookups use auth.uid().
  if actor is null or body->>'userId' is distinct from actor::text or
     not exists(select from auth.users where id=actor and email_confirmed_at is not null)
    then raise exception 'unauthorized'; end if;
  if octet_length(body::text)>4096 or (case op
    when 'preferences' then body-array['userId','projectId']
    when 'save_preferences' then body-array['userId','projectId','scope','accountRevision','revision','values']
    else body end)<>'{}' then raise exception 'invalid_request'; end if;
  if body ? 'projectId' then
    if jsonb_typeof(body->'projectId')<>'string' or body->>'projectId' !~ '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$'
      then raise exception 'invalid_request'; end if;
    pid:=(body->>'projectId')::uuid;
    -- Settings saves and a move out of the account must agree on one snapshot.
    if op='save_preferences' then
      perform 1 from tracker_internal.projects p join tracker_internal.project_memberships m on m.project_id=p.id
        where p.id=pid and m.user_id=actor for key share of p;
      if not found then raise exception 'forbidden'; end if;
    end if;
    perform 1 from tracker_internal.project_memberships where project_id=pid and user_id=actor for key share;
    if not found then raise exception 'forbidden'; end if;
  end if;
  if op='save_preferences' then
    if target is null or target not in ('account','project','author') or
       (target='project' and pid is null) or jsonb_typeof(body->'revision') is distinct from 'number'
       or jsonb_typeof(settings) is distinct from 'object' then raise exception 'invalid_request'; end if;
    perform pg_advisory_xact_lock(hashtextextended(actor::text,217));
  end if;
  select * into personal from tracker_internal.account_preferences where user_id=actor;
  if pid is not null then
    select * into custom from tracker_internal.project_preferences where project_id=pid and user_id=actor;
  end if;
  select * into author from tracker_internal.hub_authors where creator=actor;
  if op='save_preferences' then
    if body->'revision' is distinct from to_jsonb(coalesce(case target
       when 'account' then personal.revision when 'project' then custom.revision else author.revision end,0))
       or (target='project' and body->'accountRevision' is distinct from to_jsonb(coalesce(personal.revision,0)))
      then raise exception 'stale_preferences'; end if;
    if target='author' then
      label:=btrim(settings->>'name');
      intro:=btrim(settings->>'bio');
      if (settings-array['name','bio'])<>'{}' or jsonb_typeof(settings->'name') is distinct from 'string'
        or jsonb_typeof(settings->'bio') is distinct from 'string' or length(label)>48 or length(intro)>180
        or lower(label)='purrgress' or label ~ '[[:cntrl:]@]' or intro ~ '[[:cntrl:]]'
        or (label||intro) ~ U&'[\202A-\202E\2066-\2069]' then raise exception 'invalid_author'; end if;
      insert into tracker_internal.hub_authors as h(creator,name,bio) values(actor,label,intro)
        on conflict (creator) do update set name=excluded.name,bio=excluded.bio,revision=h.revision+1
        returning * into author;
    elsif target='account' then
      perform tracker_internal.assert_preferences(settings,true);
      insert into tracker_internal.account_preferences as a(user_id,settings) values(actor,settings)
        on conflict (user_id) do update set settings=excluded.settings,revision=a.revision+1
        returning * into personal;
    else
      perform tracker_internal.assert_preferences(settings,false);
      -- An empty override is a versioned reset. An old tab cannot revive it.
      insert into tracker_internal.project_preferences as p(project_id,user_id,settings) values(pid,actor,settings)
        on conflict (project_id,user_id) do update set settings=excluded.settings,revision=p.revision+1
        returning * into custom;
    end if;
  end if;
  return jsonb_build_object(
    'account',jsonb_build_object('revision',coalesce(personal.revision,0),'values',coalesce(personal.settings,'{}')),
    'project',jsonb_build_object('revision',coalesce(custom.revision,0),'values',coalesce(custom.settings,'{}')),
    'author',jsonb_build_object('revision',coalesce(author.revision,0),'id',author.public_id,
      'name',coalesce(author.name,''),'bio',coalesce(author.bio,''),'count',
      (select count(*) from tracker_internal.hub_templates t where t.creator=actor and t.access='public' and not t.held)));
end $$;
revoke all on function tracker_internal.assert_preferences(jsonb,boolean),tracker_internal.preferences(text,jsonb)
 from public,anon,authenticated;

create or replace function tracker_internal.transfer_project(op text,body jsonb) returns jsonb
language plpgsql set search_path='' as $$
declare
  actor uuid:=auth.uid(); rid uuid:=(body->>'requestId')::uuid;
  pid uuid:=(body->>'id')::uuid; rev bigint:=(body->>'revision')::bigint;
  project tracker_internal.projects; receipt tracker_internal.browser_moves;
  snapshot jsonb; blocker text; replay boolean; role_name text; personal_view jsonb;
begin
  if actor is null or (body->>'userId')::uuid is distinct from actor then raise exception 'forbidden'; end if;
  if op='move_from_browser' then
    if rid is null or body-array['requestId','userId','workspaceId','plan','history','view']<>'{}'
      then raise exception 'invalid_request'; end if;
    if not exists(select 1 from tracker_internal.workspaces
      where id=(body->>'workspaceId')::uuid and created_by=actor) then raise exception 'forbidden'; end if;
    -- Use the same request lock, plan checks, quotas, owner creation and
    -- transaction as a normal project. A replay must never rewrite history.
    perform pg_advisory_xact_lock(hashtextextended(actor::text||rid::text,0));
    replay:=exists(select 1 from tracker_internal.mutation_requests where actor_id=actor and request_id=rid);
    snapshot:=tracker_internal.write_project('create',body);
    if replay then
      personal_view:=coalesce((select settings from tracker_internal.project_preferences
        where project_id=(snapshot->>'id')::uuid and user_id=actor),'{}');
      return snapshot||jsonb_build_object('view',personal_view);
    end if;
    perform tracker_internal.check_browser_history(snapshot->'plan',body->'history');
    pid:=(snapshot->>'id')::uuid;
    if body->'history'<>'[]' then
      insert into tracker_internal.task_history(project_id,events) values(pid,body->'history');
    end if;
    personal_view:=coalesce(body->'view','{}');
    perform tracker_internal.assert_preferences(personal_view,false);
    if personal_view<>'{}' then
      insert into tracker_internal.project_preferences(project_id,user_id,settings) values(pid,actor,personal_view);
    end if;
    return tracker_internal.get_project(pid)||jsonb_build_object('view',personal_view);
  end if;

  if op not in ('move_check','move_to_browser') or pid is null or rev is null
    then raise exception 'invalid_request'; end if;
  if op='move_to_browser' then
    if rid is null or body-array['requestId','userId','id','revision','plan','history','view']<>'{}'
      then raise exception 'invalid_request'; end if;
    perform pg_advisory_xact_lock(hashtextextended(actor::text||rid::text,0));
    select * into receipt from tracker_internal.browser_moves where actor_id=actor and request_id=rid;
    if found then
      if receipt.project_id<>pid or receipt.revision<>rev then raise exception 'idempotency_conflict'; end if;
      return jsonb_build_object('id',pid,'revision',rev,'moved',true,'requestId',rid);
    end if;
  end if;

  if (tracker_internal.access_for(pid)).role is null then raise exception 'forbidden'; end if;
  -- Invite, join, discussion, save and archive all lock this row too.
  -- Recheck at commit time even when the preview allowed a move.
  select * into project from tracker_internal.projects where id=pid for update;
  role_name:=(tracker_internal.access_for(pid)).role;
  if project.id is null or role_name is null then raise exception 'forbidden'; end if;
  if rev<>project.revision then raise exception 'stale'; end if;
  blocker:=case
    when role_name<>'owner' or project.created_by<>actor then 'not_owner'
    when project.archived_at is not null then 'archived'
    when exists(select 1 from tracker_internal.project_memberships where project_id=pid and user_id<>actor)
      or exists(select 1 from tracker_internal.project_invitations where project_id=pid and revoked_at is null
        and accepted_at is null and expires_at>clock_timestamp()) then 'shared'
    when exists(select 1 from tracker_internal.task_comments where project_id=pid) then 'comments'
    else null end;
  personal_view:=coalesce((select settings from tracker_internal.project_preferences
    where project_id=pid and user_id=actor),'{}');
  if op='move_check' then return jsonb_build_object('id',pid,'revision',rev,'blocker',blocker,'view',personal_view); end if;
  if blocker is not null then raise exception 'move_blocked'; end if;
  snapshot:=tracker_internal.get_project(pid);
  if coalesce(body->'view','{}') is distinct from personal_view then raise exception 'stale'; end if;
  if snapshot->'plan' is distinct from body->'plan' or snapshot->'history' is distinct from body->'history'
    then raise exception 'stale'; end if;

  insert into tracker_internal.browser_moves(project_id,actor_id,request_id,revision) values(pid,actor,rid,rev);
  update tracker_internal.audit_events set project_id=null,moved_id=pid where project_id=pid;
  update tracker_internal.mutation_requests set project_id=null,moved_id=pid where project_id=pid;
  delete from tracker_internal.projects where id=pid and revision=rev and created_by=actor;
  if not found then raise exception 'stale'; end if;
  return jsonb_build_object('id',pid,'revision',rev,'moved',true,'requestId',rid);
end $$;

create or replace function tracker_internal.hub_summary(t tracker_internal.hub_templates, who uuid) returns jsonb
language sql stable set search_path='' as $$
 select jsonb_build_object('id',t.id,'builtIn',t.creator is null,'mine',coalesce(who=t.creator,false),
   'byline',case when t.creator is not null and t.access='public' and not t.held
     then coalesce((select a.name from tracker_internal.hub_authors a where a.creator=t.creator),'') else t.byline end,
   'author',case when t.access='public' and not t.held then case when t.creator is null then 'purrgress'
     else (select a.public_id::text from tracker_internal.hub_authors a where a.creator=t.creator) end end,'visibility',t.access,'revision',t.revision,'updated',t.updated_at,'held',t.held,
   'name',t.document->>'name','description',t.document->>'description','language',t.document->>'language',
   'category',t.document->>'category','kind',t.document->>'kind',
   'steps',case when t.document ? 'plan' then jsonb_array_length(t.document#>'{plan,tasks}') else jsonb_array_length(t.document#>'{procedure,workflow,nodes}') end,
   'variables',jsonb_array_length(t.document->'fields'),
   'uses',(select count(*) from tracker_internal.hub_uses u where u.template_id=t.id),
   'used',exists(select from tracker_internal.hub_uses u where u.template_id=t.id and u.actor=who),
   'stars',(select jsonb_build_array(count(*) filter(where stars=1),count(*) filter(where stars=2),
    count(*) filter(where stars=3),count(*) filter(where stars=4),count(*) filter(where stars=5))
    from tracker_internal.hub_reviews r where r.template_id=t.id and not r.held))
$$;

-- This is a public catalogue lookup. Even the author gets only the public
-- subset here. The existing "mine" scope is the private library.
create function tracker_internal.author_page(body jsonb, viewer uuid) returns jsonb
language plpgsql stable set search_path='' as $$
declare
  page tracker_internal.hub_authors;
  posts jsonb;
begin
  if (body-'id')<>'{}' or jsonb_typeof(body->'id') is distinct from 'string' or
     body->>'id' !~ '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$'
    then raise exception 'not_available'; end if;
  select * into page from tracker_internal.hub_authors where public_id=(body->>'id')::uuid;
  if not found then raise exception 'not_available'; end if;
  -- The catalogue limits a creator to 100 templates. Send summaries only.
  select jsonb_agg(tracker_internal.hub_summary(t,viewer) order by t.updated_at desc,t.id) into posts
    from tracker_internal.hub_templates t
    where t.creator=page.creator and t.access='public' and not t.held;
  if posts is null then raise exception 'not_available'; end if;
  return jsonb_build_object('id',page.public_id,'name',page.name,'bio',page.bio,'items',posts);
end $$;
revoke all on function tracker_internal.author_page(jsonb,uuid) from public,anon,authenticated;

create or replace function purrgress_catalog.request(op text, body jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 actor_id uuid:=auth.uid();
 item tracker_internal.hub_templates;
 item_id text:=body->>'id';
 scope text:=coalesce(body->>'scope','public');
 sort_key text:=coalesce(body->>'sort','recent');
 query_text text:=lower(btrim(coalesce(body->>'query','')));
 access_level text:=body->>'visibility';
 cursor_at int;
 total int;
 raw jsonb;
 author_name text;
 reason_code text;
 target_id text;
 rating int;
 my_review jsonb;
begin
 if jsonb_typeof(body) is distinct from 'object' or octet_length(body::text)>605000 or op is null or
    op not in ('author','list','get','reviews','save','remove','use','rate','unrate','flag') then raise exception 'invalid_request'; end if;
 if coalesce(body->>'offset','0') !~ '^[0-9]{1,6}$' then raise exception 'invalid_request'; end if;
 cursor_at:=coalesce((body->>'offset')::int,0);
 if actor_id is not null and not exists(select from auth.users where id=actor_id and email_confirmed_at is not null) then actor_id:=null; end if;
 if op='author' then return tracker_internal.author_page(body,actor_id); end if;
 if op='list' then
   if (body-array['scope','kind','category','language','sort','offset','query'])<>'{}' or
      scope not in ('public','originals','mine','used') or length(query_text)>120 or
      sort_key not in ('rating','uses','recent') then raise exception 'invalid_request'; end if;
   if scope in ('mine','used') and actor_id is null then raise exception 'unauthorized'; end if;
   with pool as (
     select t from tracker_internal.hub_templates t
      where (case scope
        when 'mine' then t.creator=actor_id
        when 'originals' then t.creator is null and not t.held
        when 'used' then not t.held and t.access<>'private' and exists(select from tracker_internal.hub_uses u where u.template_id=t.id and u.actor=actor_id)
        else t.creator is not null and not t.held and t.access='public' end)
        and (not body ? 'kind' or t.document->>'kind'=body->>'kind')
        and (not body ? 'category' or t.document->>'category'=body->>'category')
        and (not body ? 'language' or t.document->>'language'=body->>'language')
        and (query_text='' or strpos(lower((t.document->>'name')||' '||(t.document->>'description')||' '||case when t.access='public' and not t.held
           then coalesce((select a.name from tracker_internal.hub_authors a where a.creator=t.creator),'')
           else t.byline end),query_text)>0)
      order by
        case when sort_key='rating' then (select avg(stars) from tracker_internal.hub_reviews r where r.template_id=t.id and not r.held) end desc nulls last,
        case when sort_key='uses' then (select count(*) from tracker_internal.hub_uses u where u.template_id=t.id) end desc,
        t.updated_at desc, t.id limit 25 offset cursor_at
   )
   select coalesce(jsonb_agg(tracker_internal.hub_summary(t,actor_id)),'[]') into raw from pool;
   return jsonb_build_object('items',raw-24,'more',jsonb_array_length(raw)>24);
 end if;
 if op not in ('get','reviews') then
   if actor_id is null then raise exception 'unauthorized'; end if;
   insert into tracker_internal.hub_limits as h(actor,since,writes) values(actor_id,clock_timestamp(),1)
    on conflict(actor) do update set
      since=case when h.since<now()-interval '1 hour' then now() else h.since end,
      writes=case when h.since<now()-interval '1 hour' then 1 else h.writes+1 end returning writes into total;
   if total>120 and op not in ('remove','unrate') then raise exception 'slow_down'; end if;
 end if;
 if item_id is not null then
   if length(item_id)>64 then raise exception 'not_available'; end if;
   if op in ('get','reviews') then
     select * into item from tracker_internal.hub_templates where id=item_id;
   else
     select * into item from tracker_internal.hub_templates where id=item_id for update;
   end if;
   if not found or ((item.held or item.access='private') and (item.creator is null or item.creator is distinct from actor_id) and op<>'unrate') then raise exception 'not_available'; end if;
 elsif op<>'save' then raise exception 'not_available';
 end if;
 if op='save' then
   if (body-array['id','revision','document','byline','visibility','userId','authorRevision'])<>'{}' or access_level is null or access_level not in ('private','link','public') then raise exception 'invalid_request'; end if;
   if body ? 'userId' and body->>'userId' is distinct from actor_id::text then raise exception 'unauthorized'; end if;
   author_name:=btrim(coalesce(body->>'byline',''));
   if length(author_name)>48 or author_name ~ '[[:cntrl:]@]' or author_name ~ U&'[\202A-\202E\2066-\2069]'
     or lower(author_name)='purrgress' then raise exception 'invalid_byline'; end if;
   if item_id is not null then
     if item.creator is distinct from actor_id then raise exception 'not_available'; end if;
     if item.revision::text is distinct from body->>'revision' then raise exception 'stale'; end if;
   end if;
   perform tracker_internal.assert_template(body->'document');
   if access_level='public' then
     perform pg_advisory_xact_lock(hashtextextended(actor_id::text,217));
     if body ? 'authorRevision' and body->'authorRevision' is distinct from
        to_jsonb(coalesce((select a.revision from tracker_internal.hub_authors a where a.creator=actor_id),0))
       then raise exception 'stale_preferences'; end if;
     insert into tracker_internal.hub_authors(creator,name) values(actor_id,author_name)
       on conflict (creator) do nothing;
     -- No stale credit or contact name remains in the publication after a rename.
     author_name:='';
   end if;
   if item_id is null then
     if (select count(*) from tracker_internal.hub_templates where creator=actor_id)>=100 then raise exception 'template_limit'; end if;
     insert into tracker_internal.hub_templates(id,creator,byline,access,document)
       values(gen_random_uuid()::text,actor_id,author_name,access_level,body->'document') returning * into item;
   else
     update tracker_internal.hub_templates set document=body->'document',access=access_level,byline=author_name,
      revision=revision+1,updated_at=clock_timestamp() where id=item_id returning * into item;
   end if;
   return tracker_internal.hub_summary(item,actor_id);
 elsif op='remove' then
   if item.creator is distinct from actor_id then raise exception 'not_available'; end if;
   if item.revision::text is distinct from body->>'revision' then raise exception 'stale'; end if;
   delete from tracker_internal.hub_templates where id=item_id;
   return '{"removed":true}';
 elsif op='unrate' then
   delete from tracker_internal.hub_reviews where template_id=item_id and actor=actor_id;
   return '{"removed":true}';
 elsif op='use' then
   if item.creator is distinct from actor_id then
     insert into tracker_internal.hub_uses(template_id,actor) values(item_id,actor_id) on conflict do nothing;
   end if;
   return '{"ok":true}';
 elsif op='rate' then
   if item.creator=actor_id then raise exception 'own_template'; end if;
   if not exists(select from tracker_internal.hub_uses where template_id=item_id and actor=actor_id)
     then raise exception 'use_first'; end if;
   if (body-array['id','stars','message','revision'])<>'{}' or jsonb_typeof(body->'stars') is distinct from 'number'
     or body->>'stars' !~ '^[1-5]$' or jsonb_typeof(body->'message') is distinct from 'string' or
     length(body->>'message')>600 or body->>'message' ~ U&'[\202A-\202E\2066-\2069]' then raise exception 'invalid_review'; end if;
   if item.revision::text is distinct from body->>'revision' then raise exception 'stale'; end if;
   rating:=(body->>'stars')::int;
   insert into tracker_internal.hub_reviews(template_id,actor,stars,message,revision)
     values(item_id,actor_id,rating,btrim(body->>'message'),item.revision)
     on conflict(template_id,actor) do update set stars=excluded.stars,message=excluded.message,revision=excluded.revision,updated_at=clock_timestamp();
   return '{"ok":true}';
 elsif op='flag' then
   reason_code:=body->>'reason';
   target_id:=coalesce(body->>'review','template');
   if reason_code is null or reason_code not in ('spam','privacy','unsafe','other') then raise exception 'invalid_request'; end if;
   if target_id='template' then
     if item.creator is null or item.creator=actor_id then raise exception 'not_available'; end if;
   elsif not exists(select from tracker_internal.hub_reviews where id=target_id::uuid and template_id=item_id
      and not held and actor<>actor_id) then raise exception 'not_available';
   else target_id:=target_id::uuid::text;
   end if;
   insert into tracker_internal.hub_flags(template_id,actor,target,reason) values(item_id,actor_id,target_id,reason_code)
    on conflict do nothing;
   if (select count(*) from tracker_internal.hub_flags where template_id=item_id and target=target_id)>=3 then
     if target_id='template' then update tracker_internal.hub_templates set held=true where id=item_id;
     else update tracker_internal.hub_reviews set held=true where template_id=item_id and id=target_id::uuid; end if;
   end if;
   return '{"ok":true}';
 end if;
 if op='reviews' then
    if (body-array['id','offset','stars'])<>'{}' or
      (body ? 'stars' and (jsonb_typeof(body->'stars')<>'number' or body->>'stars' !~ '^[1-5]$'))
      then raise exception 'invalid_request'; end if;
    rating:=(body->>'stars')::int;
 elsif op<>'get' or (body-array['id','offset'])<>'{}' then raise exception 'invalid_request';
 end if;
 select jsonb_build_object('id',r.id,'stars',r.stars,'message',r.message,'revision',r.revision,'updated',r.updated_at,'held',r.held)
  into my_review from tracker_internal.hub_reviews r where r.template_id=item_id and r.actor=actor_id;
 select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'stars',r.stars,'message',r.message,
    'revision',r.revision,'updated',r.updated_at)),'[]') into raw
   from (select * from tracker_internal.hub_reviews where template_id=item_id and not held and message<>''
     and actor is distinct from actor_id and (rating is null or stars=rating)
     order by updated_at desc,id limit 13 offset cursor_at) r;
 if op='reviews' then
   return jsonb_build_object('reviews',raw-12,'more',jsonb_array_length(raw)>12);
 end if;
 return tracker_internal.hub_summary(item,actor_id)||jsonb_build_object('document',item.document,
   'reviews',raw-12,'more',jsonb_array_length(raw)>12,'myReview',my_review);
end $$;

create or replace function tracker_internal.handle(op text, body jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid();
begin
  if actor is null or not exists(select 1 from auth.users where id=actor) then raise exception 'unauthorized'; end if;
  if jsonb_typeof(body) is distinct from 'object' or octet_length(body::text)>2650000 then raise exception 'invalid_request'; end if;
  if op='overview' then return tracker_internal.overview(actor);
  elsif op in ('my_contacts','contact_card','inspect_code','request_connection','respond_connection') then
    return tracker_internal.people(op,body);
  elsif op in ('move_check','move_from_browser','move_to_browser') then
    return tracker_internal.transfer_project(op,body);
  elsif op in ('preferences','save_preferences') then
    return tracker_internal.preferences(op,body);
  elsif op='today' then return tracker_internal.today();
  elsif op in ('discussion','comment','delete_comment') then return tracker_internal.discussion(op,body);
  elsif op='profile' then
    if (body-'displayName')<>'{}' or jsonb_typeof(body->'displayName') is distinct from 'string' or
       length(btrim(body->>'displayName'))>60 or body->>'displayName' ~ '[[:cntrl:]]' or
       body->>'displayName' ~ U&'[\202A-\202E\2066-\2069]' then raise exception 'invalid_profile'; end if;
    perform tracker_internal.ensure_account(actor);
    perform pg_advisory_xact_lock(hashtextextended(actor::text,201));
    if btrim(body->>'displayName') in ('','Member') then
      delete from tracker_internal.contact_cards where owner_id=actor;
    end if;
    update tracker_internal.profiles set display_name=coalesce(nullif(btrim(body->>'displayName'),''),'Member') where id=actor;
    return jsonb_build_object('updated',true);
  elsif op in ('ai_info','ai_claim','ai_finish') then return tracker_internal.planner(op,body);
  elsif op='get' then return tracker_internal.get_project((body->>'id')::uuid);
  elsif op in ('inbox','read_activity') then return tracker_internal.inbox(op,body);
  elsif op in ('create','save','status','advance','archive','restore') then return tracker_internal.write_project(op,body);
  elsif op in ('members','invite','invite_link','invite_contact','join','remove','revoke','accept','decline','pair','unpair') then return tracker_internal.sharing(op,body);
  else raise exception 'invalid_request';
  end if;
end $$;

commit;
