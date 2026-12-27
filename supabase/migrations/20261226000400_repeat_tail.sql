-- 0.9 • Preserve scheduled work that falls after the last named period.

begin;
set local search_path = pg_catalog;

-- The narrow status/advance RPC deliberately ignores client task bodies.
-- Generate the next occurrence in the same transaction, using saved settings.
create or replace function tracker_internal.repeat_on_completion() returns trigger
language plpgsql set search_path = pg_catalog as $$
declare item jsonb; slot text; next_day date; result jsonb; idx int; previous jsonb;
begin
  if not jsonb_path_exists(new.plan, '$.tasks[*] ? (@.status == "done" && exists(@.repeat))') then return new; end if;
  result:=new.plan;
  for item,idx in select v,(n-1)::int from jsonb_array_elements(new.plan->'tasks') with ordinality t(v,n) where v ? 'repeat' and v->>'status'='done'
  loop
    select v into previous from jsonb_array_elements(old.plan->'tasks') v where v->>'id'=item->>'id';
    if previous->>'status'='done' then continue; end if;
    result:=jsonb_set(result,array['tasks',idx::text],item-'repeat');
    next_day:=(item->>'dueDate')::date+case item->>'repeat' when 'weekly' then 7 else 1 end;
    if next_day>(result#>>'{project,endDate}')::date then continue; end if;
    select p->>'id' into slot from jsonb_array_elements(result->'periods') with ordinality t(p,n)
      where (p->>'endDate')::date >= next_day and n >= (
        select k from jsonb_array_elements(result->'periods') with ordinality q(x,k) where x->>'id'=item->>'periodId'
      ) order by n limit 1;
    -- Due dates may fall after the last period but inside the project.
    slot:=coalesce(slot,result#>>'{periods,-1,id}');
    if slot is null then raise exception 'invalid_date'; end if;
    if item ? 'subtasks' then
      item:=jsonb_set(item,'{subtasks}',(select jsonb_agg(s||'{"value":0}'::jsonb order by n) from jsonb_array_elements(item->'subtasks') with ordinality parts(s,n)));
    end if;
    item:=item||jsonb_build_object('id','repeat-'||gen_random_uuid()::text,'dueDate',to_char(next_day,'YYYY-MM-DD'),'periodId',slot,'status','todo');
    result:=jsonb_set(result,'{tasks}',(result->'tasks')||jsonb_build_array(item));
  end loop;
  perform tracker_internal.assert_plan(result);
  new.plan:=result;
  return new;
end $$;
revoke all on function tracker_internal.repeat_on_completion() from public, anon, authenticated;

commit;
