-- 0.10 • Scheduled work and workflow nodes.

begin;

set local search_path = pg_catalog;

-- A step owns one or more ordinary progress controls. We share the same
-- validator for a plan edit, a single contributor action and a saved recipe.
create or replace function tracker_internal.assert_flow(flow jsonb, pieces jsonb) returns void
language plpgsql immutable set search_path='' as $$
declare
  chain jsonb; node jsonb; part jsonb; c text; k text; pid text;
  tails jsonb := '{}'; links jsonb := '{}'; controls jsonb := '{}'; used jsonb := '{}';
  complete jsonb := '{}'; started jsonb := '{}'; seen jsonb := '{}'; needed jsonb;
  pending int; moved boolean; done boolean; active boolean;
begin
  if pieces is null then raise exception 'workflow_part'; end if;
  for part in select value from jsonb_array_elements(pieces) loop
    controls:=controls||jsonb_build_object(part->>'id',part);
  end loop;
  for chain in select value from jsonb_array_elements(flow->'chains') loop
    c:=chain->>'id';
    if tails ? c then raise exception 'workflow_duplicate'; end if;
    tails:=tails||jsonb_build_object(c,null);
  end loop;
  for node in select value from jsonb_array_elements(flow->'nodes') loop
    c:=node->>'chainId'; k:=node->>'id';
    if not tails ? c then raise exception 'workflow_chain'; end if;
    if links ? k then raise exception 'workflow_duplicate'; end if;
    needed:=node->'dependsOn';
    if tails->>c is not null then needed:=needed||jsonb_build_array(tails->>c); end if;
    links:=links||jsonb_build_object(k,needed);
    tails:=tails||jsonb_build_object(c,k);
    done:=true; active:=false;
    for pid in select jsonb_array_elements_text(node->'partIds') loop
      if not controls ? pid or used ? pid then raise exception 'workflow_part'; end if;
      used:=used||jsonb_build_object(pid,true);
      part:=controls->pid;
      if part->'steps'<>part->'value' then done:=false; end if;
      if (part->>'value')::numeric>0 then active:=true; end if;
    end loop;
    if done then complete:=complete||jsonb_build_object(k,true); end if;
    if active then started:=started||jsonb_build_object(k,true); end if;
  end loop;
  if exists(select from jsonb_each_text(tails) where value is null) then raise exception 'workflow_chain'; end if;
  pending:=jsonb_array_length(flow->'nodes');
  while pending>0 loop
    moved:=false;
    for k,needed in select * from jsonb_each(links) loop
      if seen ? k then continue; end if;
      if not links ?& array(select jsonb_array_elements_text(needed)) then raise exception 'workflow_reference'; end if;
      if seen ?& array(select jsonb_array_elements_text(needed)) then
        if started ? k and not complete ?& array(select jsonb_array_elements_text(needed)) then raise exception 'workflow_blocked'; end if;
        moved:=true; pending:=pending-1; seen:=seen||jsonb_build_object(k,true);
      end if;
    end loop;
    if not moved then raise exception 'workflow_cycle'; end if;
  end loop;
end $$;
revoke all on function tracker_internal.assert_flow(jsonb,jsonb) from public, anon, authenticated;

-- The closed subset below covers exactly the keywords in the pinned v1 contract.
-- The build script refuses an unknown keyword. No remote schema resolution.
create or replace function tracker_internal.shape(v jsonb, rule jsonb) returns boolean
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

