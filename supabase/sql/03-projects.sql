-- Expose only a small, versioned command surface. Private operators consume
-- auth.uid() directly and never trust an actor or role supplied by a browser.
create function tracker_internal.access_for(pid uuid)
returns tracker_internal.project_memberships
language sql stable security definer set search_path='' as $$
  select pm from tracker_internal.project_memberships pm
  where pm.project_id=pid and pm.user_id=auth.uid()
$$;
create function tracker_internal.limits(wid uuid)
returns tracker_internal.subscription_plans
language sql stable set search_path='' as $$
  select pl from tracker_internal.subscription_plans pl
  join tracker_internal.subscriptions s on s.workspace_id=wid
  where (pl.code,pl.revision)=
    (case when s.valid_until<=now() then 'free' else s.plan_code end,
     case when s.valid_until<=now() then 1 else s.plan_revision end)
$$;

create function tracker_internal.ensure_account(actor uuid) returns uuid
language plpgsql set search_path='' as $$
declare wid uuid;
begin
  insert into tracker_internal.profiles(id,display_name) values(actor,'Member') on conflict do nothing;
  insert into tracker_internal.workspaces(name,created_by) values('Personal',actor)
    on conflict do nothing returning id into wid;
  if wid is not null then
    insert into tracker_internal.workspace_memberships(workspace_id,user_id,role) values(wid,actor,'owner');
    insert into tracker_internal.subscriptions(workspace_id) values(wid);
  else
    select id into wid from tracker_internal.workspaces where created_by=actor;
  end if;
  return wid;
end $$;

-- Return just the task a person can pick up. Do not ship every board or any
-- document text to render the library. This follows the order in board/view.ts.
create function tracker_internal.pick_task(plan jsonb, person text) returns jsonb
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
  from choices order by priority_group,ord,t->>'dueDate' nulls last,t->>'priority',pos limit 1
$$;

create function tracker_internal.overview(actor uuid) returns jsonb
language plpgsql set search_path='' as $$
declare personal uuid; memberships jsonb; boards jsonb;
begin
  personal:=tracker_internal.ensure_account(actor);
  select coalesce(jsonb_agg(jsonb_build_object('id',m.workspace_id,'name',w.name,'role',m.role,
    'tier',(tracker_internal.limits(m.workspace_id)).code,
    'canCreate',not m.via_invite) order by m.joined_at),'[]')
  into memberships from tracker_internal.workspace_memberships m
  join tracker_internal.workspaces w on w.id=m.workspace_id where m.user_id=actor;
  select coalesce(jsonb_agg(jsonb_build_object(
     'id',p.id,'workspaceId',p.workspace_id,'revision',p.revision,'role',m.role,'person',m.person_id,
     'name',p.plan#>>'{project,name}','updatedAt',p.updated_at,
     'archived',p.archived_at is not null,
     'startDate',p.plan#>>'{project,startDate}','endDate',p.plan#>>'{project,endDate}',
     'next',case when p.archived_at is null then tracker_internal.pick_task(p.plan,m.person_id) end,
     'total',jsonb_array_length(p.plan->'tasks'),
     'done',(select count(*) from jsonb_array_elements(p.plan->'tasks') t where t->>'status'='done')
    ) order by p.updated_at desc),'[]')
  into boards from tracker_internal.projects p
  join tracker_internal.project_memberships m on m.project_id=p.id and m.user_id=actor;
  -- A project invitation must never reveal another workspace's counters.
  return jsonb_build_object('personal',personal,'workspaces',memberships,'projects',boards,
    'displayName',(select nullif(display_name,'Member') from tracker_internal.profiles where id=actor),
    'usage',jsonb_build_object(
      'projects',(select count(*) from tracker_internal.projects where workspace_id=personal and archived_at is null),
      'seats',(select count(*) from tracker_internal.workspace_memberships where workspace_id=personal),
      'projectLimit',(tracker_internal.limits(personal)).project_limit,
      'seatLimit',(tracker_internal.limits(personal)).seat_limit,
      'monthlyAiLimit',coalesce((tracker_internal.limits(personal)).monthly_ai_limit,0),
      'aiUsed',(select count(*) from tracker_internal.ai_runs where workspace_id=personal
        and created_at>=date_trunc('month',now(),'UTC')
        and (state='succeeded' or (state='reserved' and created_at>now()-interval '4 minutes')))
    ));
end $$;

create function tracker_internal.get_project(pid uuid) returns jsonb
language plpgsql set search_path='' as $$
declare payload jsonb;
begin
  select jsonb_build_object('id',p.id,'workspaceId',p.workspace_id,'revision',p.revision,'role',m.role,
    'person',m.person_id,'plan',p.plan,'archived',p.archived_at is not null,'updatedAt',p.updated_at)
  into payload from tracker_internal.projects p join tracker_internal.project_memberships m
    on m.project_id=p.id and m.user_id=auth.uid() where p.id=pid;
  if payload is null then raise exception 'forbidden'; end if;
  return payload;
end $$;

create function tracker_internal.write_project(op text, body jsonb) returns jsonb
language plpgsql set search_path='' as $$
declare
  actor uuid:=auth.uid(); pid uuid; wid uuid; rid uuid:=(body->>'requestId')::uuid;
  target tracker_internal.projects; member tracker_internal.project_memberships;
  previous tracker_internal.mutation_requests;
  wanted bigint:=(body->>'revision')::bigint; payload jsonb; max_projects int;
  hash bytea:=sha256(convert_to(op||body::text,'UTF8')); idx int; current_task jsonb;
  part_idx int; new_value jsonb; pieces jsonb;
  new_status text:=body->>'status';
