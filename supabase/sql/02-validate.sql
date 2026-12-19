-- The closed subset below covers exactly the keywords in the pinned v1 contract.
-- The build script refuses an unknown keyword. No remote schema resolution.
create function tracker_internal.shape(v jsonb, rule jsonb) returns boolean
language plpgsql immutable set search_path='' as $$
declare kind text := jsonb_typeof(v); s text; k text; x jsonb; n int;
begin
  if v is null or rule is null then return false; end if;
  if rule ? 'const' then return v=rule->'const'; end if;
  if rule ? 'anyOf' then
    for x in select value from jsonb_array_elements(rule->'anyOf') loop
      if tracker_internal.shape(v,x) then return true; end if;
    end loop;
    return false;
  end if;
  if kind='number' then
    return rule->>'type'='integer' and v::numeric=trunc(v::numeric) and
           v::numeric between (rule->>'minimum')::numeric and (rule->>'maximum')::numeric;
  end if;
  if kind is distinct from rule->>'type' then return false; end if;
  if rule ? 'enum' and not ((rule->'enum') @> jsonb_build_array(v)) then return false; end if;
  if kind='string' then
    s:=v#>>'{}';
    if btrim(s,E'\t\n\u000b\f\r \u001c\u001d\u001e\u001f\u0085\u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000')='' then return false; end if;
    if char_length(s)<(rule->>'minLength')::int or char_length(s)>(rule->>'maxLength')::int then return false; end if;
    if rule ? 'pattern' and s collate "C" !~ (rule->>'pattern') then return false; end if;
    if rule->>'format'='date' then
      begin
        if to_char(s::date,'YYYY-MM-DD')<>s then return false; end if;
      exception when data_exception then return false;
      end;
    end if;
  elsif kind='object' then
    if not (v ?& array(select jsonb_array_elements_text(rule->'required'))) then return false; end if;
    for k,x in select * from jsonb_each(v) loop
      if tracker_internal.shape(x,rule->'properties'->k) is not true then return false; end if;
    end loop;
  elsif kind='array' then
    n:=jsonb_array_length(v);
    if n<(rule->>'minItems')::int or n>(rule->>'maxItems')::int then return false; end if;
    if rule->>'uniqueItems'='true' and (select count(distinct value) from jsonb_array_elements(v))<>n then return false; end if;
    for x in select value from jsonb_array_elements(v) loop
      if tracker_internal.shape(x,rule->'items') is not true then return false; end if;
    end loop;
  end if;
  return true;
end $$;

create function tracker_internal.assert_plan(doc jsonb) returns void
language plpgsql set search_path='' as $$
declare
  spec constant jsonb := case when doc->>'schemaVersion'='1.1'
    then $tracking$__TRACKING_SCHEMA__$tracking$::jsonb else $schema$__PLAN_SCHEMA__$schema$::jsonb end;
  zones constant jsonb := $zones$__TIME_ZONES__$zones$;
  part text; item jsonb; task jsonb; prev jsonb; pred text; pnum int; slot int; prev_end date;
  first_day date; last_day date; ids jsonb; periods jsonb; people jsonb; goals jsonb; successors jsonb;
  work jsonb; task_count int; degree int[]; queue int[]:='{}'; cursor_at int:=1; idx int; child int; num int:=0;
