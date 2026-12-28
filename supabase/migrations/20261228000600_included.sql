-- 0.23 • Include private reports and make one larger group available on Free.

begin;

set local search_path = pg_catalog;

-- A hosted plan may allow one larger active project. NULL keeps the
-- self-hosted default without a cap or a designated project.
alter table tracker_internal.subscription_plans add column regular_project_seats integer
  check(regular_project_seats is null or
    (seat_limit is not null and regular_project_seats between 1 and seat_limit-1));

-- A person on several active boards uses one seat. An archived invitation
-- alone does not reserve a seat forever. The owner always counts.
create function tracker_internal.active_seats(wid uuid, restoring uuid default null, newcomer uuid default null)
returns integer language sql stable set search_path='' as $$
  select count(*)::int from (
    select m.user_id from tracker_internal.workspace_memberships m
      where m.workspace_id=wid and not m.via_invite
    union
    select m.user_id from tracker_internal.project_memberships m
      join tracker_internal.projects p on p.id=m.project_id
      where p.workspace_id=wid and (p.archived_at is null or p.id=restoring)
    union select newcomer where newcomer is not null
  ) as seats
$$;
create function tracker_internal.large_projects(wid uuid, regular integer)
returns setof uuid language sql stable set search_path='' as $$
  select p.id from tracker_internal.projects p join tracker_internal.project_memberships m
    on m.project_id=p.id where p.workspace_id=wid and p.archived_at is null and regular is not null
    group by p.id having count(*)>regular
$$;

-- Called only after the project and workspace rows are locked. Check even if
-- the recipient has previously joined a different project in this workspace.
create function tracker_internal.check_seats(wid uuid, pid uuid, newcomer uuid)
returns void language plpgsql set search_path='' as $$
declare
  plan tracker_internal.subscription_plans:=tracker_internal.limits(wid);
  count_after int;
begin
  if plan.seat_limit is null then return; end if;
  if plan.regular_project_seats is not null then
    select count(*)+case when newcomer is null then 0 else 1 end into count_after
      from tracker_internal.project_memberships where project_id=pid;
    if count_after>plan.regular_project_seats and exists(
      select from tracker_internal.large_projects(wid,plan.regular_project_seats) p where p<>pid
    ) then raise exception 'group_limit'; end if;
  end if;
  if tracker_internal.active_seats(wid,pid,newcomer)>plan.seat_limit then
    raise exception 'seat_limit';
  end if;
end $$;
revoke all on function tracker_internal.active_seats(uuid,uuid,uuid),
  tracker_internal.large_projects(uuid,integer), tracker_internal.check_seats(uuid,uuid,uuid)
  from public,anon,authenticated;

-- Retire order creation and reconciliation. The private historical ledger is
-- retained for accounting. No API role can access it.
revoke all on function public.tracker_report_order_v1(text,text,jsonb) from public,anon,authenticated;
alter table tracker_internal.report_links
  add constraint masked_without_proof check(scope='full' or not show_proof);
alter table tracker_internal.report_links drop constraint report_links_check;
-- Only migrate links that could actually be read under the old rules.
-- A paused, invalid, archived, refunded or expired snapshot cannot become public.
update tracker_internal.report_links l set purchased=null
 where l.purchased is not null and l.expires_at>now()
   and exists(select from tracker_internal.report_orders o
     join tracker_internal.billing_access b on b.mode=o.mode
     join tracker_internal.projects p on p.id=o.project_id
     join tracker_internal.project_memberships m on m.project_id=p.id and m.role='owner'
     left join tracker_internal.review_settings s on s.project_id=p.id
     where o.project_id=l.project_id and o.owner_id=l.owner_id and o.mode=l.purchased
       and o.paid and (o.mode='live' or b.tester=l.owner_id) and p.archived_at is null
       and m.user_id=l.owner_id and coalesce(s.safety_epoch,0)=l.epoch);

-- Masking is always included. The effective subscription decides only how
-- many simultaneous links the owner can publish. No provider lookup is needed.
create or replace function tracker_internal.report_capabilities(pid uuid, actor uuid, provider text)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('masked',true,
    'capacity',case when (tracker_internal.limits(p.workspace_id)).code in ('pro','team') then 10 else 1 end,
    'remaining',greatest(0,least(60-coalesce(u.used,0),12-case when u.day=current_date then u.today else 0 end)))
  from tracker_internal.projects p left join tracker_internal.report_usage u on u.project_id=p.id
  where p.id=pid