begin
  if actor is null or rid is null then raise exception 'invalid_request'; end if;
  -- Same actor and same key serialize even before the first project exists.
  perform pg_advisory_xact_lock(hashtextextended(actor::text||rid::text,0));
  select r.* into previous from tracker_internal.mutation_requests r where r.actor_id=actor and r.request_id=rid;
  if found then
    if previous.payload_hash is distinct from hash then raise exception 'idempotency_conflict'; end if;
    return tracker_internal.get_project(previous.project_id);
  end if;
  if op='create' then
    wid:=coalesce((body->>'workspaceId')::uuid,tracker_internal.ensure_account(actor));
    if not exists(select 1 from tracker_internal.workspace_memberships m
                  where m.workspace_id=wid and m.user_id=actor and not m.via_invite) then raise exception 'forbidden'; end if;
    perform 1 from tracker_internal.workspaces where id=wid for update;
    max_projects:=(tracker_internal.limits(wid)).project_limit;
    if max_projects is not null and (select count(*) from tracker_internal.projects p where p.workspace_id=wid and p.archived_at is null)>=max_projects then raise exception 'project_limit'; end if;
    payload:=body->'plan';
    perform tracker_internal.assert_plan(payload);
    insert into tracker_internal.projects(workspace_id,created_by,plan) values(wid,actor,payload) returning * into target;
    pid:=target.id;
    insert into tracker_internal.project_memberships(workspace_id,project_id,user_id,role) values(wid,pid,actor,'owner');
  else
    pid:=(body->>'id')::uuid;
    if (tracker_internal.access_for(pid)).role is null then raise exception 'forbidden'; end if;
    select * into target from tracker_internal.projects where id=pid for update;
    member:=tracker_internal.access_for(pid);
    if member.role is null or member.role='viewer' or (op='save' and member.role='contributor') then raise exception 'forbidden'; end if;
    if wanted is distinct from target.revision then raise exception 'stale'; end if;
    if op in ('archive','restore') then
      if member.role<>'owner' then raise exception 'forbidden'; end if;
      if (op='archive')=(target.archived_at is not null) then raise exception 'stale'; end if;
      wid:=target.workspace_id;
      perform 1 from tracker_internal.workspaces where id=wid for update;
      if op='restore' then
        max_projects:=(tracker_internal.limits(wid)).project_limit;
        if max_projects is not null and (select count(*) from tracker_internal.projects p
          where p.workspace_id=wid and p.archived_at is null)>=max_projects then raise exception 'project_limit'; end if;
        target.archived_at:=null;
      else
        target.archived_at:=clock_timestamp();
      end if;
      payload:=target.plan;
    elsif target.archived_at is not null then raise exception 'archived';
    elsif op='save' then
      payload:=body->'plan';
      perform tracker_internal.assert_plan(payload);
      if exists(select 1 from tracker_internal.project_memberships pm where pm.project_id=pid and pm.person_id is not null
        and not exists(select 1 from jsonb_array_elements(payload->'people') a where a->>'id'=pm.person_id)) then raise exception 'linked_person'; end if;
    elsif op in ('status','advance') then
      select (a.ord-1)::int,a.j into idx,current_task from jsonb_array_elements(target.plan->'tasks') with ordinality as a(j,ord)
         where a.j->>'id'=body->>'taskId';
      if current_task is null then raise exception 'invalid_request'; end if;
      if member.role='contributor' and not (current_task->'assigneeIds' ? member.person_id) then raise exception 'forbidden'; end if;
      if op='advance' then
        -- Contributors can only set a value on an assigned task. Never trust
        -- client titles, step limits, grouping, parent status or assignments.
        new_value:=body->'value';
        select (ord-1)::int into part_idx from jsonb_array_elements(current_task->'subtasks') with ordinality as s(part,ord)
          where part->>'id'=body->>'subtaskId';
        if part_idx is null or jsonb_typeof(new_value) is distinct from 'number' or new_value::numeric<>trunc(new_value::numeric)
          or new_value::numeric<0 or new_value::numeric>(current_task->'subtasks'->part_idx->'steps')::numeric
          then raise exception 'invalid_progress'; end if;
        pieces:=jsonb_set(current_task->'subtasks',array[part_idx::text,'value'],new_value,false);
        new_status:=tracker_internal.rollup(pieces);
        current_task:=jsonb_set(current_task,'{subtasks}',pieces,false);
      else
        if current_task ? 'subtasks' then raise exception 'invalid_progress'; end if;
        if new_status is null or new_status not in ('todo','done','in_progress') then raise exception 'invalid_request'; end if;
      end if;
      current_task:=jsonb_set(current_task,'{status}',to_jsonb(new_status),false);
      payload:=jsonb_set(target.plan,array['tasks',idx::text],current_task,false);
      perform tracker_internal.assert_plan(payload);
    else raise exception 'invalid_request';
    end if;
    update tracker_internal.projects set revision=revision+1,plan=payload,archived_at=target.archived_at,updated_at=clock_timestamp()
      where id=pid returning * into target;
  end if;
  insert into tracker_internal.mutation_requests(actor_id,request_id,project_id,revision,payload_hash)
    values(actor,rid,pid,target.revision,hash);
  insert into tracker_internal.audit_events(project_id,actor_id,action,revision) values(pid,actor,op,target.revision);
  return tracker_internal.get_project(pid);
end $$;