begin
  if jsonb_typeof(doc) is distinct from 'object' or octet_length(doc::text)>2621440
    or tracker_internal.shape(doc,spec) is not true then raise exception 'invalid_shape'; end if;
  first_day:=(doc#>>'{project,startDate}')::date;
  last_day:=(doc#>>'{project,endDate}')::date;
  if first_day>last_day or not (zones ? (doc#>>'{project,timeZone}')) then raise exception 'invalid_calendar'; end if;
  foreach part in array array['periods','goals','people','tasks','milestones'] loop
    select coalesce(jsonb_object_agg(value->>'id',ord),'{}') into ids
      from jsonb_array_elements(doc->part) with ordinality as a(value,ord);
    if (select count(*) from jsonb_object_keys(ids))<>jsonb_array_length(doc->part) then raise exception 'duplicate_id'; end if;
    case part when 'periods' then periods:=ids; when 'people' then people:=ids; when 'goals' then goals:=ids; when 'tasks' then work:=ids; else null; end case;
  end loop;
  for item in select value from jsonb_array_elements(doc->'periods') loop
    if (item->>'startDate')::date not between first_day and last_day or (item->>'endDate')::date not between (item->>'startDate')::date and last_day
      or (item->>'startDate')::date<=prev_end then raise exception 'invalid_period'; end if;
    prev_end:=(item->>'endDate')::date;
  end loop;
  task_count:=jsonb_array_length(doc->'tasks');
  degree:=array_fill(0,array[task_count]);
  for task in select value from jsonb_array_elements(doc->'tasks') loop
    if task ? 'subtasks' then
      if (select count(distinct piece->>'id') from jsonb_array_elements(task->'subtasks') piece)
           <>jsonb_array_length(task->'subtasks') then raise exception 'duplicate_id'; end if;
      if exists(select from jsonb_array_elements(task->'subtasks') piece where
          ((piece->>'kind'='check') is distinct from ((piece->'steps')::numeric=1)) or
          (piece->>'kind'='check' and piece ? 'unit') or
          (piece->'value')::numeric>(piece->'steps')::numeric)
          or task->>'status' is distinct from tracker_internal.rollup(task->'subtasks')
        then raise exception 'invalid_progress'; end if;
    end if;
    idx:=(work->>(task->>'id'))::int;
    pnum:=(periods->>(task->>'periodId'))::int;
    if pnum is null or not (goals ? (task->>'goalId')) or
       not (people ?& array(select jsonb_array_elements_text(task->'assigneeIds'))) then raise exception 'invalid_reference'; end if;
    if (task->>'dueDate')::date not between first_day and last_day then raise exception 'invalid_date'; end if;
    degree[idx]:=jsonb_array_length(task->'dependsOn');
    num:=num+degree[idx];
    if num>10000 then raise exception 'edge_limit'; end if;
    if degree[idx]=0 then queue:=array_append(queue,idx); end if;
    for pred in select jsonb_array_elements_text(task->'dependsOn') loop
      prev:=doc->'tasks'->((work->>pred)::int-1);
      if prev is null or (periods->>(prev->>'periodId'))::int>pnum then raise exception 'invalid_dependency'; end if;
      if task->>'status'<>'todo' and prev->>'status'<>'done' then raise exception 'blocked'; end if;
    end loop;
  end loop;
  -- Kahn's algorithm. No path enumeration or recursion through user task depth.
  select coalesce(jsonb_object_agg(parent,children),'{}') into successors from (
    select edge.parent,jsonb_agg(ord) children
    from jsonb_array_elements(doc->'tasks') with ordinality as a(j,ord)
    cross join lateral jsonb_array_elements_text(j->'dependsOn') as edge(parent)
    group by edge.parent
  ) as graph;
  while cursor_at<=cardinality(queue) loop
    pred:=doc->'tasks'->(queue[cursor_at]-1)->>'id';
    for child in select value::int from jsonb_array_elements_text(successors->pred) loop
      degree[child]:=degree[child]-1;
      if degree[child]=0 then queue:=array_append(queue,child); end if;
    end loop;
    cursor_at:=cursor_at+1;
  end loop;
  if cardinality(queue)<>task_count then raise exception 'cycle'; end if;
  for item in select value from jsonb_array_elements(doc->'milestones') loop
    slot:=(periods->>(item->>'periodId'))::int;
    if slot is null or (item->>'dueDate')::date not between first_day and last_day then raise exception 'invalid_milestone'; end if;
    for pred in select jsonb_array_elements_text(item->'taskIds') loop
      task:=doc->'tasks'->((work->>pred)::int-1);
      if task is null or (periods->>(task->>'periodId'))::int>slot then raise exception 'invalid_milestone'; end if;
    end loop;
  end loop;
end $$;
