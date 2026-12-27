-- Narrow checkout capability. This function cannot read a project document,
-- proof, published report, customer email or any account credentials.
create function public.tracker_report_order_v1(proof text,op text,body jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  cfg tracker_internal.billing_access; pid uuid; who uuid; wid uuid;
  row_order tracker_internal.report_orders;
  lease_id uuid; incoming timestamptz; enabled boolean; eid text;
begin
  if proof is null or length(proof) not between 32 and 128 or jsonb_typeof(body) is distinct from 'object'
    or octet_length(body::text)>2500 then raise exception 'forbidden'; end if;
  select * into cfg from tracker_internal.billing_access a where a.mode=body->>'mode'
    and a.proof_hash=sha256(convert_to(proof,'UTF8'));
  if not found then raise exception 'forbidden'; end if;
  if op='apply' then
    -- Match a checkout issued here, never a project ID supplied in metadata.
    select o.project_id,o.owner_id into pid,who from tracker_internal.report_orders o
      where o.mode=cfg.mode and o.checkout_id=(body->>'checkout')::uuid and o.lease=(body->>'lease')::uuid;
    if not found then return '{"ignored":true}'::jsonb; end if;
  else
    pid:=(body->>'id')::uuid;
    who:=(body->>'actor')::uuid;
  end if;
  if who is null or pid is null or (cfg.mode='sandbox' and cfg.tester is distinct from who)
    then return '{"enabled":false}'::jsonb; end if;
  select p.workspace_id into wid from tracker_internal.projects p where p.id=pid
    and (op='apply' or p.archived_at is null) for update;
  if wid is null or not exists(select from tracker_internal.project_memberships m
     where m.project_id=pid and m.user_id=who and m.role='owner') or
     not exists(select from tracker_internal.workspaces w where w.id=wid and w.created_by=who)
     then return '{"enabled":false}'::jsonb; end if;
  select * into row_order from tracker_internal.report_orders where mode=cfg.mode and project_id=pid for update;
  if op='apply' then
    incoming:=(body->>'modified')::timestamptz;
    enabled:=(body->>'paid')::boolean;
    eid:=body->>'event';
    if incoming is null or not isfinite(incoming) or enabled is null or eid is null or body->>'order' is null
       then raise exception 'invalid_request'; end if;
    if row_order.checkout_id is distinct from (body->>'checkout')::uuid
       or row_order.lease is distinct from (body->>'lease')::uuid or row_order.owner_id is distinct from who
       or wid is distinct from (body->>'workspace')::uuid
       or (row_order.order_id is not null and row_order.order_id<>(body->>'order')::uuid)
       then return '{"ignored":true}'::jsonb; end if;
    insert into tracker_internal.billing_events(mode,event_id) values(cfg.mode,eid) on conflict do nothing;
    if not found then return '{"duplicate":true}'::jsonb; end if;
    -- A refund is final for this checkout, including a reordered paid event.
    if row_order.modified_at is not null and (not row_order.paid or (enabled and row_order.modified_at>=incoming))
       then return '{"ignored":true}'::jsonb; end if;
    update tracker_internal.report_orders set order_id=(body->>'order')::uuid,
      paid=enabled, modified_at=incoming, expires_at=case when enabled then expires_at else now() end
      where mode=cfg.mode and project_id=pid;
    if not enabled then
      delete from tracker_internal.report_links where project_id=pid and purchased=cfg.mode;
    end if;
    return jsonb_build_object('paid',enabled);
  end if;
  if op='lease' then
    if row_order.paid then return '{"enabled":true,"purchased":true}'::jsonb; end if;
    if row_order.expires_at>now() then
      return jsonb_build_object('enabled',true,'workspace',wid,'busy',true,'checkout',row_order.checkout_id,'lease',row_order.lease);
    end if;
    lease_id:=gen_random_uuid();
    insert into tracker_internal.report_orders(mode,project_id,owner_id,lease,expires_at)
      values(cfg.mode,pid,who,lease_id,now()+interval '90 seconds')
      on conflict (mode,project_id) do update set lease=lease_id,owner_id=who,checkout_id=null,
        expires_at=excluded.expires_at,order_id=null,modified_at=null;
    return jsonb_build_object('enabled',true,'workspace',wid,'lease',lease_id);
  elsif op='created' and not row_order.paid and row_order.owner_id=who and row_order.lease=(body->>'lease')::uuid
      and row_order.checkout_id is null and row_order.expires_at>now() and body->>'checkout' is not null
      and (body->>'expires')::timestamptz between now() and now()+interval '2 days' then
    update tracker_internal.report_orders set checkout_id=(body->>'checkout')::uuid,expires_at=(body->>'expires')::timestamptz
      where project_id=pid and mode=cfg.mode;
    return '{"ok":true}'::jsonb;
  elsif op='release' and not row_order.paid and row_order.checkout_id=(body->>'checkout')::uuid
      and row_order.owner_id=who then
    update tracker_internal.report_orders set expires_at=now() where project_id=pid and mode=cfg.mode;
    return '{"ok":true}'::jsonb;
  end if;
  raise exception 'stale';
end $$;
revoke all on function public.tracker_report_order_v1(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.tracker_report_order_v1(text,text,jsonb) to anon;
