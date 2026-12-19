-- Local-only trial. Deliberately outside supabase/migrations and supabase/sql.
-- Requires a private Unix socket cluster created by loopback.py.
begin;
do $$ begin
  if current_setting('listen_addresses') <> '' or current_setting('tracker.preview',true) is distinct from 'local'
    then raise exception 'local_sandbox_only';
  end if;
end $$;
alter table auth.users add constraint preview_email_only check (email is not null and lower(email) like '%@example.com');
update tracker_internal.subscription_plans p
set project_limit=s.projects, seat_limit=s.seats
from (values ('free',3,2),('pro',15,4),('team',40,12)) as s(code,projects,seats)
where p.code=s.code and p.revision=1;

-- Only the signed-in user's own sandbox subscription, no project/role changes.
create function public.tracker_sandbox_tier(tier text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); personal uuid;
begin
  if actor is null or current_setting('listen_addresses')<>'' then raise exception 'unauthorized'; end if;
  select id into personal from tracker_internal.workspaces where created_by=actor for update;
  if personal is null then raise exception 'missing_workspace'; end if;
  if tier is null or tier not in ('free','pro','team') then raise exception 'invalid_tier'; end if;
  update tracker_internal.subscriptions set plan_code=tier,plan_revision=1
    where workspace_id=personal and provider_ref is null;
  if not found then raise exception 'no_trial'; end if;
  return jsonb_build_object('tier',tier);
end $$;
revoke all on function public.tracker_sandbox_tier(text) from public,anon;
grant execute on function public.tracker_sandbox_tier(text) to authenticated;
commit;
