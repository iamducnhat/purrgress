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