$$;

-- Lock a project before changing invitations or bindings. Joining by code and
-- accepting via the bell consume the same row and the same seat allocation.
create or replace function tracker_internal.sharing(op text, body jsonb) returns jsonb
language plpgsql set search_path='' as $$
declare
  actor uuid:=auth.uid(); pid uuid; target tracker_internal.projects; invitation tracker_internal.project_invitations;
  token text; digest_email bytea; target_email text; requested text:=body->>'role'; person text:=nullif(body->>'person','');
  removed uuid; notice jsonb:='{}'; counterpart uuid; inv uuid; project_owner uuid;
  responding boolean:=op in ('join','accept','decline'); binding tracker_internal.project_memberships;
  label text; recipient text;
  via_link boolean:=op='invite_link'; via_friend boolean:=op='invite_contact'; friend uuid;
begin
  if via_link or via_friend then op:='invite'; end if;
  if responding then
    select sha256(convert_to(lower(btrim(u.email)),'UTF8')) into digest_email
      from auth.users u where u.id=actor and u.email_confirmed_at is not null;
    if digest_email is null then raise exception 'invalid_invitation'; end if;
    if op='join' then
      token:=body->>'code';
      if token is null or token !~ '^[a-f0-9]{64}$' then raise exception 'invalid_invitation'; end if;
      select i.id into inv from tracker_internal.project_invitations i where i.pair_user is null
        and i.token_hash=sha256(convert_to(token,'UTF8'))
        and (i.link_only or i.direct_user=actor or (i.direct_user is null and i.email_hash=digest_email));
    else inv:=(body->>'invitation')::uuid;
    end if;
    select i.project_id into pid from tracker_internal.project_invitations i where i.id=inv
      and ((i.pair_user is null and i.direct_user is null and not i.link_only and i.email_hash=digest_email)
        or i.pair_user=actor or i.direct_user=actor
        or (op='join' and i.link_only and i.token_hash=sha256(convert_to(token,'UTF8'))))
      and i.accepted_at is null and i.revoked_at is null and i.expires_at>clock_timestamp();
    if pid is null then raise exception 'invalid_invitation'; end if;
  else
    pid:=(body->>'id')::uuid;
    if (tracker_internal.access_for(pid)).role is null then raise exception 'forbidden'; end if;
  end if;
  select * into target from tracker_internal.projects where id=pid for update;
  if not found then raise exception 'forbidden'; end if;
  select m.user_id into project_owner from tracker_internal.project_memberships m where m.project_id=pid and m.role='owner';
  if not responding and actor is distinct from project_owner and not
    (op='unpair' and actor is not distinct from (body->>'userId')::uuid) then raise exception 'forbidden'; end if;
  if target.archived_at is not null and op in ('invite','join','pair','accept') then raise exception 'archived'; end if;
  if op='members' then
    return jsonb_build_object(
      'regularSeats',(tracker_internal.limits(target.workspace_id)).regular_project_seats,
      'seatLimit',(tracker_internal.limits(target.workspace_id)).seat_limit,
      'groupElsewhere',exists(select from tracker_internal.large_projects(target.workspace_id,
        (tracker_internal.limits(target.workspace_id)).regular_project_seats) g where g<>pid),
      'members',coalesce((select jsonb_agg(jsonb_build_object('userId',m.user_id,'role',m.role,'person',m.person_id,
        'name',case when m.user_id=actor then 'Bạn' else coalesce(nullif(p.display_name,'Member'),left(split_part(u.email,'@',1),32),'Thành viên') end)
        order by m.joined_at) from tracker_internal.project_memberships m
        left join tracker_internal.profiles p on p.id=m.user_id left join auth.users u on u.id=m.user_id where m.project_id=pid),'[]'),
      'pending',coalesce((select jsonb_agg(jsonb_build_object('id',i.id,'recipient',i.recipient,'role',i.role,
        'person',i.person_id,'pairUser',i.pair_user,'expiresAt',i.expires_at,'linkOnly',i.link_only,'direct',i.direct_user is not null)
        order by i.expires_at) from tracker_internal.project_invitations i where i.project_id=pid
        and i.expires_at>clock_timestamp() and i.accepted_at is null and i.revoked_at is null),'[]')
    );
  elsif op in ('invite','pair') then
    if op='pair' then
      counterpart:=(body->>'userId')::uuid;
      select * into binding from tracker_internal.project_memberships m where m.project_id=pid and m.user_id=counterpart;
      if not found or person is null then raise exception 'invalid_person'; end if;
      if binding.person_id is not null then raise exception 'linked_person'; end if;
      requested:=binding.role;
      select lower(btrim(u.email)) into target_email from auth.users u where u.id=counterpart;
    else
      if via_friend then
        select case when c.sender=actor then c.recipient else c.sender end into friend
          from tracker_internal.contacts c where c.id=(body->>'contact')::uuid and c.state='connected'
            and actor in (c.sender,c.recipient) for share;
        if friend is null then raise exception 'contact_changed'; end if;
        select lower(btrim(u.email)) into target_email from auth.users u where u.id=friend and u.email_confirmed_at is not null;
      elsif not via_link then target_email:=lower(btrim(body->>'email')); end if;
      if requested is null or requested not in ('viewer','editor','contributor') or
        (requested='contributor' and person is null) then raise exception 'invalid_invitation'; end if;
      if exists(select from tracker_internal.project_memberships m join auth.users u on m.user_id=u.id
        where m.project_id=pid and lower(btrim(u.email))=target_email) then raise exception 'already_member'; end if;
    end if;
    if not via_link and (target_email is null or length(target_email)>254 or target_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$')
      then raise exception 'invalid_invitation'; end if;
    if person is not null and not exists(select 1 from tracker_internal.project_people a where a.project_id=pid and a.person_id=person)
       then raise exception 'invalid_person'; end if;
    if person is not null and exists(select 1 from tracker_internal.project_memberships m where m.project_id=pid and m.person_id=person)
       then raise exception 'linked_person'; end if;
    digest_email:=case when via_link then sha256(convert_to(gen_random_uuid()::text,'UTF8'))
      else sha256(convert_to(target_email,'UTF8')) end;
    update tracker_internal.project_invitations i set revoked_at=now()
     where i.project_id=pid and (i.email_hash=digest_email or i.person_id=person or i.pair_user=counterpart or i.direct_user=friend)
       and i.revoked_at is null and i.accepted_at is null;
    if counterpart=actor then
      update tracker_internal.project_memberships set person_id=person where project_id=pid and user_id=actor;
      notice:=jsonb_build_object('linked',true);
    else
      if (select count(*) from tracker_internal.project_invitations i where i.project_id=pid and i.accepted_at is null
        and i.revoked_at is null and i.expires_at>now())>=200 then raise exception 'invite_limit'; end if;
      token:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
      recipient:=case when via_link then 'Link' when via_friend then tracker_internal.contact_name(friend)
        when counterpart is null then left(split_part(target_email,'@',1),2)||'…@'||split_part(target_email,'@',2)
        else coalesce((select nullif(display_name,'Member') from tracker_internal.profiles where id=counterpart),
          left(split_part(target_email,'@',1),32)) end;
      insert into tracker_internal.project_invitations(workspace_id,project_id,email_hash,recipient,token_hash,role,person_id,invited_by,expires_at,pair_user,link_only,direct_user)
      values(target.workspace_id,pid,digest_email,recipient,sha256(convert_to(token,'UTF8')),requested,person,actor,clock_timestamp()+interval '48 hours',counterpart,via_link,friend)
      returning * into invitation;
      notice:=jsonb_build_object('id',invitation.id,'expiresAt',invitation.expires_at);
      if op='invite' and not via_friend then notice:=notice||jsonb_build_object('code',token); end if;
    end if;
  elsif responding then
    select * into invitation from tracker_internal.project_invitations i
      where i.id=inv and i.project_id=pid and ((i.pair_user is null and i.direct_user is null and not i.link_only and i.email_hash=digest_email)
        or i.pair_user=actor or i.direct_user=actor
        or (op='join' and i.link_only and i.token_hash=sha256(convert_to(token,'UTF8'))))
      and i.accepted_at is null and i.revoked_at is null and i.expires_at>clock_timestamp() for update;
    if not found then raise exception 'invalid_invitation'; end if;
    if op='join' and body ? 'expectedName' and body->>'expectedName' is distinct from target.plan#>>'{project,name}' then
      raise exception 'changed_invite';
    end if;
    if invitation.person_id is not null then
      select a.display_name||' · '||a.role_label into label from tracker_internal.project_people a
        where a.project_id=pid and a.person_id=invitation.person_id;
      if label is null then raise exception 'invalid_person'; end if;
    end if;
    if op='decline' then
      update tracker_internal.project_invitations set revoked_at=clock_timestamp() where id=inv;
      -- Declining a cold invitation must not disclose an account ID or profile.
      insert into tracker_internal.activity(project_id,recipient,kind,subject,summary)
        values(pid,project_owner,'declined',invitation.recipient,label);
    else
      if invitation.person_id is not null and exists(select from tracker_internal.project_memberships m
        where m.project_id=pid and m.person_id=invitation.person_id) then raise exception 'linked_person'; end if;
      if invitation.pair_user is not null then
        update tracker_internal.project_memberships set person_id=invitation.person_id
          where project_id=pid and user_id=actor and person_id is null and role=invitation.role;
        if not found then raise exception 'invalid_invitation'; end if;
      else
        if (tracker_internal.access_for(pid)).role is not null then raise exception 'invalid_invitation'; end if;
        perform 1 from tracker_internal.workspaces w where w.id=target.workspace_id for update;
        perform tracker_internal.check_seats(target.workspace_id,pid,actor);
        if not exists(select 1 from tracker_internal.workspace_memberships w where w.workspace_id=target.workspace_id and w.user_id=actor) then
          insert into tracker_internal.workspace_memberships(workspace_id,user_id,role,via_invite)
           values(target.workspace_id,actor,'member',true);
        end if;
        insert into tracker_internal.project_memberships(workspace_id,project_id,user_id,role,person_id)
          values(target.workspace_id,pid,actor,invitation.role,invitation.person_id);
      end if;
      update tracker_internal.project_invitations set accepted_at=clock_timestamp() where id=inv;
      perform tracker_internal.post_activity(pid,project_owner,case when invitation.person_id is null then 'joined' else 'paired' end,label);
      notice:=tracker_internal.get_project(pid);
    end if;
  elsif op='unpair' then
    counterpart:=(body->>'userId')::uuid;
    select * into binding from tracker_internal.project_memberships m where m.project_id=pid and m.user_id=counterpart;
    if not found or binding.person_id is null or binding.person_id is distinct from person then raise exception 'invalid_person'; end if;
    select a.display_name||' · '||a.role_label into label from tracker_internal.project_people a
      where a.project_id=pid and a.person_id=binding.person_id;
    update tracker_internal.project_memberships set person_id=null,role=case when role='contributor' then 'viewer' else role end
     where project_id=pid and user_id=counterpart;
    perform tracker_internal.post_activity(pid,case when actor=project_owner then counterpart else project_owner end,'unpaired',label);
  elsif op='revoke' then
    update tracker_internal.project_invitations set revoked_at=clock_timestamp()
      where id=(body->>'invitation')::uuid and project_id=pid and revoked_at is null and accepted_at is null;
    if not found then raise exception 'invalid_invitation'; end if;
  elsif op='remove' then
    removed:=(body->>'userId')::uuid;
    perform 1 from tracker_internal.workspaces w where w.id=target.workspace_id for update;
    update tracker_internal.project_invitations set revoked_at=clock_timestamp()
      where project_id=pid and pair_user=removed and accepted_at is null and revoked_at is null;
    delete from tracker_internal.project_memberships where project_id=pid and user_id=removed and role<>'owner';
    if not found then raise exception 'forbidden'; end if;
    delete from tracker_internal.workspace_memberships w where w.workspace_id=target.workspace_id
      and w.user_id=removed and w.via_invite and not exists(select 1 from tracker_internal.project_memberships m
        where m.workspace_id=w.workspace_id and m.user_id=w.user_id);
  else raise exception 'invalid_request';
  end if;
  insert into tracker_internal.audit_events(project_id,actor_id,action,revision) values(pid,actor,op,target.revision);
  return notice;
end $$;

create or replace function tracker_internal.write_project(op text, body jsonb) returns jsonb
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
        perform tracker_internal.check_seats(wid,pid,null);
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
        new_status:=tracker_internal.rollup(tracker_internal.effective_parts(pieces,current_task->'workflow'));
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
    if op in ('save','status','advance') then
      perform tracker_internal.record_work(pid,target.revision+1,target.plan,payload,member,body->'proof');
    end if;
    update tracker_internal.projects set revision=revision+1,plan=payload,archived_at=target.archived_at,updated_at=clock_timestamp()
      where id=pid returning * into target;
  end if;
  insert into tracker_internal.mutation_requests(actor_id,request_id,project_id,revision,payload_hash)
    values(actor,rid,pid,target.revision,hash);
  insert into tracker_internal.audit_events(project_id,actor_id,action,revision) values(pid,actor,op,target.revision);
  return tracker_internal.get_project(pid);
end $$;

create or replace function tracker_internal.overview(actor uuid) returns jsonb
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
     'progressUnits',tracker_internal.progress_units(p.plan->'tasks'),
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
      'seats',tracker_internal.active_seats(personal),
      'regularSeats',(tracker_internal.limits(personal)).regular_project_seats,
      'groupProjects',array(select g from tracker_internal.large_projects(personal,
        (tracker_internal.limits(personal)).regular_project_seats) g),
      'projectLimit',(tracker_internal.limits(personal)).project_limit,
      'seatLimit',(tracker_internal.limits(personal)).seat_limit,
      'monthlyAiLimit',coalesce((tracker_internal.limits(personal)).monthly_ai_limit,0),
      'aiUsed',(select count(*) from tracker_internal.ai_runs where workspace_id=personal
        and created_at>=date_trunc('month',now(),'UTC')
        and (state='succeeded' or (state='reserved' and created_at>now()-interval '4 minutes')))
    ));
