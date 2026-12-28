-- A bounded counter per account, not a search log. The only project ID the
-- Worker may supply is used for checking a Team seat and is not recorded.
create table tracker_internal.finder_usage (
  user_id uuid primary key references auth.users(id) on delete cascade,
  day date not null,
  today int not null check (today between 1 and 240),
  minute timestamptz not null,
  burst int not null check (burst between 1 and 20)
);
alter table tracker_internal.finder_usage enable row level security;
revoke all on tracker_internal.finder_usage from public, anon, authenticated;
create index finder_total_by_day on tracker_internal.finder_usage(day);

create function public.tracker_finder_v1(proof text, project uuid default null)
returns text language plpgsql security definer set search_path='' as $$
declare
  who uuid := auth.uid();
  today_utc date := (now() at time zone 'UTC')::date;
  slot timestamptz := date_trunc('minute', now());
begin
  if who is null or proof is null or length(proof) not between 32 and 128 or
     not exists(select from tracker_internal.report_access a where a.proof_hash=sha256(convert_to(proof,'UTF8'))) or
     not exists(select from auth.users u join tracker_internal.account_preferences a on a.user_id=u.id
       where u.id=who and u.email_confirmed_at is not null and a.settings->'drexActions'='true'::jsonb)
    then return 'denied'; end if;

  if project is null then
    if not exists(select from tracker_internal.workspaces w where w.created_by=who
      and (tracker_internal.limits(w.id)).code in ('pro','team')) then return 'denied'; end if;
  elsif not exists(
    select from tracker_internal.project_memberships m
    join tracker_internal.projects p on p.id=m.project_id
    where p.id=project and p.archived_at is null and m.user_id=who
      and (tracker_internal.limits(p.workspace_id)).code='team'
  ) then return 'denied'; end if;

  -- Reserve before inference. Concurrent requests, failed calls and timeouts
  -- all share the same cost ceiling. This never charges a user per search.
  perform pg_advisory_xact_lock(274,24);
  if (select coalesce(sum(u.today),0) from tracker_internal.finder_usage u where u.day=today_utc)>=2000
    then return 'limited'; end if;
  insert into tracker_internal.finder_usage as u(user_id,day,today,minute,burst)
    values(who,today_utc,1,slot,1)
    on conflict(user_id) do update set
      day=today_utc, today=case when u.day=today_utc then u.today+1 else 1 end,
      minute=slot, burst=case when u.minute=slot then u.burst+1 else 1 end
    where (u.day<today_utc or (u.day=today_utc and u.today<240))
      and (u.minute<slot or (u.minute=slot and u.burst<20));
  if not found then return 'limited'; end if;
  return 'allowed';
end $$;
revoke all on function public.tracker_finder_v1(text,uuid) from public, anon, authenticated;
grant execute on function public.tracker_finder_v1(text,uuid) to authenticated;
