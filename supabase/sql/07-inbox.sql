-- Invitations are read directly from their source. A cancelled, expired or
-- accepted invitation cannot turn into a stale action in another user's inbox.
create function tracker_internal.inbox(op text, body jsonb) returns jsonb
language plpgsql set search_path='' as $$
declare
  current_actor uuid:=auth.uid(); hash_email bytea; invites jsonb; feed jsonb; unread int;
  lim int:=greatest(20,least(100,coalesce((body->>'limit')::int,30)));
  watermark timestamptz:=clock_timestamp();
  cursor_time timestamptz:=(body->>'beforeAt')::timestamptz;
  cursor_id uuid:=(body->>'beforeId')::uuid;
  only_new boolean:=coalesce((body->>'unreadOnly')::boolean,false);
begin
  if (cursor_time is null)<>(cursor_id is null) then raise exception 'invalid_request'; end if;
  if op='read_activity' then
    if body ? 'event' then
      update tracker_internal.activity set read_at=watermark
        where recipient=current_actor and id=(body->>'event')::uuid and read_at is null;
    elsif body ? 'through' then
      update tracker_internal.activity set read_at=watermark
        where recipient=current_actor and read_at is null and created_at<=least(watermark,(body->>'through')::timestamptz);
    else raise exception 'invalid_request'; end if;
  end if;
  select sha256(convert_to(lower(btrim(u.email)),'UTF8')) into hash_email from auth.users u
    where u.id=current_actor and u.email_confirmed_at is not null;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',v.id,'project',v.project_name,'role',v.role,'person',v.person_name,'title',v.position,
    'pair',v.pair_user is not null,'sender',v.sender,'expiresAt',v.expires_at) order by v.created_at desc),'[]')
  into invites from (
    select i.id,i.role,i.pair_user,i.expires_at,i.created_at,p.plan#>>'{project,name}' project_name,
      ident.j->>'name' person_name,ident.j->>'role' position,
      coalesce(nullif(pr.display_name,'Member'),nullif(left(split_part(u.email,'@',1),32),''),'Chủ dự án') sender
    from tracker_internal.project_invitations i join tracker_internal.projects p on p.id=i.project_id
      join auth.users u on u.id=i.invited_by left join tracker_internal.profiles pr on pr.id=i.invited_by
      left join lateral (select j from jsonb_array_elements(p.plan->'people') j where j->>'id'=i.person_id limit 1) ident on true
    where hash_email is not null and ((i.pair_user is null and i.email_hash=hash_email) or i.pair_user=current_actor)
      and i.revoked_at is null and i.accepted_at is null and i.expires_at>watermark and p.archived_at is null
      and (i.person_id is null or ident.j is not null)
    order by i.created_at desc limit 100
  ) v;
  select count(*) into unread from tracker_internal.activity where recipient=current_actor and read_at is null;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',a.id,'projectId',a.project_id,'project',p.plan#>>'{project,name}','kind',a.kind,'at',a.created_at,
    'subject',a.subject,'detail',a.summary,'read',a.read_at is not null,'taskId',a.task_id,
    'author',case when a.actor is null then null else
      coalesce(nullif(pr.display_name,'Member'),nullif(left(split_part(u.email,'@',1),32),''),'Thành viên') end)
    order by a.created_at desc,a.id desc),'[]') into feed
  from (select * from tracker_internal.activity n where n.recipient=current_actor
    and (not only_new or n.read_at is null)
    and (cursor_time is null or (n.created_at,n.id)<(cursor_time,cursor_id))
    order by n.created_at desc,n.id desc limit lim+1) a
    join tracker_internal.projects p on p.id=a.project_id
    join tracker_internal.project_memberships m on m.project_id=a.project_id and m.user_id=current_actor
    left join tracker_internal.profiles pr on pr.id=a.actor left join auth.users u on u.id=a.actor;
  return jsonb_build_object('invitations',invites,'events',feed-lim,'more',jsonb_array_length(feed)>lim,
      'unread',unread,'through',watermark);
end $$;

-- Emit activity in the transaction that stores the new plan. A rollback or
-- idempotent retry cannot leave a phantom notification.
create function tracker_internal.project_activity() returns trigger
language plpgsql set search_path='' as $$
declare
  project_owner uuid; member record; changed record; total int:=0; label text; event text;
  summary text; first_change jsonb; old_first jsonb; gates text[]; sender uuid:=auth.uid();
