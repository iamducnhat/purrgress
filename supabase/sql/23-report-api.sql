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
