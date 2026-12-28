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
