-- 0.13 • Recent changes to shared tasks.

begin;

set local search_path = pg_catalog;

-- One small, membership-scoped history per board. Keep only IDs that still
-- occur in the plan, never copies of the plan, account IDs or discussion text.
create table tracker_internal.task_history (
  project_id uuid primary key references tracker_internal.projects(id) on delete cascade,
  events jsonb not null check(jsonb_typeof(events)='array' and jsonb_array_length(events)<=120)
);
alter table tracker_internal.task_history enable row level security;
revoke all on tracker_internal.task_history from public, anon, authenticated;

-- The trigger runs inside the same transaction as the existing revision check,
-- after completion rules have run. Initial imports are snapshots, not activity.
create function tracker_internal.capture_task_changes() returns trigger
language plpgsql set search_path='' as $$
declare
  stamp bigint:=floor(extract(epoch from new.updated_at)*1000)::bigint;
  before_log jsonb;
  after_log jsonb;
  roster jsonb;
begin
  select events into before_log from tracker_internal.task_history where project_id=new.id;
  select coalesce(jsonb_agg(p->'id'),'[]') into roster from jsonb_array_elements(new.plan->'people') p;
  with next_tasks as materialized (
    select t->>'id' id,t,n from jsonb_array_elements(new.plan->'tasks') with ordinality src(t,n)
  ), differences as (
    select a.*,b.old_task,
      b.old_task is not null and not (
        (a.t->'assigneeIds') @> (b.old_task->'assigneeIds')
        and (b.old_task->'assigneeIds') @> (a.t->'assigneeIds')
      ) moved
    from next_tasks a left join jsonb_array_elements(old.plan->'tasks') b(old_task)
      on b.old_task->>'id'=a.id
    where b.old_task is distinct from a.t
  ), actions as (
    select id,n,t->'assigneeIds' people,old_task->'assigneeIds' former,moved,
      case
        when old_task is null then case when t->>'status'='done' then 'logged' else 'added' end
        when t->>'status'<>old_task->>'status' and t->>'status'='done' then 'done'
        when t->>'status'<>old_task->>'status' and old_task->>'status'='done' then 'reopened'
        when t->>'status'<>old_task->>'status' and t->>'status'='in_progress' then 'started'
        when t->'periodId' is distinct from old_task->'periodId'
          or t->'startDate' is distinct from old_task->'startDate'
          or t->'dueDate' is distinct from old_task->'dueDate' then 'dates'
        when jsonb_path_query_array(t,'$.subtasks[*].value')<>jsonb_path_query_array(old_task,'$.subtasks[*].value')
          then 'progress'
        when not moved then 'edited'
      end action
    from differences
  ), combined as (
    select 0 batch,n,0 ord,jsonb_build_object(
      'at',stamp,'id',id,'kind','moved','people',people,'from',former) event
      from actions where moved
    union all
    select 0,n,1,jsonb_build_object('at',stamp,'id',id,'kind',action,'people',people)
      from actions where action is not null
    union all
    select 1,h.n,0,h.event from jsonb_array_elements(before_log) with ordinality h(event,n)
      join next_tasks a on a.id=h.event->>'id'
  ), recent as (
    select batch,n,ord,
      case when event?'from' and not roster @> (event->'from')
        then event-'from' else event end event
    from combined where roster @> (event->'people')
    order by batch,n,ord limit 120
  )
  select coalesce(jsonb_agg(event order by batch,n,ord),'[]') into after_log from recent;
  if after_log is distinct from coalesce(before_log,'[]') then
    insert into tracker_internal.task_history(project_id,events) values(new.id,after_log)
      on conflict(project_id) do update set events=excluded.events;
  end if;
  return new;
end $$;
revoke all on function tracker_internal.capture_task_changes() from public, anon, authenticated;
create trigger record_task_changes after update of plan on tracker_internal.projects
  for each row when (new.plan is distinct from old.plan)
  execute function tracker_internal.capture_task_changes();

-- Return history only with a full authorized project read. Public templates,
-- invites, portable JSON and the project list do not contain these events.
create or replace function tracker_internal.get_project(pid uuid) returns jsonb
language plpgsql set search_path='' as $$
declare payload jsonb;
begin
  select jsonb_build_object('id',p.id,'workspaceId',p.workspace_id,'revision',p.revision,'role',m.role,
    'person',m.person_id,'plan',p.plan,'archived',p.archived_at is not null,'updatedAt',p.updated_at,
    'history',coalesce(h.events,'[]'::jsonb))
  into payload from tracker_internal.projects p join tracker_internal.project_memberships m
    on m.project_id=p.id and m.user_id=auth.uid()
    left join tracker_internal.task_history h on h.project_id=p.id
    where p.id=pid;
  if payload is null then raise exception 'forbidden'; end if;
  return payload;
end $$;

commit;
