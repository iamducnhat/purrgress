-- One server receipt per saved revision, even for a batch of 100 edits.
-- Imported work is a starting state. It can never create receipts or votes.
create table tracker_internal.review_settings (
  project_id uuid primary key references tracker_internal.projects on delete cascade,
  required boolean not null default false,
  revision bigint not null default 0,
  safety_epoch bigint not null default 0,
  updated_at timestamptz not null default now()
);
create table tracker_internal.work_receipts (
  project_id uuid not null references tracker_internal.projects on delete cascade,
  revision bigint not null check(revision>1),
  actor_id uuid references auth.users on delete set null,
  actor jsonb not null,
  changes jsonb not null check(jsonb_array_length(changes)>0),
  recorded_at timestamptz not null default clock_timestamp(),
  was_required boolean not null,
  version integer not null default 0 check(version>=0),
  note text,
  link text,
  submitted_at timestamptz,
  primary key(project_id,revision)
);
create index receipts_by_actor on tracker_internal.work_receipts(project_id,actor_id,revision desc);
create table tracker_internal.proof_checks (
  project_id uuid not null,
  revision bigint not null,
  version int not null check(version>0),
  reviewer_id uuid not null references auth.users on delete cascade,
  reviewer jsonb not null,
  decision text not null check(decision in ('confirm','question')),
  reason text,
  checked_at timestamptz not null default clock_timestamp(),
  primary key(project_id,revision,version,reviewer_id),
  foreign key(project_id,revision) references tracker_internal.work_receipts on delete cascade
);
create index proof_checks_by_reviewer on tracker_internal.proof_checks(project_id,reviewer_id,checked_at desc);
create table tracker_internal.proof_requests (
  actor_id uuid not null references auth.users on delete cascade,
  request_id uuid not null,
  project_id uuid not null references tracker_internal.projects on delete cascade,
  payload_hash bytea not null,
  primary key(actor_id,request_id)
);
alter table tracker_internal.review_settings enable row level security;
alter table tracker_internal.work_receipts enable row level security;
alter table tracker_internal.proof_checks enable row level security;
alter table tracker_internal.proof_requests enable row level security;
revoke all on tracker_internal.review_settings,tracker_internal.work_receipts,
  tracker_internal.proof_checks,tracker_internal.proof_requests from public,anon,authenticated;

alter table tracker_internal.activity drop constraint activity_kind_check,
  add constraint activity_kind_check check(kind in ('joined','paired','declined','unpaired','assigned','ready','updated','progress','completed','reopened','archived','restored','milestone','mention','proof','confirmed','questioned','proof_on','proof_off'));

-- A project identity is captured at the time of an action. Changing an
-- assignment or pairing later does not transfer credit or a review.
create function tracker_internal.work_actor(member tracker_internal.project_memberships, plan jsonb)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object(
    'key',encode(sha256(convert_to(member.project_id::text||'/'||member.user_id::text,'UTF8')),'hex'),
    'name',case when p.display_name<>'Member' and p.display_name !~ '[@[:cntrl:]]' then left(p.display_name,60) end,
    'person',member.person_id,
    'label',(select person->>'name' from jsonb_array_elements(plan->'people') person where person->>'id'=member.person_id),
    'role',member.role)
  from (select (select display_name from tracker_internal.profiles where id=member.user_id) as display_name) p
$$;

create function tracker_internal.proof_data(proof jsonb, mandatory boolean) returns jsonb
language plpgsql immutable set search_path='' as $$
declare detail text; url text;
begin
  if proof is null then
    if mandatory then raise exception 'proof_required'; end if;
    return null;
  end if;
  detail:=btrim(proof->>'note'); url:=nullif(btrim(proof->>'url'),'');
  if jsonb_typeof(proof) is distinct from 'object' or proof-array['note','url']<>'{}'
    or jsonb_typeof(proof->'note') is distinct from 'string'
    or (proof ? 'url' and jsonb_typeof(proof->'url') is distinct from 'string')
    or char_length(detail) not between 8 and 640
    or char_length(regexp_replace(detail,'[[:space:]]','','g'))<4
    or detail ~ U&'[\202A-\202E\2066-\2069]'
    or (url is not null and (char_length(url)>1000 or url ~ '[[:space:][:cntrl:]]'
        or url !~ '^https://[A-Za-z0-9]([A-Za-z0-9.-]{0,251}[A-Za-z0-9])?\.[a-zA-Z]{2,63}([/?#][^[:space:]]*)?$'
        or url ~ U&'[\202A-\202E\2066-\2069]'))
    then raise exception 'invalid_proof'; end if;
  return jsonb_build_object('note',detail,'url',url);
end $$;

create function tracker_internal.work_percent(task jsonb) returns int
language plpgsql immutable set search_path='' as $$
declare amount numeric; total numeric;
begin
  if task is null then return null; end if;
  if task->>'status'='done' then return 100; end if;
  if not task ? 'subtasks' then return case when task->>'status'='todo' then 0 end; end if;
  select sum(w*(item->>'value')::numeric/(item->>'steps')::numeric),sum(w)
    into amount,total
    from (select item,coalesce(item->>'minutes',item->>'weight','1')::numeric w
          from jsonb_array_elements(tracker_internal.effective_parts(task->'subtasks',task->'workflow')) item) q;
  return case when amount>0 then least(99,greatest(1,round(100*amount/total)::int)) else 0 end;
end $$;

