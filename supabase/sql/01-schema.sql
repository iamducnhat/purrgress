-- The Supabase Auth schema and anon/authenticated roles must already exist.
-- Only the security-invoker wrapper in public is an exposed PostgREST RPC.
begin;
create schema tracker_internal;
revoke all on schema tracker_internal from public, anon, authenticated;
alter default privileges in schema tracker_internal revoke execute on functions from public;
set local search_path = pg_catalog;

create table tracker_internal.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 160),
  theme text check(theme in ('tabby-cat','black-cat','ginger-cat','white-pearl')),
  created_at timestamptz not null default now()
);
create table tracker_internal.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 160),
  created_by uuid not null unique references auth.users(id),
  created_at timestamptz not null default now()
);
create table tracker_internal.workspace_memberships (
  workspace_id uuid not null references tracker_internal.workspaces on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  role text not null check (role in ('owner','admin','member')),
  via_invite boolean not null default false,
  primary key(workspace_id,user_id),
  joined_at timestamptz not null default now()
);
create index workspace_by_user on tracker_internal.workspace_memberships(user_id,workspace_id);

-- NULL means no cap for seats and projects. Platform AI is opt-in.
-- A NULL or zero monthly_ai_limit disables paid inference for that tier.
create table tracker_internal.subscription_plans (
  code text not null check (code in ('free','pro','team')),
  revision integer not null check(revision>0),
  project_limit int check(project_limit>=0),
  seat_limit int check(seat_limit>=1),
  monthly_ai_limit int check(monthly_ai_limit>=0),
  primary key(code,revision)
);
insert into tracker_internal.subscription_plans(code,revision) values ('free',1),('pro',1),('team',1);
create table tracker_internal.subscriptions (
  workspace_id uuid primary key references tracker_internal.workspaces on delete cascade,
  plan_code text not null default 'free',
  plan_revision int not null default 1,
  provider_ref text unique,
  valid_until timestamptz,
  foreign key (plan_code,plan_revision) references tracker_internal.subscription_plans
);
create table tracker_internal.projects (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references tracker_internal.workspaces,
  created_by uuid not null references auth.users,
  revision bigint not null default 1 check(revision>0),
  plan jsonb not null,
  archived_at timestamptz,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique(workspace_id,id)
);
create table tracker_internal.project_memberships (
  workspace_id uuid not null,
  project_id uuid not null,
  user_id uuid not null,
  role text not null check(role in ('owner','editor','contributor','viewer')),
  person_id text,
  joined_at timestamptz not null default now(),
  primary key (project_id,user_id),
  unique(project_id,person_id),
  foreign key(workspace_id,project_id) references tracker_internal.projects(workspace_id,id) on delete cascade,
  foreign key(workspace_id,user_id) references tracker_internal.workspace_memberships(workspace_id,user_id),
  check((role='contributor')=(person_id is not null))
);
create unique index one_project_owner on tracker_internal.project_memberships(project_id) where role='owner';
create index project_by_user on tracker_internal.project_memberships(user_id,project_id);
create table tracker_internal.project_invitations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  project_id uuid not null,
  email_hash bytea not null,
  recipient text not null,
  token_hash bytea unique not null,
  role text not null check(role in ('editor','contributor','viewer')),
  person_id text,
  invited_by uuid not null references auth.users(id),
  expires_at timestamptz not null,
  accepted_at timestamptz,
  revoked_at timestamptz,
  foreign key(workspace_id,project_id) references tracker_internal.projects(workspace_id,id) on delete cascade,
  check((role='contributor')=(person_id is not null))
);
create index pending_invitations on tracker_internal.project_invitations(project_id)
 where accepted_at is null and revoked_at is null;
create table tracker_internal.audit_events (
  id bigint generated always as identity primary key,
  project_id uuid not null references tracker_internal.projects,
  actor_id uuid not null references auth.users,
  action text not null,
  revision bigint not null,
  created_at timestamptz not null default now()
);
create index audit_by_project on tracker_internal.audit_events(project_id,created_at desc);
create table tracker_internal.mutation_requests (
  actor_id uuid not null references auth.users,
  request_id uuid not null,
  project_id uuid not null references tracker_internal.projects,
  revision bigint not null,
  payload_hash bytea not null,
  created_at timestamptz not null default now(),
  primary key(actor_id,request_id)
);

-- A canonical JSONB document per project makes a reviewed plan one atomic write.
-- Read-only relational projections always refer to that exact revision.
create view tracker_internal.periods with (security_invoker=true) as
 select p.workspace_id,p.id project_id,j->>'id' period_id,ord position,j->>'label' label,
       (j->>'startDate')::date starts_on,(j->>'endDate')::date ends_on
 from tracker_internal.projects p cross join lateral jsonb_array_elements(p.plan->'periods') with ordinality as a(j,ord);
create view tracker_internal.goals with (security_invoker=true) as
 select p.workspace_id,p.id project_id,j->>'id' goal_id,ord position,j->>'name' name,j->>'successCriteria' success_criteria
 from tracker_internal.projects p cross join lateral jsonb_array_elements(p.plan->'goals') with ordinality as a(j,ord);
create view tracker_internal.project_people with (security_invoker=true) as
 select p.workspace_id,p.id project_id,j->>'id' person_id,j->>'name' display_name,j->>'role' role_label,
        (j->>'capacityMinutesPerWeek')::int minutes_per_week
 from tracker_internal.projects p cross join lateral jsonb_array_elements(p.plan->'people') as a(j);
create view tracker_internal.tasks with (security_invoker=true) as
 select p.workspace_id,p.id project_id,j->>'id' task_id,ord position,j->>'title' title,j->>'periodId' period_id,
        j->>'goalId' goal_id,j->>'status' status,j->>'priority' priority,j detail
 from tracker_internal.projects p cross join lateral jsonb_array_elements(p.plan->'tasks') with ordinality as a(j,ord);
create view tracker_internal.task_dependencies with (security_invoker=true) as
 select workspace_id,project_id,task_id,predecessor
 from tracker_internal.tasks cross join lateral jsonb_array_elements_text(detail->'dependsOn') as d(predecessor);
create view tracker_internal.task_assignees with (security_invoker=true) as
 select workspace_id,project_id,task_id,person_id
 from tracker_internal.tasks cross join lateral jsonb_array_elements_text(detail->'assigneeIds') as a(person_id);
create view tracker_internal.task_io with (security_invoker=true) as
 select workspace_id,project_id,task_id,kind,ord position,j->>'title' title,j->>'details' details
 from tracker_internal.tasks cross join (values ('inputs'),('outputs')) as sides(kind)
 cross join lateral jsonb_array_elements(detail->kind) with ordinality as a(j,ord);
create view tracker_internal.milestones with (security_invoker=true) as
 select p.workspace_id,p.id project_id,j->>'id' milestone_id,j->>'name' name,j->>'periodId' period_id,j->>'criteria' criteria,j detail
 from tracker_internal.projects p cross join lateral jsonb_array_elements(p.plan->'milestones') as a(j);
create view tracker_internal.milestone_tasks with (security_invoker=true) as
 select workspace_id,project_id,milestone_id,task_id
 from tracker_internal.milestones cross join lateral jsonb_array_elements_text(detail->'taskIds') as a(task_id);