create or replace function tracker_internal.assert_plan(doc jsonb) returns void
language plpgsql set search_path='' as $$
declare
  spec constant jsonb := case when doc->>'schemaVersion'='1.2' then $flow${"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"urn:progress-tracker:project-plan:1.2","title":"Project plan 1.2","type":"object","properties":{"schemaVersion":{"const":"1.2"},"project":{"type":"object","properties":{"name":{"type":"string","minLength":1,"maxLength":160},"objective":{"type":"string","minLength":1,"maxLength":4000},"successCriteria":{"type":"array","items":{"type":"string","minLength":1,"maxLength":1000},"minItems":1,"maxItems":100},"language":{"type":"string","enum":["vi","en","ja","ko","zh-Hans","fr","es","pt"]},"timeZone":{"type":"string","minLength":1,"maxLength":100},"startDate":{"type":"string","pattern":"^[0-9]{4}-[0-9]{2}-[0-9]{2}$","format":"date"},"endDate":{"type":"string","pattern":"^[0-9]{4}-[0-9]{2}-[0-9]{2}$","format":"date"},"cadence":{"type":"string","enum":["week","sprint","month","phase","custom"]}},"required":["name","objective","successCriteria","language","timeZone","startDate","endDate","cadence"],"additionalProperties":false},"periods":{"type":"array","items":{"type":"object","properties":{"id":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"label":{"type":"string","minLength":1,"maxLength":160},"startDate":{"type":"string","pattern":"^[0-9]{4}-[0-9]{2}-[0-9]{2}$","format":"date"},"endDate":{"type":"string","pattern":"^[0-9]{4}-[0-9]{2}-[0-9]{2}$","format":"date"}},"required":["id","label","startDate","endDate"],"additionalProperties":false},"minItems":1,"maxItems":200},"people":{"type":"array","items":{"type":"object","properties":{"id":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"name":{"type":"string","minLength":1,"maxLength":160},"role":{"type":"string","minLength":1,"maxLength":160},"capacityMinutesPerWeek":{"anyOf":[{"type":"integer","minimum":0,"maximum":1000000},{"type":"null"}]}},"required":["id","name","role","capacityMinutesPerWeek"],"additionalProperties":false},"minItems":0,"maxItems":200},"goals":{"type":"array","items":{"type":"object","properties":{"id":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"name":{"type":"string","minLength":1,"maxLength":160},"successCriteria":{"type":"string","minLength":1,"maxLength":1000}},"required":["id","name","successCriteria"],"additionalProperties":false},"minItems":1,"maxItems":100},"milestones":{"type":"array","items":{"type":"object","properties":{"id":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"periodId":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"name":{"type":"string","minLength":1,"maxLength":160},"criteria":{"type":"string","minLength":1,"maxLength":2000},"dueDate":{"anyOf":[{"type":"string","pattern":"^[0-9]{4}-[0-9]{2}-[0-9]{2}$","format":"date"},{"type":"null"}]},"taskIds":{"type":"array","items":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"minItems":0,"maxItems":2000,"uniqueItems":true}},"required":["id","periodId","name","criteria","dueDate","taskIds"],"additionalProperties":false},"minItems":0,"maxItems":500},"tasks":{"type":"array","items":{"type":"object","properties":{"id":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"title":{"type":"string","minLength":1,"maxLength":200},"description":{"type":"string","minLength":1,"maxLength":4000},"periodId":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"goalId":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"priority":{"type":"string","enum":["P0","P1","P2"]},"status":{"type":"string","enum":["todo","in_progress","done"]},"assigneeIds":{"type":"array","items":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"minItems":0,"maxItems":200,"uniqueItems":true},"dependsOn":{"type":"array","items":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"minItems":0,"maxItems":50,"uniqueItems":true},"inputs":{"type":"array","items":{"type":"object","properties":{"title":{"type":"string","minLength":1,"maxLength":160},"details":{"type":"string","minLength":1,"maxLength":3000}},"required":["title","details"],"additionalProperties":false},"minItems":0,"maxItems":100},"outputs":{"type":"array","items":{"type":"object","properties":{"title":{"type":"string","minLength":1,"maxLength":160},"details":{"type":"string","minLength":1,"maxLength":3000}},"required":["title","details"],"additionalProperties":false},"minItems":0,"maxItems":100},"definitionOfDone":{"type":"string","minLength":1,"maxLength":3000},"dueDate":{"anyOf":[{"type":"string","pattern":"^[0-9]{4}-[0-9]{2}-[0-9]{2}$","format":"date"},{"type":"null"}]},"effortMinutes":{"anyOf":[{"type":"integer","minimum":0,"maximum":1000000},{"type":"null"}]},"repeat":{"type":"string","enum":["daily","weekly"]},"subtasks":{"type":"array","minItems":1,"maxItems":100,"items":{"type":"object","properties":{"id":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"title":{"type":"string","minLength":1,"maxLength":160},"kind":{"type":"string","enum":["check","slider"]},"steps":{"type":"integer","minimum":1,"maximum":10000},"value":{"type":"integer","minimum":0,"maximum":10000},"group":{"type":"string","minLength":1,"maxLength":80},"unit":{"type":"string","minLength":1,"maxLength":32}},"required":["id","title","kind","steps","value"],"additionalProperties":false}},"workflow":{"type":"object","properties":{"title":{"type":"string","minLength":1,"maxLength":160},"chains":{"type":"array","items":{"type":"object","properties":{"id":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"title":{"type":"string","minLength":1,"maxLength":160}},"required":["id","title"],"additionalProperties":false},"minItems":1,"maxItems":16},"nodes":{"type":"array","items":{"type":"object","properties":{"id":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"chainId":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"title":{"type":"string","minLength":1,"maxLength":160},"instructions":{"type":"string","minLength":1,"maxLength":4000},"input":{"type":"string","minLength":1,"maxLength":1400},"output":{"type":"string","minLength":1,"maxLength":1400},"criteria":{"type":"string","minLength":1,"maxLength":1400},"dependsOn":{"type":"array","items":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"minItems":0,"maxItems":64,"uniqueItems":true},"partIds":{"type":"array","items":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"minItems":1,"maxItems":100,"uniqueItems":true}},"required":["id","chainId","title","instructions","dependsOn","partIds"],"additionalProperties":false},"minItems":1,"maxItems":100}},"required":["title","chains","nodes"],"additionalProperties":false},"startDate":{"type":"string","pattern":"^[0-9]{4}-[0-9]{2}-[0-9]{2}$","format":"date"}},"required":["id","title","description","periodId","goalId","priority","status","assigneeIds","dependsOn","inputs","outputs","definitionOfDone","dueDate","effortMinutes"],"additionalProperties":false},"minItems":0,"maxItems":2000}},"required":["schemaVersion","project","periods","people","goals","milestones","tasks"],"additionalProperties":false}$flow$::jsonb when doc->>'schemaVersion'='1.1'
    then $tracking${"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"urn:progress-tracker:project-plan:1.1","title":"Project plan 1.1","type":"object","properties":{"schemaVersion":{"const":"1.1"},"project":{"type":"object","properties":{"name":{"type":"string","minLength":1,"maxLength":160},"objective":{"type":"string","minLength":1,"maxLength":4000},"successCriteria":{"type":"array","items":{"type":"string","minLength":1,"maxLength":1000},"minItems":1,"maxItems":100},"language":{"type":"string","enum":["vi","en","ja","ko","zh-Hans","fr","es","pt"]},"timeZone":{"type":"string","minLength":1,"maxLength":100},"startDate":{"type":"string","pattern":"^[0-9]{4}-[0-9]{2}-[0-9]{2}$","format":"date"},"endDate":{"type":"string","pattern":"^[0-9]{4}-[0-9]{2}-[0-9]{2}$","format":"date"},"cadence":{"type":"string","enum":["week","sprint","month","phase","custom"]}},"required":["name","objective","successCriteria","language","timeZone","startDate","endDate","cadence"],"additionalProperties":false},"periods":{"type":"array","items":{"type":"object","properties":{"id":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"label":{"type":"string","minLength":1,"maxLength":160},"startDate":{"type":"string","pattern":"^[0-9]{4}-[0-9]{2}-[0-9]{2}$","format":"date"},"endDate":{"type":"string","pattern":"^[0-9]{4}-[0-9]{2}-[0-9]{2}$","format":"date"}},"required":["id","label","startDate","endDate"],"additionalProperties":false},"minItems":1,"maxItems":200},"people":{"type":"array","items":{"type":"object","properties":{"id":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"name":{"type":"string","minLength":1,"maxLength":160},"role":{"type":"string","minLength":1,"maxLength":160},"capacityMinutesPerWeek":{"anyOf":[{"type":"integer","minimum":0,"maximum":1000000},{"type":"null"}]}},"required":["id","name","role","capacityMinutesPerWeek"],"additionalProperties":false},"minItems":0,"maxItems":200},"goals":{"type":"array","items":{"type":"object","properties":{"id":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"name":{"type":"string","minLength":1,"maxLength":160},"successCriteria":{"type":"string","minLength":1,"maxLength":1000}},"required":["id","name","successCriteria"],"additionalProperties":false},"minItems":1,"maxItems":100},"milestones":{"type":"array","items":{"type":"object","properties":{"id":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"periodId":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"name":{"type":"string","minLength":1,"maxLength":160},"criteria":{"type":"string","minLength":1,"maxLength":2000},"dueDate":{"anyOf":[{"type":"string","pattern":"^[0-9]{4}-[0-9]{2}-[0-9]{2}$","format":"date"},{"type":"null"}]},"taskIds":{"type":"array","items":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"minItems":0,"maxItems":2000,"uniqueItems":true}},"required":["id","periodId","name","criteria","dueDate","taskIds"],"additionalProperties":false},"minItems":0,"maxItems":500},"tasks":{"type":"array","items":{"type":"object","properties":{"id":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"title":{"type":"string","minLength":1,"maxLength":200},"description":{"type":"string","minLength":1,"maxLength":4000},"periodId":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"goalId":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"priority":{"type":"string","enum":["P0","P1","P2"]},"status":{"type":"string","enum":["todo","in_progress","done"]},"assigneeIds":{"type":"array","items":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"minItems":0,"maxItems":200,"uniqueItems":true},"dependsOn":{"type":"array","items":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"minItems":0,"maxItems":50,"uniqueItems":true},"inputs":{"type":"array","items":{"type":"object","properties":{"title":{"type":"string","minLength":1,"maxLength":160},"details":{"type":"string","minLength":1,"maxLength":3000}},"required":["title","details"],"additionalProperties":false},"minItems":0,"maxItems":100},"outputs":{"type":"array","items":{"type":"object","properties":{"title":{"type":"string","minLength":1,"maxLength":160},"details":{"type":"string","minLength":1,"maxLength":3000}},"required":["title","details"],"additionalProperties":false},"minItems":0,"maxItems":100},"definitionOfDone":{"type":"string","minLength":1,"maxLength":3000},"dueDate":{"anyOf":[{"type":"string","pattern":"^[0-9]{4}-[0-9]{2}-[0-9]{2}$","format":"date"},{"type":"null"}]},"effortMinutes":{"anyOf":[{"type":"integer","minimum":0,"maximum":1000000},{"type":"null"}]},"repeat":{"type":"string","enum":["daily","weekly"]},"subtasks":{"type":"array","minItems":1,"maxItems":100,"items":{"type":"object","properties":{"id":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"title":{"type":"string","minLength":1,"maxLength":160},"kind":{"type":"string","enum":["check","slider"]},"steps":{"type":"integer","minimum":1,"maximum":10000},"value":{"type":"integer","minimum":0,"maximum":10000},"group":{"type":"string","minLength":1,"maxLength":80},"unit":{"type":"string","minLength":1,"maxLength":32}},"required":["id","title","kind","steps","value"],"additionalProperties":false}}},"required":["id","title","description","periodId","goalId","priority","status","assigneeIds","dependsOn","inputs","outputs","definitionOfDone","dueDate","effortMinutes"],"additionalProperties":false},"minItems":0,"maxItems":2000}},"required":["schemaVersion","project","periods","people","goals","milestones","tasks"],"additionalProperties":false}$tracking$::jsonb else $schema${"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"urn:progress-tracker:project-plan:1.0","title":"Project plan 1.0","type":"object","properties":{"schemaVersion":{"const":"1.0"},"project":{"type":"object","properties":{"name":{"type":"string","minLength":1,"maxLength":160},"objective":{"type":"string","minLength":1,"maxLength":4000},"successCriteria":{"type":"array","items":{"type":"string","minLength":1,"maxLength":1000},"minItems":1,"maxItems":100},"language":{"type":"string","enum":["vi","en","ja","ko","zh-Hans","fr","es","pt"]},"timeZone":{"type":"string","minLength":1,"maxLength":100},"startDate":{"type":"string","pattern":"^[0-9]{4}-[0-9]{2}-[0-9]{2}$","format":"date"},"endDate":{"type":"string","pattern":"^[0-9]{4}-[0-9]{2}-[0-9]{2}$","format":"date"},"cadence":{"type":"string","enum":["week","sprint","month","phase","custom"]}},"required":["name","objective","successCriteria","language","timeZone","startDate","endDate","cadence"],"additionalProperties":false},"periods":{"type":"array","items":{"type":"object","properties":{"id":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"label":{"type":"string","minLength":1,"maxLength":160},"startDate":{"type":"string","pattern":"^[0-9]{4}-[0-9]{2}-[0-9]{2}$","format":"date"},"endDate":{"type":"string","pattern":"^[0-9]{4}-[0-9]{2}-[0-9]{2}$","format":"date"}},"required":["id","label","startDate","endDate"],"additionalProperties":false},"minItems":1,"maxItems":200},"people":{"type":"array","items":{"type":"object","properties":{"id":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"name":{"type":"string","minLength":1,"maxLength":160},"role":{"type":"string","minLength":1,"maxLength":160},"capacityMinutesPerWeek":{"anyOf":[{"type":"integer","minimum":0,"maximum":1000000},{"type":"null"}]}},"required":["id","name","role","capacityMinutesPerWeek"],"additionalProperties":false},"minItems":0,"maxItems":200},"goals":{"type":"array","items":{"type":"object","properties":{"id":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"name":{"type":"string","minLength":1,"maxLength":160},"successCriteria":{"type":"string","minLength":1,"maxLength":1000}},"required":["id","name","successCriteria"],"additionalProperties":false},"minItems":1,"maxItems":100},"milestones":{"type":"array","items":{"type":"object","properties":{"id":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"periodId":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"name":{"type":"string","minLength":1,"maxLength":160},"criteria":{"type":"string","minLength":1,"maxLength":2000},"dueDate":{"anyOf":[{"type":"string","pattern":"^[0-9]{4}-[0-9]{2}-[0-9]{2}$","format":"date"},{"type":"null"}]},"taskIds":{"type":"array","items":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"minItems":0,"maxItems":2000,"uniqueItems":true}},"required":["id","periodId","name","criteria","dueDate","taskIds"],"additionalProperties":false},"minItems":0,"maxItems":500},"tasks":{"type":"array","items":{"type":"object","properties":{"id":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"title":{"type":"string","minLength":1,"maxLength":200},"description":{"type":"string","minLength":1,"maxLength":4000},"periodId":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"goalId":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"priority":{"type":"string","enum":["P0","P1","P2"]},"status":{"type":"string","enum":["todo","in_progress","done"]},"assigneeIds":{"type":"array","items":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"minItems":0,"maxItems":200,"uniqueItems":true},"dependsOn":{"type":"array","items":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"minItems":0,"maxItems":50,"uniqueItems":true},"inputs":{"type":"array","items":{"type":"object","properties":{"title":{"type":"string","minLength":1,"maxLength":160},"details":{"type":"string","minLength":1,"maxLength":3000}},"required":["title","details"],"additionalProperties":false},"minItems":0,"maxItems":100},"outputs":{"type":"array","items":{"type":"object","properties":{"title":{"type":"string","minLength":1,"maxLength":160},"details":{"type":"string","minLength":1,"maxLength":3000}},"required":["title","details"],"additionalProperties":false},"minItems":0,"maxItems":100},"definitionOfDone":{"type":"string","minLength":1,"maxLength":3000},"dueDate":{"anyOf":[{"type":"string","pattern":"^[0-9]{4}-[0-9]{2}-[0-9]{2}$","format":"date"},{"type":"null"}]},"effortMinutes":{"anyOf":[{"type":"integer","minimum":0,"maximum":1000000},{"type":"null"}]}},"required":["id","title","description","periodId","goalId","priority","status","assigneeIds","dependsOn","inputs","outputs","definitionOfDone","dueDate","effortMinutes"],"additionalProperties":false},"minItems":0,"maxItems":2000}},"required":["schemaVersion","project","periods","people","goals","milestones","tasks"],"additionalProperties":false}$schema$::jsonb end;
  zones constant jsonb := $zones$["Africa/Abidjan","Africa/Accra","Africa/Addis_Ababa","Africa/Algiers","Africa/Asmara","Africa/Asmera","Africa/Bamako","Africa/Bangui","Africa/Banjul","Africa/Bissau","Africa/Blantyre","Africa/Brazzaville","Africa/Bujumbura","Africa/Cairo","Africa/Casablanca","Africa/Ceuta","Africa/Conakry","Africa/Dakar","Africa/Dar_es_Salaam","Africa/Djibouti","Africa/Douala","Africa/El_Aaiun","Africa/Freetown","Africa/Gaborone","Africa/Harare","Africa/Johannesburg","Africa/Juba","Africa/Kampala","Africa/Khartoum","Africa/Kigali","Africa/Kinshasa","Africa/Lagos","Africa/Libreville","Africa/Lome","Africa/Luanda","Africa/Lubumbashi","Africa/Lusaka","Africa/Malabo","Africa/Maputo","Africa/Maseru","Africa/Mbabane","Africa/Mogadishu","Africa/Monrovia","Africa/Nairobi","Africa/Ndjamena","Africa/Niamey","Africa/Nouakchott","Africa/Ouagadougou","Africa/Porto-Novo","Africa/Sao_Tome","Africa/Timbuktu","Africa/Tripoli","Africa/Tunis","Africa/Windhoek","America/Adak","America/Anchorage","America/Anguilla","America/Antigua","America/Araguaina","America/Argentina/Buenos_Aires","America/Argentina/Catamarca","America/Argentina/ComodRivadavia","America/Argentina/Cordoba","America/Argentina/Jujuy","America/Argentina/La_Rioja","America/Argentina/Mendoza","America/Argentina/Rio_Gallegos","America/Argentina/Salta","America/Argentina/San_Juan","America/Argentina/San_Luis","America/Argentina/Tucuman","America/Argentina/Ushuaia","America/Aruba","America/Asuncion","America/Atikokan","America/Atka","America/Bahia","America/Bahia_Banderas","America/Barbados","America/Belem","America/Belize","America/Blanc-Sablon","America/Boa_Vista","America/Bogota","America/Boise","America/Buenos_Aires","America/Cambridge_Bay","America/Campo_Grande","America/Cancun","America/Caracas","America/Catamarca","America/Cayenne","America/Cayman","America/Chicago","America/Chihuahua","America/Ciudad_Juarez","America/Coral_Harbour","America/Cordoba","America/Costa_Rica","America/Coyhaique","America/Creston","America/Cuiaba","America/Curacao","America/Danmarkshavn","America/Dawson","America/Dawson_Creek","America/Denver","America/Detroit","America/Dominica","America/Edmonton","America/Eirunepe","America/El_Salvador","America/Ensenada","America/Fort_Nelson","America/Fort_Wayne","America/Fortaleza","America/Glace_Bay","America/Godthab","America/Goose_Bay","America/Grand_Turk","America/Grenada","America/Guadeloupe","America/Guatemala","America/Guayaquil","America/Guyana","America/Halifax","America/Havana","America/Hermosillo","America/Indiana/Indianapolis","America/Indiana/Knox","America/Indiana/Marengo","America/Indiana/Petersburg","America/Indiana/Tell_City","America/Indiana/Vevay","America/Indiana/Vincennes","America/Indiana/Winamac","America/Indianapolis","America/Inuvik","America/Iqaluit","America/Jamaica","America/Jujuy","America/Juneau","America/Kentucky/Louisville","America/Kentucky/Monticello","America/Knox_IN","America/Kralendijk","America/La_Paz","America/Lima","America/Los_Angeles","America/Louisville","America/Lower_Princes","America/Maceio","America/Managua","America/Manaus","America/Marigot","America/Martinique","America/Matamoros","America/Mazatlan","America/Mendoza","America/Menominee","America/Merida","America/Metlakatla","America/Mexico_City","America/Miquelon","America/Moncton","America/Monterrey","America/Montevideo","America/Montreal","America/Montserrat","America/Nassau","America/New_York","America/Nipigon","America/Nome","America/Noronha","America/North_Dakota/Beulah","America/North_Dakota/Center","America/North_Dakota/New_Salem","America/Nuuk","America/Ojinaga","America/Panama","America/Pangnirtung","America/Paramaribo","America/Phoenix","America/Port-au-Prince","America/Port_of_Spain","America/Porto_Acre","America/Porto_Velho","America/Puerto_Rico","America/Punta_Arenas","America/Rainy_River","America/Rankin_Inlet","America/Recife","America/Regina","America/Resolute","America/Rio_Branco","America/Rosario","America/Santa_Isabel","America/Santarem","America/Santiago","America/Santo_Domingo","America/Sao_Paulo","America/Scoresbysund","America/Shiprock","America/Sitka","America/St_Barthelemy","America/St_Johns","America/St_Kitts","America/St_Lucia","America/St_Thomas","America/St_Vincent","America/Swift_Current","America/Tegucigalpa","America/Thule","America/Thunder_Bay","America/Tijuana","America/Toronto","America/Tortola","America/Vancouver","America/Virgin","America/Whitehorse","America/Winnipeg","America/Yakutat","America/Yellowknife","Antarctica/Casey","Antarctica/Davis","Antarctica/DumontDUrville","Antarctica/Macquarie","Antarctica/Mawson","Antarctica/McMurdo","Antarctica/Palmer","Antarctica/Rothera","Antarctica/South_Pole","Antarctica/Syowa","Antarctica/Troll","Antarctica/Vostok","Arctic/Longyearbyen","Asia/Aden","Asia/Almaty","Asia/Amman","Asia/Anadyr","Asia/Aqtau","Asia/Aqtobe","Asia/Ashgabat","Asia/Ashkhabad","Asia/Atyrau","Asia/Baghdad","Asia/Bahrain","Asia/Baku","Asia/Bangkok","Asia/Barnaul","Asia/Beirut","Asia/Bishkek","Asia/Brunei","Asia/Calcutta","Asia/Chita","Asia/Choibalsan","Asia/Chongqing","Asia/Chungking","Asia/Colombo","Asia/Dacca","Asia/Damascus","Asia/Dhaka","Asia/Dili","Asia/Dubai","Asia/Dushanbe","Asia/Famagusta","Asia/Gaza","Asia/Harbin","Asia/Hebron","Asia/Ho_Chi_Minh","Asia/Hong_Kong","Asia/Hovd","Asia/Irkutsk","Asia/Istanbul","Asia/Jakarta","Asia/Jayapura","Asia/Jerusalem","Asia/Kabul","Asia/Kamchatka","Asia/Karachi","Asia/Kashgar","Asia/Kathmandu","Asia/Katmandu","Asia/Khandyga","Asia/Kolkata","Asia/Krasnoyarsk","Asia/Kuala_Lumpur","Asia/Kuching","Asia/Kuwait","Asia/Macao","Asia/Macau","Asia/Magadan","Asia/Makassar","Asia/Manila","Asia/Muscat","Asia/Nicosia","Asia/Novokuznetsk","Asia/Novosibirsk","Asia/Omsk","Asia/Oral","Asia/Phnom_Penh","Asia/Pontianak","Asia/Pyongyang","Asia/Qatar","Asia/Qostanay","Asia/Qyzylorda","Asia/Rangoon","Asia/Riyadh","Asia/Saigon","Asia/Sakhalin","Asia/Samarkand","Asia/Seoul","Asia/Shanghai","Asia/Singapore","Asia/Srednekolymsk","Asia/Taipei","Asia/Tashkent","Asia/Tbilisi","Asia/Tehran","Asia/Tel_Aviv","Asia/Thimbu","Asia/Thimphu","Asia/Tokyo","Asia/Tomsk","Asia/Ujung_Pandang","Asia/Ulaanbaatar","Asia/Ulan_Bator","Asia/Urumqi","Asia/Ust-Nera","Asia/Vientiane","Asia/Vladivostok","Asia/Yakutsk","Asia/Yangon","Asia/Yekaterinburg","Asia/Yerevan","Atlantic/Azores","Atlantic/Bermuda","Atlantic/Canary","Atlantic/Cape_Verde","Atlantic/Faeroe","Atlantic/Faroe","Atlantic/Jan_Mayen","Atlantic/Madeira","Atlantic/Reykjavik","Atlantic/South_Georgia","Atlantic/St_Helena","Atlantic/Stanley","Australia/ACT","Australia/Adelaide","Australia/Brisbane","Australia/Broken_Hill","Australia/Canberra","Australia/Currie","Australia/Darwin","Australia/Eucla","Australia/Hobart","Australia/LHI","Australia/Lindeman","Australia/Lord_Howe","Australia/Melbourne","Australia/NSW","Australia/North","Australia/Perth","Australia/Queensland","Australia/South","Australia/Sydney","Australia/Tasmania","Australia/Victoria","Australia/West","Australia/Yancowinna","Brazil/Acre","Brazil/DeNoronha","Brazil/East","Brazil/West","CET","CST6CDT","Canada/Atlantic","Canada/Central","Canada/Eastern","Canada/Mountain","Canada/Newfoundland","Canada/Pacific","Canada/Saskatchewan","Canada/Yukon","Chile/Continental","Chile/EasterIsland","Cuba","EET","EST","EST5EDT","Egypt","Eire","Etc/GMT","Etc/GMT+0","Etc/GMT+1","Etc/GMT+10","Etc/GMT+11","Etc/GMT+12","Etc/GMT+2","Etc/GMT+3","Etc/GMT+4","Etc/GMT+5","Etc/GMT+6","Etc/GMT+7","Etc/GMT+8","Etc/GMT+9","Etc/GMT-0","Etc/GMT-1","Etc/GMT-10","Etc/GMT-11","Etc/GMT-12","Etc/GMT-13","Etc/GMT-14","Etc/GMT-2","Etc/GMT-3","Etc/GMT-4","Etc/GMT-5","Etc/GMT-6","Etc/GMT-7","Etc/GMT-8","Etc/GMT-9","Etc/GMT0","Etc/Greenwich","Etc/UCT","Etc/UTC","Etc/Universal","Etc/Zulu","Europe/Amsterdam","Europe/Andorra","Europe/Astrakhan","Europe/Athens","Europe/Belfast","Europe/Belgrade","Europe/Berlin","Europe/Bratislava","Europe/Brussels","Europe/Bucharest","Europe/Budapest","Europe/Busingen","Europe/Chisinau","Europe/Copenhagen","Europe/Dublin","Europe/Gibraltar","Europe/Guernsey","Europe/Helsinki","Europe/Isle_of_Man","Europe/Istanbul","Europe/Jersey","Europe/Kaliningrad","Europe/Kiev","Europe/Kirov","Europe/Kyiv","Europe/Lisbon","Europe/Ljubljana","Europe/London","Europe/Luxembourg","Europe/Madrid","Europe/Malta","Europe/Mariehamn","Europe/Minsk","Europe/Monaco","Europe/Moscow","Europe/Nicosia","Europe/Oslo","Europe/Paris","Europe/Podgorica","Europe/Prague","Europe/Riga","Europe/Rome","Europe/Samara","Europe/San_Marino","Europe/Sarajevo","Europe/Saratov","Europe/Simferopol","Europe/Skopje","Europe/Sofia","Europe/Stockholm","Europe/Tallinn","Europe/Tirane","Europe/Tiraspol","Europe/Ulyanovsk","Europe/Uzhgorod","Europe/Vaduz","Europe/Vatican","Europe/Vienna","Europe/Vilnius","Europe/Volgograd","Europe/Warsaw","Europe/Zagreb","Europe/Zaporozhye","Europe/Zurich","GB","GB-Eire","GMT","GMT+0","GMT-0","GMT0","Greenwich","HST","Hongkong","Iceland","Indian/Antananarivo","Indian/Chagos","Indian/Christmas","Indian/Cocos","Indian/Comoro","Indian/Kerguelen","Indian/Mahe","Indian/Maldives","Indian/Mauritius","Indian/Mayotte","Indian/Reunion","Iran","Israel","Jamaica","Japan","Kwajalein","Libya","MET","MST","MST7MDT","Mexico/BajaNorte","Mexico/BajaSur","Mexico/General","NZ","NZ-CHAT","Navajo","PRC","PST8PDT","Pacific/Apia","Pacific/Auckland","Pacific/Bougainville","Pacific/Chatham","Pacific/Chuuk","Pacific/Easter","Pacific/Efate","Pacific/Enderbury","Pacific/Fakaofo","Pacific/Fiji","Pacific/Funafuti","Pacific/Galapagos","Pacific/Gambier","Pacific/Guadalcanal","Pacific/Guam","Pacific/Honolulu","Pacific/Johnston","Pacific/Kanton","Pacific/Kiritimati","Pacific/Kosrae","Pacific/Kwajalein","Pacific/Majuro","Pacific/Marquesas","Pacific/Midway","Pacific/Nauru","Pacific/Niue","Pacific/Norfolk","Pacific/Noumea","Pacific/Pago_Pago","Pacific/Palau","Pacific/Pitcairn","Pacific/Pohnpei","Pacific/Ponape","Pacific/Port_Moresby","Pacific/Rarotonga","Pacific/Saipan","Pacific/Samoa","Pacific/Tahiti","Pacific/Tarawa","Pacific/Tongatapu","Pacific/Truk","Pacific/Wake","Pacific/Wallis","Pacific/Yap","Poland","Portugal","ROC","ROK","Singapore","Turkey","UCT","US/Alaska","US/Aleutian","US/Arizona","US/Central","US/East-Indiana","US/Eastern","US/Hawaii","US/Indiana-Starke","US/Michigan","US/Mountain","US/Pacific","US/Samoa","UTC","Universal","W-SU","WET","Zulu"]$zones$;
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
    if task ? 'repeat' and task->>'dueDate' is null then raise exception 'invalid_date'; end if;
    if task ? 'startDate' and ((task->>'startDate')::date not between first_day and last_day
      or (task->>'startDate')::date>(task->>'dueDate')::date) then raise exception 'invalid_date'; end if;
    if task ? 'workflow' then perform tracker_internal.assert_flow(task->'workflow',task->'subtasks'); end if;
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
    slot:=coalesce(slot,result#>>'{periods,-1,id}');
    if slot is null then raise exception 'invalid_date'; end if;
    if item ? 'startDate' then
      item:=jsonb_set(item,'{startDate}',to_jsonb(to_char((item->>'startDate')::date+(next_day-(item->>'dueDate')::date),'YYYY-MM-DD')));
    end if;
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