create function tracker_internal.review_notify(pid uuid, event text, item jsonb, target uuid default null)
returns void language plpgsql set search_path='' as $$
declare recipient_id uuid;
begin
  for recipient_id in select user_id from tracker_internal.project_memberships
    where project_id=pid and user_id<>auth.uid() and
     ((target is null and role<>'viewer') or (target is not null and user_id=target))
  loop
    perform tracker_internal.post_activity(pid,recipient_id,event,item->>'title',item->>'task');
  end loop;
end $$;

create function tracker_internal.record_work(pid uuid, rev bigint, before_plan jsonb, after_plan jsonb,
  member tracker_internal.project_memberships, proof jsonb)
returns void language plpgsql set search_path='' as $$
declare
  data jsonb; required_now boolean; items jsonb;
begin
  if before_plan->'tasks'=after_plan->'tasks' then return; end if;
  -- Compare by ID. A reorder, edited metadata, retry, or the automatic
  -- creation of the next occurrence is not a manual task contribution.
  with previous as (select a->>'id' id,a from jsonb_array_elements(before_plan->'tasks') a),
       incoming as (select b->>'id' id,b from jsonb_array_elements(after_plan->'tasks') b)
  select jsonb_agg(jsonb_build_object(
    'task',id,'title',coalesce(b,a)->>'title','assignees',coalesce(b,a)->'assigneeIds',
    'kind',case when a is null then 'created' when b is null then 'removed'
      when a->>'status'<>'done' and b->>'status'='done' then 'completed'
      when a->>'status'='done' and b->>'status'<>'done' then 'reopened'
      when a->>'status'='todo' and b->>'status'='in_progress' then 'started'
      when a->'assigneeIds' is distinct from b->'assigneeIds' then 'assigned'
      when a->'subtasks' is distinct from b->'subtasks' and
        (select jsonb_agg(e->'value') from jsonb_array_elements(a->'subtasks') e) is distinct from
        (select jsonb_agg(e->'value') from jsonb_array_elements(b->'subtasks') e) then 'progress'
      else 'edited' end,
    'before',tracker_internal.work_percent(a),'after',tracker_internal.work_percent(b),
    'from',a->>'status','to',b->>'status',
    'fields',(select jsonb_agg(field order by field)
              from jsonb_object_keys(coalesce(b,a)) field where a->field is distinct from b->field)
  ) order by id) into items from previous full join incoming using(id) where a is distinct from b;
  if items is null then return; end if;
  select coalesce((select required from tracker_internal.review_settings where project_id=pid),false) into required_now;
  data:=tracker_internal.proof_data(proof,required_now);
  insert into tracker_internal.work_receipts
    (project_id,revision,actor_id,actor,changes,was_required,version,note,link,submitted_at)
    values(pid,rev,member.user_id,tracker_internal.work_actor(member,before_plan),items,required_now,
      case when data is null then 0 else 1 end,data->>'note',data->>'url',
      case when data is not null then clock_timestamp() end);
  if data is not null then perform tracker_internal.review_notify(pid,'proof',items->0); end if;
end $$;

-- Never count the submitter, the same person in a second account, a viewer
-- or a decision on an older proof. Questions always override confirmations.
create function tracker_internal.receipt_info(r tracker_internal.work_receipts, who uuid)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object(
    'revision',r.revision,'at',r.recorded_at,'mine',r.actor_id is not distinct from who,
    'actor',r.actor,'changes',r.changes,'required',r.was_required,
    'version',r.version,'submittedAt',r.submitted_at,'note',r.note,'url',r.link,
    'checks',coalesce(jsonb_agg(jsonb_build_object('actor',v.reviewer,'decision',v.decision,
       'at',v.checked_at,'reason',v.reason,'mine',who=v.reviewer_id) order by v.checked_at)
       filter(where v.version=r.version),'[]'::jsonb),
    'earlierQuestions',count(*) filter(where v.version<r.version and v.decision='question')
  ) from tracker_internal.proof_checks v where v.project_id=r.project_id and v.revision=r.revision
$$;

create function tracker_internal.review_state(pid uuid) returns jsonb
language sql stable set search_path='' as $$
  select jsonb_build_object('required',coalesce(s.required,false),'revision',coalesce(s.revision,0))
    from (select pid as id) t left join tracker_internal.review_settings s on s.project_id=t.id
$$;

create function tracker_internal.work_evidence(op text, body jsonb) returns jsonb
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
      if body-array['id','revision','version','decision','reason','requestId']<>'{}' or
        decision is null or decision not in ('confirm','question') or
        (body ? 'reason' and jsonb_typeof(body->'reason') is distinct from 'string') or
        (decision='question' and coalesce(char_length(detail),0)<4) or char_length(detail)>360
        or detail ~ U&'[\202A-\202E\2066-\2069]' then raise exception 'invalid_proof'; end if;
      if exists(select from tracker_internal.proof_checks v where v.project_id=pid and v.revision=rev and v.version=ver
          and v.reviewer->>'person'=me.person_id and v.reviewer_id<>who) then raise exception 'already_checked'; end if;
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

revoke all on function tracker_internal.work_actor(tracker_internal.project_memberships,jsonb),
  tracker_internal.proof_data(jsonb,boolean),tracker_internal.work_percent(jsonb),
  tracker_internal.review_notify(uuid,text,jsonb,uuid),
  tracker_internal.record_work(uuid,bigint,jsonb,jsonb,tracker_internal.project_memberships,jsonb),
  tracker_internal.receipt_info(tracker_internal.work_receipts,uuid),
  tracker_internal.review_state(uuid),tracker_internal.work_evidence(text,jsonb)
  from public,anon,authenticated;
