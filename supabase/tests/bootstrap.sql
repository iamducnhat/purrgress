-- Private disposable PostgreSQL cluster only. These roles and GUC are not Supabase authentication.
create schema auth;
create role authenticated nologin nosuperuser nobypassrls;
create role anon nologin nosuperuser nobypassrls;
create table auth.users(id uuid primary key, email text unique, email_confirmed_at timestamptz);
create function auth.uid() returns uuid language sql stable set search_path='' as $$
  select nullif(current_setting('testing.uid', true),'')::uuid
$$;
create schema tests;
grant usage on schema auth,tests to authenticated,anon;
grant execute on function auth.uid() to authenticated,anon;
insert into auth.users
select ('00000000-1111-4222-8333-'||lpad(i::text,12,'0'))::uuid,'tester'||i||'@example.invalid',
   case when i<>8 then now() end from generate_series(1,9) as s(i);
create function tests.expect(what text, observed boolean) returns void language plpgsql as $$
begin
  if observed is not true then raise exception 'FAIL: %',what; end if;
  raise notice 'PASS: %',what;
end $$;
create function tests.rejected(what text, sql_statement text, wanted text) returns void language plpgsql as $$
begin
  begin
    execute sql_statement;
  exception when others then
    if sqlerrm like '%'||wanted||'%' then
      raise notice 'PASS: %',what;
      return;
    end if;
    raise exception 'FAIL: % (unexpected error %)',what,sqlerrm;
  end;
  raise exception 'FAIL: % was accepted',what;
end $$;
