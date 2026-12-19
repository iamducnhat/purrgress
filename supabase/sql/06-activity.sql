-- A person's role on a plan (e.g. Photographer) and their access level are independent.
-- A contributor still needs an assignment identity, never implicit write access.
alter table tracker_internal.project_memberships drop constraint project_memberships_check,
  add constraint contributor_requires_person check (role<>'contributor' or person_id is not null);
alter table tracker_internal.project_invitations drop constraint project_invitations_check,
  add column pair_user uuid references auth.users(id) on delete cascade,
  add column created_at timestamptz not null default now(),
  add constraint invitation_requires_person check ((role<>'contributor' and pair_user is null) or person_id is not null);
create index pending_by_recipient on tracker_internal.project_invitations(email_hash,expires_at)
  where revoked_at is null and accepted_at is null;
create index pending_by_account on tracker_internal.project_invitations(pair_user,expires_at)
  where revoked_at is null and accepted_at is null and pair_user is not null;

create table tracker_internal.activity (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null,
  recipient uuid not null,
  actor uuid references auth.users(id) on delete set null,
  kind text not null check (kind in ('joined','paired','declined','unpaired','assigned','ready','updated','progress','completed','reopened','archived','restored','milestone')),
  task_id text,
  subject text,
  summary text,
  created_at timestamptz not null default clock_timestamp(),
  read_at timestamptz,
  foreign key (project_id,recipient) references tracker_internal.project_memberships(project_id,user_id) on delete cascade
);
alter table tracker_internal.activity enable row level security;
create index inbox_by_user on tracker_internal.activity(recipient,created_at desc,id desc);
create index unread_by_user on tracker_internal.activity(recipient,created_at desc,id desc) where read_at is null;
create index inbox_memberships on tracker_internal.activity(project_id,recipient);

create view tracker_internal.subtasks with (security_invoker=true) as
  select t.workspace_id,t.project_id,t.task_id,p->>'id' subtask_id,ord position,
    p->>'kind' kind,p->>'title' title,p->>'group' group_label,p->>'unit' unit,
    (p->'steps')::int steps,(p->'value')::int value
  from tracker_internal.tasks t cross join lateral
    jsonb_array_elements(t.detail->'subtasks') with ordinality s(p,ord);

create function tracker_internal.rollup(pieces jsonb) returns text
language sql immutable set search_path='' as $$
  select case when bool_and(part->'value'=part->'steps') then 'done'
    when bool_or((part->'value')::numeric>0) then 'in_progress' else 'todo' end
  from jsonb_array_elements(pieces) part
$$;

create function tracker_internal.post_activity(pid uuid, who uuid, event text, title text default null,
   task text default null, info text default null) returns void
language plpgsql set search_path='' as $$
declare sender uuid:=auth.uid();
begin
  if who is null or who=sender then return; end if;
  -- Coalesce consecutive, still-unread changes to a single task for this recipient.
  if task is not null and event in ('progress','completed','reopened','updated') then
    delete from tracker_internal.activity a where a.recipient=who and a.project_id=pid
      and a.actor=sender and a.task_id=task and a.read_at is null
      and a.kind in ('progress','completed','reopened','updated')
      and a.created_at>clock_timestamp()-interval '10 minutes';
  end if;
  insert into tracker_internal.activity(project_id,recipient,actor,kind,task_id,subject,summary)
    values(pid,who,sender,event,task,left(title,240),left(info,220));
end $$;
