-- 0.24.1 • Prevent older tabs from overwriting a peer decision.

begin;

set local search_path = pg_catalog;

create or replace function tracker_internal.work_evidence(op text, body jsonb) returns jsonb
language plpgsql set search_path='' as $$
declare
  who uuid:=auth.uid(); pid uuid:=(body->>'id')::uuid;
  p tracker_internal.projects; me tracker_internal.project_memberships;
  r tracker_internal.work_receipts; prev tracker_internal.proof_requests;
  cfg tracker_internal.review_settings; data jsonb; rows jsonb; stamp bigint;
  rid uuid:=(body->>'requestId')::uuid;
  rev bigint:=(body->>'revision')::bigint; ver integer:=(body->>'version')::int;
  decision text:=body->>'decision'; detail text:=nullif(btrim(body->>'reason'),''); changed boolean:=false;
  digest bytea:=sha256(convert_to(op||body::text,'UTF8'));
begin
  if who is null or pid is null or octet_length(body::text)>10000 then raise exception 'invalid_request'; end if;
  me:=tracker_internal.access_for(pid);
  if me.user_id is null then raise exception 'forbidden'; end if;
  if op='work_log' then
    if body-array['id','before','taskId','review']<>'{}' or length(body->>'taskId')>64 then raise exception 'invalid_request'; end if;
    select * into p from tracker_internal.projects where id=pid;
    select coalesce(jsonb_agg(tracker_internal.receipt_info(w,who) order by w.revision desc),'[]'::jsonb)
      into rows from (
        select t.* from tracker_internal.work_receipts t
        where t.project_id=pid and (not body ? 'before' or t.revision<(body->>'before')::bigint)
          and (not body ? 'taskId' or t.changes @> jsonb_build_array(jsonb_build_object('task',body->>'taskId')))
          and (body->>'review' is distinct from 'true' or (me.person_id is not null and me.role<>'viewer'
            and t.actor_id is distinct from who and t.actor->>'person' is distinct from me.person_id and t.version>0 and
            not exists(select from tracker_internal.proof_checks v where v.project_id=pid
              and v.revision=t.revision and v.version=t.version and (v.reviewer_id=who or v.reviewer->>'person'=me.person_id))))
        order by t.revision desc limit 31
      ) w;
    return tracker_internal.review_state(pid)||jsonb_build_object(
      'planRevision',p.revision,'me',tracker_internal.work_actor(me,p.plan),
      'hasMore',jsonb_array_length(rows)>30,'receipts',rows-30);
  end if;

  if rid is null or op not in ('require_proof','submit_proof','check_proof') then raise exception 'invalid_request'; end if;
  perform pg_advisory_xact_lock(hashtextextended(who::text||rid::text,319));
  select * into p from tracker_internal.projects where id=pid for update;
  me:=tracker_internal.access_for(pid);
  if me.user_id is null or me.role='viewer' then raise exception 'forbidden'; end if;
  if p.archived_at is not null then raise exception 'archived'; end if;
  select * into prev from tracker_internal.proof_requests where actor_id=who and request_id=rid;
  if found then
    if prev.payload_hash<>digest then raise exception 'idempotency_conflict'; end if;
    return tracker_internal.review_state(pid);
  end if;
  insert into tracker_internal.review_settings(project_id) values(pid) on conflict do nothing;
  select * into cfg from tracker_internal.review_settings where project_id=pid;
  if op='require_proof' then
    if me.role<>'owner' then raise exception 'forbidden'; end if;
    if body-array['id','revision','required','requestId']<>'{}' or
       jsonb_typeof(body->'required') is distinct from 'boolean' then raise exception 'invalid_request'; end if;
    if cfg.revision is distinct from rev then raise exception 'stale_proof'; end if;
    if cfg.required<>(body->>'required')::boolean then
      update tracker_internal.review_settings set required=(body->>'required')::boolean where project_id=pid;
      perform tracker_internal.review_notify(pid,case when cfg.required then 'proof_off' else 'proof_on' end,null);
    end if;
  else
    select * into r from tracker_internal.work_receipts where project_id=pid and revision=rev;
    if not found or r.version is distinct from ver then raise exception 'stale_proof'; end if;
    if op='submit_proof' then
      if me.user_id is distinct from r.actor_id then raise exception 'forbidden'; end if;
      if body-array['id','revision','version','proof','requestId']<>'{}' then raise exception 'invalid_request'; end if;
      data:=tracker_internal.proof_data(body->'proof',true);
      if r.note is not distinct from (data->>'note') and r.link is not distinct from (data->>'url')
        then raise exception 'already_submitted'; end if;
      update tracker_internal.work_receipts set version=version+1,note=data->>'note',link=data->>'url',submitted_at=clock_timestamp()
        where project_id=pid and revision=rev;
      changed:=r.version>0;
      perform tracker_internal.review_notify(pid,'proof',r.changes->0);
    else
      if me.user_id=r.actor_id or me.person_id is null or me.person_id=r.actor->>'person'
        then raise exception 'forbidden'; end if;
      if r.version<1 or r.note is null then raise exception 'proof_required'; end if;
      if body-array['id','revision','version','decision','reason','requestId','previousCheckAt']<>'{}' or
        decision is null or decision not in ('confirm','question') or
        (body ? 'reason' and jsonb_typeof(body->'reason') is distinct from 'string') or
        (decision='question' and coalesce(char_length(detail),0)<4) or char_length(detail)>360
        or detail ~ U&'[\202A-\202E\2066-\2069]' then raise exception 'invalid_proof'; end if;
      if exists(select from tracker_internal.proof_checks v where v.project_id=pid and v.revision=rev and v.version=ver
          and v.reviewer->>'person'=me.person_id and v.reviewer_id<>who) then raise exception 'already_checked'; end if;
      if body?'previousCheckAt' and (jsonb_typeof(body->'previousCheckAt') is distinct from 'string'
        or char_length(body->>'previousCheckAt')>64) then raise exception 'invalid_proof'; end if;
      select jsonb_build_object('at',v.checked_at,'decision',v.decision,'reason',v.reason) into data
        from tracker_internal.proof_checks v where v.project_id=pid and v.revision=rev
          and v.version=ver and v.reviewer_id=who;
      if data->>'decision'=decision and (data->>'reason') is not distinct from detail then
        raise exception 'already_checked';
      end if;
      if (data->'at') is distinct from (body->'previousCheckAt') then raise exception 'stale_proof'; end if;
      -- Bind each decision to a specific version. A replaced note has no valid votes.
      insert into tracker_internal.proof_checks(project_id,revision,version,reviewer_id,reviewer,decision,reason)
        values(pid,rev,ver,who,tracker_internal.work_actor(me,p.plan),decision,detail)
        on conflict(project_id,revision,version,reviewer_id) do update set
          reviewer=excluded.reviewer,decision=excluded.decision,reason=excluded.reason,checked_at=clock_timestamp()
        where tracker_internal.proof_checks.decision<>excluded.decision or
              tracker_internal.proof_checks.reason is distinct from excluded.reason;
      if not found then raise exception 'already_checked'; end if;
      changed:=decision='question';
      if r.actor_id is not null then
        perform tracker_internal.review_notify(pid,case when changed then 'questioned' else 'confirmed' end,r.changes->0,r.actor_id);
      end if;
    end if;
  end if;
  update tracker_internal.review_settings set revision=revision+1,safety_epoch=safety_epoch+changed::int,
    updated_at=clock_timestamp() where project_id=pid returning revision into stamp;
  insert into tracker_internal.proof_requests(actor_id,request_id,project_id,payload_hash) values(who,rid,pid,digest);
  if op in ('submit_proof','check_proof') then
    select * into r from tracker_internal.work_receipts where project_id=pid and revision=rev;
    return tracker_internal.review_state(pid)||jsonb_build_object('receipt',tracker_internal.receipt_info(r,who));
  end if;
  return tracker_internal.review_state(pid);
end $$;

commit;
