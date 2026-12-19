create function tracker_internal.handle(op text, body jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid();
begin
  if actor is null or not exists(select 1 from auth.users where id=actor) then raise exception 'unauthorized'; end if;
  if jsonb_typeof(body) is distinct from 'object' or octet_length(body::text)>2650000 then raise exception 'invalid_request'; end if;
  if op='overview' then return tracker_internal.overview(actor);
  elsif op='profile' then
    if (body-'displayName')<>'{}' or jsonb_typeof(body->'displayName') is distinct from 'string' or
       length(btrim(body->>'displayName'))>60 or body->>'displayName' ~ '[[:cntrl:]]' or
       body->>'displayName' ~ U&'[\202A-\202E\2066-\2069]' then raise exception 'invalid_profile'; end if;
    perform tracker_internal.ensure_account(actor);
    update tracker_internal.profiles set display_name=coalesce(nullif(btrim(body->>'displayName'),''),'Member') where id=actor;
    return jsonb_build_object('updated',true);
  elsif op in ('ai_info','ai_claim','ai_finish') then return tracker_internal.planner(op,body);
  elsif op='get' then return tracker_internal.get_project((body->>'id')::uuid);
  elsif op in ('inbox','read_activity') then return tracker_internal.inbox(op,body);
  elsif op in ('create','save','status','advance','archive','restore') then return tracker_internal.write_project(op,body);
  elsif op in ('members','invite','join','remove','revoke','accept','decline','pair','unpair') then return tracker_internal.sharing(op,body);
  else raise exception 'invalid_request';
  end if;
end $$;

-- The private schema is never added to Supabase's exposed schemas. The invoker
-- wrapper is the only endpoint. Clients have no table, view or sequence grants.
create function public.tracker_v1(op text, body jsonb default '{}'::jsonb) returns jsonb
language sql security invoker set search_path='' as $$
 select tracker_internal.handle(op,body)
$$;
do $$
declare entry record;
begin
  for entry in select tablename from pg_tables where schemaname='tracker_internal' loop
    execute format('alter table tracker_internal.%I enable row level security',entry.tablename);
  end loop;
end $$;
revoke all on all tables in schema tracker_internal from public, anon, authenticated;
revoke all on all sequences in schema tracker_internal from public, anon, authenticated;
revoke all on all functions in schema tracker_internal from public, anon, authenticated;
revoke all on function public.tracker_v1(text,jsonb) from public,anon,authenticated;
grant usage on schema tracker_internal to authenticated;
grant execute on function tracker_internal.handle(text,jsonb) to authenticated;
grant execute on function public.tracker_v1(text,jsonb) to authenticated;
commit;
