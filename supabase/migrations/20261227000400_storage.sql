-- 0.15 • Move a personal project between a browser and an account.

begin;

set local search_path = pg_catalog;

-- Keep request IDs and audit references after a move, without keeping a
-- second project, its name, its task list or the text of a discussion.
create table tracker_internal.browser_moves (
  project_id uuid primary key,
  actor_id uuid not null references auth.users,
  request_id uuid not null,
  revision bigint not null check (revision>0),
  moved_at timestamptz not null default clock_timestamp(),
  unique(actor_id,request_id)
);
alter table tracker_internal.browser_moves enable row level security;
revoke all on tracker_internal.browser_moves from public, anon, authenticated;

-- Keep both foreign keys enforced. Existing rows keep their original ID.
-- A retry of an old create/save still finds its idempotency key, but can
-- no longer retrieve or re-create a project that has left this account.
alter table tracker_internal.audit_events
  add column moved_id uuid references tracker_internal.browser_moves(project_id),
  alter column project_id drop not null,
  add constraint audit_has_project check (num_nonnulls(project_id,moved_id)=1);
alter table tracker_internal.mutation_requests
  add column moved_id uuid references tracker_internal.browser_moves(project_id),
  alter column project_id drop not null,
  add constraint request_has_project check (num_nonnulls(project_id,moved_id)=1);
create index requests_by_project on tracker_internal.mutation_requests(project_id);

-- Imported history is an editable personal record of the work. Only accept
-- task and assignee IDs from the validated plan. Never import an audit actor,
-- arbitrary metadata, a title, a comment or a cross-account reference.
create function tracker_internal.check_browser_history(plan jsonb, events jsonb) returns void
language plpgsql set search_path='' as $$
declare e jsonb; who jsonb; item jsonb; r jsonb; n jsonb; task_map jsonb; people jsonb;
begin
  if jsonb_typeof(events) is distinct from 'array' or jsonb_array_length(events)>120
    then raise exception 'invalid_history'; end if;
  select jsonb_object_agg(t->>'id',t) into task_map from jsonb_array_elements(plan->'tasks') t;
  select coalesce(jsonb_agg(p->'id'),'[]') into people from jsonb_array_elements(plan->'people') p;
  for e in select value from jsonb_array_elements(events) loop
    if jsonb_typeof(e)<>'object' or not e ?& array['id','at','kind','people'] or
       (e-array['id','at','kind','people','from','range'])<>'{}' or
       jsonb_typeof(e->'id')<>'string' or task_map->(e->>'id') is null or
       e->>'kind' is null or e->>'kind' not in ('added','logged','started','done','reopened','moved','progress','dates','edited') or
       (e?'from' and e->>'kind'<>'moved') or jsonb_typeof(e->'at')<>'number' or
       (e->>'at') !~ '^[0-9]{1,15}$' or (e->>'at')::bigint>253402214399999
       then raise exception 'invalid_history'; end if;
    for who in select value from jsonb_each(e) where key in ('people','from') loop
      if jsonb_typeof(who)<>'array' or jsonb_array_length(who)>200 or not people @> who or
         (select count(distinct x) from jsonb_array_elements(who) x)<>jsonb_array_length(who)
         then raise exception 'invalid_history'; end if;
    end loop;
    if e?'range' then
      r:=e->'range';
      select p into item from jsonb_array_elements(task_map->(e->>'id')->'subtasks') p
       where p->>'kind'='slider' and p->'id'=r->'partId';
      if item is null or jsonb_typeof(r)<>'object' or r-array['partId','before','after','steps']<>'{}'
        or r->'steps' is distinct from item->'steps' then raise exception 'invalid_history'; end if;
      foreach n in array array[r->'before',r->'after'] loop
        if jsonb_typeof(n) is distinct from 'number' or n::numeric<>trunc(n::numeric) or
          n::numeric<0 or n::numeric>(item->>'steps')::numeric then raise exception 'invalid_history'; end if;
      end loop;
    end if;
  end loop;
end $$;
revoke all on function tracker_internal.check_browser_history(jsonb,jsonb) from public, anon, authenticated;

create function tracker_internal.transfer_project(op text,body jsonb) returns jsonb
language plpgsql set search_path='' as $$
declare
  actor uuid:=auth.uid(); rid uuid:=(body->>'requestId')::uuid;
  pid uuid:=(body->>'id')::uuid; rev bigint:=(body->>'revision')::bigint;
  project tracker_internal.projects; receipt tracker_internal.browser_moves;
  snapshot jsonb; blocker text; replay boolean; role_name text;
begin
  if actor is null or (body->>'userId')::uuid is distinct from actor then raise exception 'forbidden'; end if;
  if op='move_from_browser' then
    if rid is null or body-array['requestId','userId','workspaceId','plan','history']<>'{}'
      then raise exception 'invalid_request'; end if;
    if not exists(select 1 from tracker_internal.workspaces
      where id=(body->>'workspaceId')::uuid and created_by=actor) then raise exception 'forbidden'; end if;
    -- Use the same request lock, plan checks, quotas, owner creation and
    -- transaction as a normal project. A replay must never rewrite history.
    perform pg_advisory_xact_lock(hashtextextended(actor::text||rid::text,0));
    replay:=exists(select 1 from tracker_internal.mutation_requests where actor_id=actor and request_id=rid);
    snapshot:=tracker_internal.write_project('create',body);
    if replay then return snapshot; end if;
    perform tracker_internal.check_browser_history(snapshot->'plan',body->'history');
    pid:=(snapshot->>'id')::uuid;
    if body->'history'<>'[]' then
      insert into tracker_internal.task_history(project_id,events) values(pid,body->'history');
    end if;
    return tracker_internal.get_project(pid);
  end if;

  if op not in ('move_check','move_to_browser') or pid is null or rev is null
    then raise exception 'invalid_request'; end if;
  if op='move_to_browser' then
    if rid is null or body-array['requestId','userId','id','revision','plan','history']<>'{}'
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
  if op='move_check' then return jsonb_build_object('id',pid,'revision',rev,'blocker',blocker); end if;
  if blocker is not null then raise exception 'move_blocked'; end if;
  snapshot:=tracker_internal.get_project(pid);
  if snapshot->'plan' is distinct from body->'plan' or snapshot->'history' is distinct from body->'history'
    then raise exception 'stale'; end if;

  insert into tracker_internal.browser_moves(project_id,actor_id,request_id,revision) values(pid,actor,rid,rev);
  update tracker_internal.audit_events set project_id=null,moved_id=pid where project_id=pid;
  update tracker_internal.mutation_requests set project_id=null,moved_id=pid where project_id=pid;
  delete from tracker_internal.projects where id=pid and revision=rev and created_by=actor;
  if not found then raise exception 'stale'; end if;
  return jsonb_build_object('id',pid,'revision',rev,'moved',true,'requestId',rid);
end $$;
revoke all on function tracker_internal.transfer_project(text,jsonb) from public, anon, authenticated;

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
