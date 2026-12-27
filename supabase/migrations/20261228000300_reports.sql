-- 0.20 • Owner-published read-only reports, visibility controls and per-project orders.

begin;

set local search_path = pg_catalog;

-- Worker-mediated, read-only snapshots. The publishing path requires both
-- the signed-in owner and a scoped server credential. There is no table API.
create table tracker_internal.report_access (
  singleton boolean primary key default true check(singleton),
  proof_hash bytea not null check(octet_length(proof_hash)=32)
);
create table tracker_internal.report_orders (
  mode text not null check (mode in ('live','sandbox')),
  project_id uuid not null references tracker_internal.projects on delete cascade,
  owner_id uuid not null references auth.users on delete cascade,
  lease uuid not null,
  checkout_id uuid,
  expires_at timestamptz not null,
  order_id uuid,
  modified_at timestamptz,
  paid boolean not null default false,
  primary key(mode,project_id),
  unique(mode,checkout_id),
  unique(mode,order_id),
  check(not paid or (order_id is not null and checkout_id is not null))
);
create table tracker_internal.report_links (
  id uuid primary key,
  project_id uuid not null references tracker_internal.projects on delete cascade,
  owner_id uuid not null references auth.users on delete cascade,
  seed uuid not null,
  code_hash bytea not null unique check(octet_length(code_hash)=32),
  scope text not null check(scope in ('full','masked')),
  show_names boolean not null,
  show_proof boolean not null,
  version int not null default 1,
  request_id uuid not null,
  project_revision bigint not null,
  evidence_revision bigint not null,
  epoch bigint not null,
  purchased text check(purchased in ('sandbox','live')),
  content jsonb not null,
  updated_at timestamptz not null default now(),
  expires_at timestamptz not null,
  check(scope='full' or (not show_proof and purchased is not null)),
  check(octet_length(content::text) between 20 and 6291456),
  unique(owner_id,request_id)
);
create index report_by_project on tracker_internal.report_links(project_id,expires_at);
create index report_by_expiry on tracker_internal.report_links(expires_at);
create table tracker_internal.report_usage(
  project_id uuid primary key references tracker_internal.projects on delete cascade,
  used int not null check(used between 0 and 60),
  day date not null,
  today int not null check(today between 0 and 12)
);
alter table tracker_internal.report_access enable row level security;
alter table tracker_internal.report_orders enable row level security;
alter table tracker_internal.report_links enable row level security;
alter table tracker_internal.report_usage enable row level security;
revoke all on tracker_internal.report_access,tracker_internal.report_orders,
  tracker_internal.report_links,tracker_internal.report_usage from public,anon,authenticated;

-- Never make a previously distributed link work again on restore.
create function tracker_internal.close_reports() returns trigger language plpgsql security definer
set search_path='' as $$
begin
  delete from tracker_internal.report_links where project_id=new.id;
  return new;
end $$;
revoke all on function tracker_internal.close_reports() from public,anon,authenticated;
create trigger close_reports after update of archived_at on tracker_internal.projects
  for each row when (new.archived_at is not null and old.archived_at is null)
  execute function tracker_internal.close_reports();

-- Snapshots that include retracted proof stop resolving immediately. The
-- owner can publish a freshly reviewed version to the same URL or revoke it.
create function tracker_internal.report_capabilities(pid uuid, actor uuid, provider text)
returns jsonb language sql stable set search_path='' as $$
  with rights as(
    select exists(select from tracker_internal.billing_access b where b.mode=provider
      and (b.mode='live' or b.tester=actor)) payable,
    exists(select from tracker_internal.report_orders o where o.project_id=pid
      and o.owner_id=actor and o.mode=provider and o.paid) purchased,
    exists(select from tracker_internal.projects p join tracker_internal.subscriptions s
      on s.workspace_id=p.workspace_id where p.id=pid and s.plan_code in ('pro','team')
      and (s.valid_until is null or s.valid_until>now())) subscriber,
    exists(select from tracker_internal.projects p join tracker_internal.billing_subscriptions b
      on b.workspace_id=p.workspace_id where p.id=pid and b.mode=provider and b.tier in ('pro','team')
      and b.state in ('active','trialing') and b.valid_until>now()) paying)
  select jsonb_build_object(
    'enabled',payable,'sandbox',payable and provider='sandbox',
    'masked',payable and purchased,
    'capacity',case when subscriber or (payable and (purchased or paying)) then 10 else 1 end,
    'remaining',least(60-coalesce(u.used,0),12-case when u.day=current_date then u.today else 0 end))
  from rights left join tracker_internal.report_usage u on u.project_id=pid