begin
  select user_id into project_owner from tracker_internal.project_memberships
    where project_id=new.id and role='owner';
  if old.archived_at is distinct from new.archived_at then
    for member in select user_id from tracker_internal.project_memberships where project_id=new.id and user_id<>sender loop
      perform tracker_internal.post_activity(new.id,member.user_id,case when new.archived_at is null then 'restored' else 'archived' end);
    end loop;
    return new;
  end if;
  if new.plan=old.plan then return new; end if;

  if old.plan->'people' is distinct from new.plan->'people' then
    -- A new name or role requires a fresh invitation. Never substitute a
    -- different identity behind the label the recipient agreed to.
    update tracker_internal.project_invitations i set revoked_at=clock_timestamp()
     where i.project_id=new.id and i.person_id is not null and i.accepted_at is null and i.revoked_at is null
       and not exists(select 1 from jsonb_array_elements(old.plan->'people') a
         join jsonb_array_elements(new.plan->'people') b on a->>'id'=b->>'id'
         where a->>'id'=i.person_id and a->>'role'=b->>'role' and a->>'name'=b->>'name');
  end if;

  if sender is distinct from project_owner then
    for changed in
      with prev as (select t->>'id' id,t from jsonb_array_elements(old.plan->'tasks') t),
        curr as (select t->>'id' id,t from jsonb_array_elements(new.plan->'tasks') t)
      select a.t before,b.t after from prev a full join curr b using(id) where a.t is distinct from b.t
    loop
      total:=total+1;
      if total=1 then first_change:=changed.after; old_first:=changed.before; end if;
    end loop;
    event:='updated';
    if total=1 and first_change is not null then
      label:=first_change->>'title';
      if first_change->>'status'='done' and old_first->>'status' is distinct from 'done' then event:='completed';
      elsif old_first->>'status'='done' and first_change->>'status'<>'done' then event:='reopened';
      elsif old_first->'status' is distinct from first_change->'status' or
        old_first->'subtasks' is distinct from first_change->'subtasks' then event:='progress'; end if;
      if first_change ? 'subtasks' then
        select count(*) filter(where j->'value'=j->'steps')||'/'||count(*)||' việc con' into summary
          from jsonb_array_elements(first_change->'subtasks') j;
        select b->>'title'||' · '||(b->>'value')||'/'||(b->>'steps')||coalesce(' '||(b->>'unit'),'')
          into label from jsonb_array_elements(first_change->'subtasks') b
          join jsonb_array_elements(old_first->'subtasks') a on a->>'id'=b->>'id'
          where a->'value'<>b->'value' and b->>'kind'='slider' limit 1;
        summary:=coalesce(label,summary);
      end if;
      perform tracker_internal.post_activity(new.id,project_owner,event,first_change->>'title',first_change->>'id',summary);
    else
      perform tracker_internal.post_activity(new.id,project_owner,event,
        case when total>0 then total||' công việc' else 'Thông tin dự án' end);
    end if;
  end if;

  if new.plan->'tasks' is distinct from old.plan->'tasks' then
    -- Group bulk assignments, producing one next action per recipient.
    for changed in
      with prev as materialized (select t->>'id' id,t from jsonb_array_elements(old.plan->'tasks') t),
        curr as materialized (select t->>'id' id,t from jsonb_array_elements(new.plan->'tasks') t),
        was as (select coalesce(jsonb_object_agg(id,true),'{}') ids from prev where t->>'status'='done'),
        now_done as (select coalesce(jsonb_object_agg(id,true),'{}') ids from curr where t->>'status'='done'),
        signals as (
          select m.user_id, b.id,b.t->>'title' title,
           case when a.t is null or not (a.t->'assigneeIds' ? m.person_id) then 'assigned'
             when not (now_done.ids ?& array(select jsonb_array_elements_text(b.t->'dependsOn'))) then null
             when not (was.ids ?& array(select jsonb_array_elements_text(a.t->'dependsOn'))) then 'ready'
           end kind
          from curr b left join prev a using(id)
           join lateral jsonb_array_elements_text(b.t->'assigneeIds') assignee(person) on true
           join tracker_internal.project_memberships m on m.project_id=new.id and m.person_id=assignee.person
           cross join was cross join now_done
          where m.user_id<>sender and b.t->>'status'<>'done'
        )
      select distinct on(user_id,kind) user_id,kind,id,title,count(*) over(partition by user_id,kind) n
        from signals where kind is not null order by user_id,kind,id
    loop
      perform tracker_internal.post_activity(new.id,changed.user_id,changed.kind,changed.title,changed.id,
        case when changed.n>1 then 'Và '||(changed.n-1)||' việc khác' end);
    end loop;
    if sender is distinct from project_owner then
      with prev as (select coalesce(jsonb_object_agg(t->>'id',true),'{}') ids from jsonb_array_elements(old.plan->'tasks') t where t->>'status'='done'),
        curr as (select coalesce(jsonb_object_agg(t->>'id',true),'{}') ids from jsonb_array_elements(new.plan->'tasks') t where t->>'status'='done')
      select array_agg(gate->>'name' order by pos) into gates
      from jsonb_array_elements(new.plan->'milestones') with ordinality gates_list(gate,pos) cross join prev cross join curr
      where jsonb_array_length(gate->'taskIds')>0 and (curr.ids ?& array(select jsonb_array_elements_text(gate->'taskIds')))
        and not (prev.ids ?& array(select jsonb_array_elements_text(gate->'taskIds')));
      if gates is not null then
        -- A single handoff can close several gates. Give the owner one alert
        -- with the count and the individual gate names in plan order.
        perform tracker_internal.post_activity(new.id,project_owner,'milestone',
          case when cardinality(gates)=1 then gates[1] else cardinality(gates)||' mốc đã đạt' end,null,
          case when cardinality(gates)>1 then array_to_string(gates,' · ') end);
      end if;
    end if;
  end if;
  return new;
end $$;
create trigger project_activity after update of plan,archived_at on tracker_internal.projects
  for each row execute function tracker_internal.project_activity();
