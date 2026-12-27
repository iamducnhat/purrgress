-- 0.14 • Subtask counts and consolidated slider changes.

begin;

set local search_path = pg_catalog;

-- Keep the shelf payload bounded. It contains no task history or description.
create or replace function tracker_internal.pick_task(plan jsonb, person text) returns jsonb
language sql stable set search_path='' as $$
  with items as materialized (
    select t, pos from jsonb_array_elements(plan->'tasks') with ordinality as a(t,pos)
  ), completed as (
    select coalesce(jsonb_object_agg(t->>'id',true),'{}'::jsonb) ids
    from items where t->>'status'='done'
  ), choices as (
    select t,pos,c.ord,c.period->>'label' label,
      case when t->>'status'='in_progress' then 0
        when exists(select 1 from jsonb_array_elements_text(t->'dependsOn') as d(id)
          where not (completed.ids ? d.id)) then 2 else 1 end as priority_group
    from items cross join completed
      join lateral jsonb_array_elements(plan->'periods') with ordinality as c(period,ord) on true
    where t->>'periodId'=c.period->>'id' and t->>'status'<>'done'
      and (person is null or t->'assigneeIds' ? person)
  )
  select jsonb_build_object('id',t->>'id','title',t->>'title','period',label,
    'state',case priority_group when 0 then 'in_progress' when 1 then 'ready' else 'blocked' end)
    || case when t ? 'subtasks' then jsonb_build_object('parts',(
      with items as (
        select s,ord from jsonb_array_elements(t->'subtasks') with ordinality parts(s,ord)
      )
      select jsonb_build_object(
        'total',count(*),'done',count(*) filter (where s->'value'=s->'steps'),
        'slider',(
          select jsonb_build_object('steps',it.s->'steps','value',it.s->'value','unit',it.s->'unit')
          from items it where it.s->>'kind'='slider' and it.s->'value'<>it.s->'steps'
            and (it.s->'value'<>'0'::jsonb or (select count(*) from items where s->>'kind'='slider')=1)
          order by it.ord limit 1
        )
      ) from items
    )) else '{}'::jsonb end
  from choices order by priority_group,ord,t->>'dueDate' nulls last,t->>'priority',pos limit 1
$$;

-- Store numeric changes for intact sliders only. Combine consecutive saves by the
-- same editor while the project is locked for revision checks. Never expose the
-- account ID in the activity feed.
create or replace function tracker_internal.capture_task_changes() returns trigger
language plpgsql set search_path='' as $$
declare
  stamp bigint:=floor(extract(epoch from new.updated_at)*1000)::bigint;
  before_log jsonb;
  after_log jsonb;
  roster jsonb;
  fresh jsonb;
  prior jsonb;
  zone text:=new.plan#>>'{project,timeZone}';
  merge_ok boolean:=false;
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
      case when old_task is not null and t ? 'subtasks' and old_task ? 'subtasks'
        and t->'subtasks'<>old_task->'subtasks'
        and t-'subtasks'-'status'=old_task-'subtasks'-'status'
        and jsonb_array_length(t->'subtasks')=jsonb_array_length(old_task->'subtasks')
        then (
          select case when count(*)=1 and bool_and(s->>'kind'='slider' and s-'value'=p-'value')
            then jsonb_build_object('partId',min(s->>'id'),'before',min((p->>'value')::int),
              'after',min((s->>'value')::int),'steps',min((s->>'steps')::int)) end
          from jsonb_array_elements(t->'subtasks') with ordinality cur(s,idx)
            join jsonb_array_elements(old_task->'subtasks') with ordinality prev(p,idx) using (idx)
          where s<>p
        ) end changed_range,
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
      || case when action in ('progress','started','done','reopened') and changed_range is not null
        then jsonb_build_object('range',changed_range) else '{}'::jsonb end
      from actions where action is not null
    union all
    select 1,h.n,0,
      case when h.event?'range' and d.id is not null and not exists (
        select 1 from jsonb_array_elements(a.t->'subtasks') s
          join jsonb_array_elements(d.old_task->'subtasks') p on p->'id'=s->'id'
          where s->>'id'=h.event#>>'{range,partId}' and s-'value'=p-'value'
      ) then h.event-'range' else h.event end
      from jsonb_array_elements(before_log) with ordinality h(event,n)
      join next_tasks a on a.id=h.event->>'id' left join differences d on d.id=a.id
  ), recent as (
    select batch,n,ord,
      case when event?'from' and not roster @> (event->'from')
        then event-'from' else event end event
    from combined where roster @> (event->'people')
    order by batch,n,ord limit 121
  )
  select coalesce(jsonb_agg(event order by batch,n,ord),'[]') into after_log from recent;
  fresh:=after_log->0;
  prior:=after_log->1;
  if fresh->>'kind'='progress' and prior->>'kind' in ('started','progress')
    and fresh?'range' and prior?'range' and prior=before_log->0
    and fresh->>'id'=prior->>'id' and fresh->'people'=prior->'people'
    and fresh#>'{range,partId}'=prior#>'{range,partId}'
    and fresh#>'{range,steps}'=prior#>'{range,steps}'
    and fresh#>'{range,before}'=prior#>'{range,after}'
    and fresh#>'{range,after}'<>prior#>'{range,before}'
    and stamp-(prior->>'at')::bigint between 0 and 30000
    and exists(select 1 from tracker_internal.audit_events
      where project_id=new.id and revision=old.revision and actor_id=auth.uid() and action='advance')
  then
    begin
      merge_ok:=(to_timestamp((prior->>'at')::double precision/1000) at time zone zone)::date =
        (new.updated_at at time zone zone)::date;
    exception when invalid_parameter_value then
      -- Clients and Postgres can ship different versions of the timezone list.
      merge_ok:=false;
    end;
    if merge_ok then
      fresh:=jsonb_set(jsonb_set(fresh,'{kind}',prior->'kind'),'{range,before}',prior#>'{range,before}');
      after_log:=jsonb_set(after_log-1,'{0}',fresh);
    end if;
  end if;
  if jsonb_array_length(after_log)>120 then after_log:=after_log-120; end if;
  if after_log is distinct from coalesce(before_log,'[]') then
    insert into tracker_internal.task_history(project_id,events) values(new.id,after_log)
      on conflict(project_id) do update set events=excluded.events;
  end if;
  return new;
end $$;

commit;