$$;
revoke all on function tracker_internal.report_capabilities(uuid,uuid,text) from public,anon,authenticated;

create function public.tracker_report_v1(proof text,op text,body jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  who uuid:=auth.uid(); pid uuid; rid uuid; req uuid; p tracker_internal.projects;
  item tracker_internal.report_links; settings tracker_internal.review_settings;
  limits jsonb; provider text; n int; count_all bigint; choices jsonb; receipts jsonb;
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
        and (l.purchased is null or exists(
          select from tracker_internal.report_orders o join tracker_internal.billing_access a on a.mode=o.mode
            where o.project_id=l.project_id and o.owner_id=l.owner_id and o.mode=l.purchased
              and o.paid and (o.mode='live' or a.tester=l.owner_id)));
    if not found then return '{"gone":true}'::jsonb; end if;
    return jsonb_build_object('version',item.version,'expires',item.expires_at,'published',item.updated_at)
      ||case when op='read' then jsonb_build_object('report',item.content) else '{}'::jsonb end;
  end if;
  pid:=(body->>'id')::uuid;
  rid:=(body->>'link')::uuid;
  provider:=body->>'mode';
  if who is null or pid is null or provider is null or provider not in ('live','sandbox','off')
    or not exists(select from tracker_internal.project_memberships m
      where m.project_id=pid and m.user_id=who and m.role='owner') then raise exception 'forbidden'; end if;
  select * into p from tracker_internal.projects where id=pid for update;
  if p.id is null or p.archived_at is not null or not exists(select from tracker_internal.project_memberships m
    where m.project_id=pid and m.user_id=who and m.role='owner') then raise exception 'forbidden'; end if;
  select * into settings from tracker_internal.review_settings where project_id=pid;
  safety:=coalesce(settings.safety_epoch,0); evidence:=coalesce(settings.revision,0);
  limits:=tracker_internal.report_capabilities(pid,who,provider);
  if op='list' then
    -- Retire expired copies on normal use, even if the project is never opened again.
    delete from tracker_internal.report_links where id in (select x.id from tracker_internal.report_links x
      where x.expires_at<=now() order by x.expires_at limit 32 for update skip locked);
    select coalesce(jsonb_agg(jsonb_build_object('id',l.id,'seed',l.seed,'scope',l.scope,'names',l.show_names,
      'proof',l.show_proof,'version',l.version,'updated',l.updated_at,'expires',l.expires_at,
      'revision',l.project_revision,'old',l.project_revision<>p.revision or l.evidence_revision<>evidence,
      'paused',l.epoch<>safety or (l.purchased is not null and (l.purchased<>provider or not (limits->>'masked')::boolean)))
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
    if not (limits->>'masked')::boolean then raise exception 'payment_required'; end if;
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
    if not (limits->>'masked')::boolean then raise exception 'payment_required'; end if;
    return jsonb_build_object('titles',(select coalesce(jsonb_agg(t->>'title' order by i),'[]')
      from jsonb_array_elements(p.plan->'tasks') with ordinality a(t,i)));
  end if;
  if op not in ('source','publish') or body->>'scope' is null or body->>'scope' not in ('full','masked')
    then raise exception 'invalid_request'; end if;
  masked:=body->>'scope'='masked';
  if masked and not (limits->>'masked')::boolean then raise exception 'payment_required'; end if;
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
    if item.request_id=req then return jsonb_build_object('id',rid,'seed',item.seed,'version',item.version,'expires',item.expires_at); end if;
    -- A link cannot change from masked to full on refresh.
    if item.version<>expected or item.scope<>body->>'scope' or (masked and item.purchased is distinct from provider) then raise exception 'stale'; end if;
  else
    if expected<>0 then raise exception 'stale'; end if;
    select count(*) into n from tracker_internal.report_links where project_id=pid and expires_at>now();
    if n>=(limits->>'capacity')::int then raise exception 'report_limit'; end if;
  end if;
  insert into tracker_internal.report_links as l(id,project_id,owner_id,seed,code_hash,scope,show_names,show_proof,
    version,request_id,project_revision,evidence_revision,epoch,purchased,content,updated_at,expires_at)
    values(rid,pid,who,(body->>'seed')::uuid,decode(body->>'digest','hex'),body->>'scope',(body->'report'->>'names')::boolean,
      (body->'report'->>'proof')::boolean,expected+1,req,p.revision,evidence,safety,
      case when masked then provider end,body->'report',now(),now()+make_interval(days=>span))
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

commit;