end $$;

create or replace function public.tracker_report_v1(proof text,op text,body jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  who uuid:=auth.uid(); pid uuid; rid uuid; req uuid; p tracker_internal.projects;
  item tracker_internal.report_links; settings tracker_internal.review_settings;
  limits jsonb; n int; count_all bigint; choices jsonb; receipts jsonb;
  span int; masked boolean; expected int; safety bigint; evidence bigint; result jsonb;
begin
  if proof is null or length(proof) not between 32 and 128 or
     jsonb_typeof(body) is distinct from 'object' or octet_length(body::text)>6600000
     or not exists(select from tracker_internal.report_access a where a.proof_hash=sha256(convert_to(proof,'UTF8')))
     then raise exception 'forbidden'; end if;
  if op in ('read','ping') then
    if body-array['digest']<>'{}' or coalesce(body->>'digest','') !~ '^[0-9a-f]{64}$' then raise exception 'invalid_request'; end if;
    select l.* into item from tracker_internal.report_links l
      join tracker_internal.projects p1 on p1.id=l.project_id
      left join tracker_internal.review_settings s on s.project_id=l.project_id
      where l.code_hash=decode(body->>'digest','hex') and l.expires_at>now() and p1.archived_at is null
        and coalesce(s.safety_epoch,0)=l.epoch and exists(select from tracker_internal.project_memberships m
          where m.project_id=l.project_id and m.role='owner' and m.user_id=l.owner_id)
        and l.purchased is null;
    if not found then return '{"gone":true}'::jsonb; end if;
    return jsonb_build_object('version',item.version,'expires',item.expires_at,'published',item.updated_at)
      ||case when op='read' then jsonb_build_object('report',item.content) else '{}'::jsonb end;
  end if;
  pid:=(body->>'id')::uuid;
  rid:=(body->>'link')::uuid;
  if who is null or pid is null
    or not exists(select from tracker_internal.project_memberships m
      where m.project_id=pid and m.user_id=who and m.role='owner') then raise exception 'forbidden'; end if;
  select * into p from tracker_internal.projects where id=pid for update;
  if p.id is null or p.archived_at is not null or not exists(select from tracker_internal.project_memberships m
    where m.project_id=pid and m.user_id=who and m.role='owner') then raise exception 'forbidden'; end if;
  select * into settings from tracker_internal.review_settings where project_id=pid;
  safety:=coalesce(settings.safety_epoch,0); evidence:=coalesce(settings.revision,0);
  limits:=tracker_internal.report_capabilities(pid,who,null);
  if op='list' then
    -- Retire expired copies on normal use, even if the project is never opened again.
    delete from tracker_internal.report_links where id in (select x.id from tracker_internal.report_links x
      where x.expires_at<=now() order by x.expires_at limit 32 for update skip locked);
    select coalesce(jsonb_agg(jsonb_build_object('id',l.id,'seed',l.seed,'scope',l.scope,'names',l.show_names,
      'proof',l.show_proof,'version',l.version,'updated',l.updated_at,'expires',l.expires_at,
      'revision',l.project_revision,'old',l.project_revision<>p.revision or l.evidence_revision<>evidence,
      'paused',l.epoch<>safety or l.purchased is not null)
      order by l.updated_at desc),'[]') into choices from tracker_internal.report_links l
      where l.project_id=pid and l.owner_id=who and l.expires_at>now();
    return limits||jsonb_build_object('links',choices,'revision',p.revision,'evidence',evidence);
  end if;
  if op='revoke' then
    delete from tracker_internal.report_links where project_id=pid and owner_id=who and id=rid and version=(body->>'version')::int;
    if not found and exists(select from tracker_internal.report_links where id=rid and project_id=pid) then raise exception 'stale'; end if;
    return '{"ok":true}'::jsonb;
  end if;
  if (body->>'revision')::bigint is distinct from p.revision then raise exception 'stale'; end if;
  if op='screen' then
    n:=(body->>'units')::integer;
    if n is null or n not between 1 and 10 or n>(limits->>'remaining')::integer then raise exception 'report_quota'; end if;
    -- Reserve even if the vendor times out, and bound aggregate spend regardless of project count.
    perform pg_advisory_xact_lock(274,20);
    if (select coalesce(sum(u.today),0) from tracker_internal.report_usage u where u.day=current_date)+n>100
      then raise exception 'report_quota'; end if;
    insert into tracker_internal.report_usage as u(project_id,used,day,today) values(pid,n,current_date,n)
      on conflict(project_id) do update set used=u.used+n,day=current_date,
        today=case when u.day=current_date then u.today+n else n end;
    return '{"ok":true}'::jsonb;
  end if;
  if op='titles' then
    return jsonb_build_object('titles',(select coalesce(jsonb_agg(t->>'title' order by i),'[]')
      from jsonb_array_elements(p.plan->'tasks') with ordinality a(t,i)));
  end if;
  if op not in ('source','publish') or body->>'scope' is null or body->>'scope' not in ('full','masked')
    then raise exception 'invalid_request'; end if;
  masked:=body->>'scope'='masked';
  if op='source' then
    select count(*) into count_all from tracker_internal.work_receipts where project_id=pid;
    -- Limit response size without losing the fact that earlier edits exist.
    with recent as (
      select tracker_internal.receipt_info(w,null) doc,w.revision from tracker_internal.work_receipts w
        where w.project_id=pid order by w.revision desc limit 2500
    ), sized as (select doc,revision,sum(octet_length(doc::text)) over(order by revision desc) bytes from recent)
    select coalesce(jsonb_agg(doc order by revision desc),'[]') into receipts from sized where bytes<=3600000;
    if count_all>0 and jsonb_array_length(receipts)=0 then raise exception 'report_size'; end if;
    return jsonb_build_object('plan',p.plan,'revision',p.revision,'evidence',evidence,
      'receiptCount',count_all,'receipts',receipts);
  end if;
  req:=(body->>'request')::uuid;
  span:=(body->>'days')::int;
  expected:=(body->>'version')::int;
  if rid is null or req is null or expected is null or expected<0 or span is null or span not in (1,7,30,90)
     or coalesce(body->>'digest','') !~ '^[0-9a-f]{64}$' or jsonb_typeof(body->'report') is distinct from 'object'
     or (body->'report'->>'revision')::bigint is distinct from p.revision
     or body->'report'->>'scope' is distinct from body->>'scope'
     or (masked and (body->'report'->>'proof')::boolean)
     then raise exception 'invalid_request'; end if;
  if (body->'report'->>'evidence')::bigint is distinct from evidence then raise exception 'stale'; end if;
  select * into item from tracker_internal.report_links where id=rid;
  if found then
    if item.owner_id<>who or item.project_id<>pid or item.expires_at<=now() then raise exception 'forbidden'; end if;
    if item.purchased is not null then raise exception 'stale'; end if;
    if item.request_id=req then return jsonb_build_object('id',rid,'seed',item.seed,'version',item.version,'expires',item.expires_at); end if;
    -- A link cannot change from masked to full on refresh.
    if item.version<>expected or item.scope<>body->>'scope' then raise exception 'stale'; end if;
  else
    if expected<>0 then raise exception 'stale'; end if;
  end if;
  -- Existing snapshots survive a downgrade until expiration. Only allow
  -- renewals once the owner is within the new limit.
  select count(*) into n from tracker_internal.report_links where project_id=pid and id<>rid and expires_at>now();
  if n>=(limits->>'capacity')::int then raise exception 'report_limit'; end if;
  insert into tracker_internal.report_links as l(id,project_id,owner_id,seed,code_hash,scope,show_names,show_proof,
    version,request_id,project_revision,evidence_revision,epoch,purchased,content,updated_at,expires_at)
    values(rid,pid,who,(body->>'seed')::uuid,decode(body->>'digest','hex'),body->>'scope',(body->'report'->>'names')::boolean,
      (body->'report'->>'proof')::boolean,expected+1,req,p.revision,evidence,safety,
      null,body->'report',now(),now()+make_interval(days=>span))
    on conflict(id) do update set version=l.version+1,request_id=excluded.request_id,epoch=excluded.epoch,
      project_revision=p.revision,evidence_revision=evidence,show_names=excluded.show_names,
      show_proof=excluded.show_proof,content=excluded.content,updated_at=now(),expires_at=excluded.expires_at
    where l.project_id=pid and l.owner_id=who and l.version=expected and l.scope=excluded.scope
      and l.expires_at>now()
    returning * into item;
  if not found then raise exception 'stale'; end if;
  return jsonb_build_object('id',rid,'seed',item.seed,'version',item.version,'expires',item.expires_at);
end $$;
revoke all on function public.tracker_report_v1(text,text,jsonb) from public;
grant execute on function public.tracker_report_v1(text,text,jsonb) to anon,authenticated;

create or replace function public.tracker_billing_v1(proof text, op text, body jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  cfg tracker_internal.billing_access; wid uuid; actor uuid; selected text; membership uuid;
  sub tracker_internal.billing_subscriptions; checkout tracker_internal.billing_checkouts;
  current_tier text:='free'; latest jsonb; lease_id uuid;
begin
  if proof is null or length(proof) not between 32 and 128 or jsonb_typeof(body) is distinct from 'object'
    or octet_length(body::text)>2500 then raise exception 'forbidden'; end if;
  select * into cfg from tracker_internal.billing_access b where b.mode=body->>'mode'
    and b.proof_hash=sha256(convert_to(proof,'UTF8'));
  if not found then raise exception 'forbidden'; end if;
  if op='apply' then
    wid:=(body->>'workspace')::uuid;
    select w.created_by into actor from tracker_internal.workspaces w where w.id=wid for update;
  else
    actor:=(body->>'actor')::uuid;
    select w.id into wid from tracker_internal.workspaces w where w.created_by=actor for update;
  end if;
  if actor is null or wid is null or (cfg.mode='sandbox' and cfg.tester is distinct from actor) then
    return jsonb_build_object('enabled',false);
  end if;
  select m.user_id into membership from tracker_internal.workspace_memberships m
  where m.workspace_id=wid and m.user_id=actor and m.role='owner';
  if membership is null then return jsonb_build_object('enabled',false); end if;

  if op='apply' then
    insert into tracker_internal.billing_events(mode,event_id) values(cfg.mode,body->>'event') on conflict do nothing;
    if not found then return jsonb_build_object('duplicate',true); end if;
    insert into tracker_internal.billing_subscriptions as prev
      (mode,subscription_id,workspace_id,tier,state,cancel_at_end,valid_until,modified_at)
    values(cfg.mode,(body->>'subscription')::uuid,wid,body->>'tier',body->>'state',(body->>'cancelAtEnd')::boolean,
      (body->>'until')::timestamptz,(body->>'modified')::timestamptz)
    on conflict (mode,subscription_id) do update set tier=excluded.tier,state=excluded.state,
      cancel_at_end=excluded.cancel_at_end,valid_until=excluded.valid_until,modified_at=excluded.modified_at
    where prev.workspace_id=excluded.workspace_id and prev.modified_at<excluded.modified_at;
    if not found then return jsonb_build_object('ignored',true); end if;
    if body->>'state' in ('active','trialing') then
      delete from tracker_internal.billing_checkouts c where c.workspace_id=wid and c.mode=cfg.mode;
    end if;
  end if;

  select * into sub from tracker_internal.billing_subscriptions b
   where b.workspace_id=wid and b.mode=cfg.mode
   order by (b.state in ('active','trialing') and coalesce(b.valid_until>now(),false)) desc,
      b.modified_at desc, b.subscription_id desc limit 1;
  if sub.state in ('active','trialing') and sub.valid_until>now() then current_tier:=sub.tier; end if;
  if op='apply' and cfg.mode='live' then
    update tracker_internal.subscriptions s set plan_code=current_tier,plan_revision=1,
      provider_ref=case when current_tier<>'free' then 'polar:'||sub.subscription_id end,
      valid_until=case when current_tier<>'free' then sub.valid_until end
    where s.workspace_id=wid and (s.provider_ref is null or s.provider_ref like 'polar:%');
    if not found then raise exception 'provider_conflict'; end if;
  end if;
  latest:=jsonb_build_object('enabled',true,'workspace',wid,'tier',current_tier,'customer',sub.subscription_id is not null,
    'state',sub.state,'until',sub.valid_until,'cancelAtEnd',coalesce(sub.cancel_at_end,false));

  if op='status' then
    select * into checkout from tracker_internal.billing_checkouts c where c.mode=cfg.mode and c.workspace_id=wid;
    if found and current_tier='free' and checkout.checkout_id is not null then
      return latest||jsonb_build_object('checkout',checkout.checkout_id,'pendingTier',checkout.tier);
    end if;
    return latest;
  elsif op='apply' then return latest;
  elsif op='lease' then
    if current_tier<>'free' or sub.state in ('active','trialing','past_due','paused','unpaid','incomplete') then
      return latest||'{"manage":true}'::jsonb;
    end if;
    selected:=body->>'tier';
    select * into checkout from tracker_internal.billing_checkouts c where c.mode=cfg.mode and c.workspace_id=wid;
    if found and (checkout.checkout_id is not null or checkout.expires_at>now()) then
      return latest||jsonb_build_object('busy',true,'checkout',checkout.checkout_id,'tier',checkout.tier);
    end if;
    lease_id:=gen_random_uuid();
    insert into tracker_internal.billing_checkouts(mode,workspace_id,lease,expires_at,tier)
      values(cfg.mode,wid,lease_id,now()+interval '90 seconds',selected)
    on conflict(mode,workspace_id) do update set lease=excluded.lease,expires_at=excluded.expires_at,
      checkout_id=null,tier=excluded.tier;
    return latest||jsonb_build_object('lease',lease_id);
  elsif op='created' then
    update tracker_internal.billing_checkouts c set checkout_id=(body->>'checkout')::uuid,
      expires_at=(body->>'expires')::timestamptz
      where c.workspace_id=wid and c.mode=cfg.mode and c.lease=(body->>'lease')::uuid and c.checkout_id is null;
    if not found then raise exception 'stale'; end if;
    return '{"ok":true}';
  elsif op='release' then
    delete from tracker_internal.billing_checkouts c where c.mode=cfg.mode and c.workspace_id=wid and (
      (c.lease=(body->>'lease')::uuid and c.checkout_id is null) or c.checkout_id=(body->>'checkout')::uuid);
    return '{"ok":true}';
  end if;
  raise exception 'invalid_request';
end $$;

commit;
