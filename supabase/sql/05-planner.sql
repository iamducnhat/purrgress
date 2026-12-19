-- End users never receive provider credentials or the planner proof. The web
-- backend calls the same authenticated RPC as the app, with an extra capability.
-- No key with table access or RLS bypass is needed. The operator must insert
-- the single control row and set explicit monthly_ai_limit values to opt in.
create table tracker_internal.ai_control (
  singleton boolean primary key default true check(singleton),
  proof_hash bytea not null check(octet_length(proof_hash)=32),
  daily_attempt_limit int not null check(daily_attempt_limit between 0 and 1000000)
);
create table tracker_internal.ai_runs (
  actor_id uuid not null references auth.users,
  workspace_id uuid not null references tracker_internal.workspaces,
  request_id uuid not null,
  state text not null check(state in ('reserved','succeeded','failed')),
  created_at timestamptz not null default now(),
  closed_at timestamptz,
  primary key(actor_id,request_id),
  check((state='reserved')=(closed_at is null))
);
create index ai_budget on tracker_internal.ai_runs(workspace_id, created_at);
create index ai_global on tracker_internal.ai_runs(created_at);

create function tracker_internal.planner(op text,body jsonb) returns jsonb
language plpgsql set search_path='' as $$
declare actor uuid:=auth.uid(); wid uuid; rid uuid;
  settings tracker_internal.ai_control;
  quota integer; used integer; stamp timestamptz:=clock_timestamp();
  start_month timestamptz:=date_trunc('month',stamp,'UTC');
  start_day timestamptz:=date_trunc('day',stamp,'UTC');
  lease timestamptz:=stamp - interval '4 minutes';
  active boolean; exhausted boolean; outcome text;
begin
  if actor is null or octet_length(body::text)>512 or (body->>'proof') is null
     or (body->>'proof') !~ '^[0-9a-f]{64}$' then raise exception 'ai_off'; end if;
  -- Serialize reservations, including the last slot of the global safety cap.
  select * into settings from tracker_internal.ai_control
    where singleton and proof_hash=sha256(convert_to(body->>'proof','UTF8')) for update;
  if not found then raise exception 'ai_off'; end if;
  if not exists(select 1 from auth.users u where u.id=actor and u.email_confirmed_at is not null)
    then raise exception 'unverified'; end if;
  -- Project roles and being invited to a paid workspace never confer credits.
  select w.id into wid from tracker_internal.workspaces w where w.created_by=actor;
  if not found then raise exception 'ai_off'; end if;
  if op<>'ai_info' then
    rid:=(body->>'requestId')::uuid;
    if rid is null then raise exception 'invalid_request'; end if;
  end if;
  if op='ai_finish' then
    outcome:=body->>'outcome';
    if outcome is null or outcome not in ('succeeded','failed') then raise exception 'invalid_request'; end if;
    update tracker_internal.ai_runs r set state=outcome,closed_at=stamp
      where actor_id=actor and workspace_id=wid and request_id=rid and state='reserved' and created_at>lease;
    if not found then raise exception 'invalid_reservation'; end if;
    return jsonb_build_object('finished',true);
  end if;
  quota:=(tracker_internal.limits(wid)).monthly_ai_limit;
  if coalesce(quota,0)<=0 or settings.daily_attempt_limit=0 then raise exception 'ai_off'; end if;
  select count(*) into used from tracker_internal.ai_runs r where r.workspace_id=wid
    and created_at>=start_month and (state='succeeded' or (state='reserved' and created_at>lease));
  select exists(select 1 from tracker_internal.ai_runs r where r.workspace_id=wid and state='reserved' and created_at>lease) into active;
  select count(*)>=settings.daily_attempt_limit into exhausted from tracker_internal.ai_runs r where created_at>=start_day;
  if op='ai_info' then
    return jsonb_build_object('remaining',greatest(0,quota-used),'busy',active,'paused',exhausted);
  end if;
  if op<>'ai_claim' then raise exception 'invalid_request'; end if;
  if exists(select 1 from tracker_internal.ai_runs where actor_id=actor and request_id=rid) then raise exception 'duplicate_request'; end if;
  if active then raise exception 'busy'; end if;
  if used>=quota then raise exception 'ai_limit'; end if;
  if exhausted then raise exception 'ai_paused'; end if;
  insert into tracker_internal.ai_runs(actor_id,workspace_id,request_id,state,created_at)
    values(actor,wid,rid,'reserved',stamp);
  return jsonb_build_object('reserved',true);
end $$;
