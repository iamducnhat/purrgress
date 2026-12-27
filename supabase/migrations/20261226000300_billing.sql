-- No self-hosted limits, credentials or payment activation are implied by
-- a migration. The operator installs a scoped proof and a sandbox tester.
begin;
set local search_path = pg_catalog;

create table tracker_internal.billing_access(
  mode text primary key check(mode in ('sandbox','live')),
  proof_hash bytea not null unique check(octet_length(proof_hash)=32),
  tester uuid references auth.users(id) on delete cascade,
  check ((mode='sandbox')=(tester is not null))
);
create table tracker_internal.billing_checkouts(
  mode text not null references tracker_internal.billing_access on delete cascade,
  workspace_id uuid not null references tracker_internal.workspaces on delete cascade,
  lease uuid not null,
  tier text not null check (tier in ('pro','team')),
  expires_at timestamptz not null,
  checkout_id uuid,
  primary key(mode,workspace_id)
);
create table tracker_internal.billing_events(
  mode text not null check(mode in ('sandbox','live')),
  event_id text not null check(char_length(event_id) between 1 and 160),
  created_at timestamptz not null default now(),
  primary key(mode,event_id)
);
create table tracker_internal.billing_subscriptions(
  mode text not null check(mode in ('sandbox','live')),
  subscription_id uuid not null,
  workspace_id uuid not null references tracker_internal.workspaces on delete cascade,
  tier text not null check(tier in ('pro','team')),
  state text not null check(state in ('incomplete','incomplete_expired','trialing','active','past_due','canceled','unpaid','paused','trial_ended')),
  cancel_at_end boolean not null,
  valid_until timestamptz,
  modified_at timestamptz not null,
  primary key(mode,subscription_id)
);
create index billing_per_workspace on tracker_internal.billing_subscriptions(mode,workspace_id,modified_at desc);
alter table tracker_internal.billing_access enable row level security;
alter table tracker_internal.billing_checkouts enable row level security;
alter table tracker_internal.billing_events enable row level security;
alter table tracker_internal.billing_subscriptions enable row level security;
revoke all on tracker_internal.billing_access,tracker_internal.billing_checkouts,tracker_internal.billing_events,tracker_internal.billing_subscriptions from public,anon,authenticated;

-- A narrowly scoped Worker capability, unrelated to the project API and
-- intentionally unable to read or write a person's boards or memberships.
-- Never put proof values in requests sent by a browser.
create function public.tracker_billing_v1(proof text, op text, body jsonb)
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

  if op in ('apply','status') then return latest;
  elsif op='lease' then
    if current_tier<>'free' or sub.state in ('past_due','paused','unpaid','incomplete') then
      return latest||'{"manage":true}'::jsonb;
    end if;
    selected:=body->>'tier';
    select * into checkout from tracker_internal.billing_checkouts c where c.mode=cfg.mode and c.workspace_id=wid;
    if found and checkout.expires_at>now() then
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
revoke all on function public.tracker_billing_v1(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.tracker_billing_v1(text,text,jsonb) to anon;
commit;
