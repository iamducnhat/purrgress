-- Keep original values on the task. Return the projection for status/counts
-- only, after validating chain order, decisions and cross-branch joins.
create or replace function tracker_internal.effective_parts(pieces jsonb, flow jsonb) returns jsonb
language plpgsql immutable set search_path='' as $$
declare
  chain jsonb; node jsonb; part jsonb; c text; k text; pid text;
  tails jsonb := '{}'; links jsonb := '{}'; controls jsonb := '{}'; used jsonb := '{}';
  complete jsonb := '{}'; started jsonb := '{}'; seen jsonb := '{}'; needed jsonb;
  skipped jsonb:='{}'; excluded jsonb:='{}'; gates jsonb:='{}'; required jsonb:='{}';
  decision jsonb; trigger_id text; answered int; satisfied boolean;
  pending int; moved boolean; done boolean; active boolean;
begin
  if pieces is null then raise exception 'workflow_part'; end if;
  if exists(select from jsonb_array_elements(pieces) p
      where ((p->>'kind'='choice') is distinct from (p ? 'options')) or
        (p->>'kind'='choice' and (p->'steps'<>'2'::jsonb or p ? 'unit' or btrim(p#>>'{options,0}')=btrim(p#>>'{options,1}'))) or
        (p ? 'weight' and p ? 'minutes')) then raise exception 'workflow_choice'; end if;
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
    if node ? 'when' then
      needed:=needed||jsonb_build_array(node#>>'{when,step}');
      gates:=gates||jsonb_build_object(k,node->'when');
    end if;
    required:=required||jsonb_build_object(k,node->'partIds');
    if tails->>c is not null then needed:=needed||jsonb_build_array(tails->>c); end if;
    links:=links||jsonb_build_object(k,needed);
    tails:=tails||jsonb_build_object(c,k);
    done:=true; active:=false;
    for pid in select jsonb_array_elements_text(node->'partIds') loop
      if not controls ? pid or used ? pid then raise exception 'workflow_part'; end if;
      used:=used||jsonb_build_object(pid,true);
      part:=controls->pid;
      if (case when part->>'kind'='choice' then (part->>'value')::numeric=0 else part->'steps'<>part->'value' end) then done:=false; end if;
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
        satisfied:=complete ?& array(select jsonb_array_elements_text(needed));
        if gates ? k then
          trigger_id:=gates#>>array[k,'step'];
          decision:=controls->(required#>>array[trigger_id,'0']);
          if jsonb_array_length(required->trigger_id)<>1 or decision->>'kind' is distinct from 'choice'
            then raise exception 'workflow_choice'; end if;
          answered:=(decision->>'value')::int;
          if skipped ? trigger_id or (answered>0 and answered<>(gates#>>array[k,'answer'])::int) then
            if started ? k then raise exception 'workflow_blocked'; end if;
            skipped:=skipped||jsonb_build_object(k,true);
            for pid in select jsonb_array_elements_text(required->k) loop
              excluded:=excluded||jsonb_build_object(pid,true);
            end loop;
            -- A join still waits for earlier steps even if its nearest parent was skipped.
            if satisfied then complete:=complete||jsonb_build_object(k,true); end if;
          end if;
        end if;
        if started ? k and not satisfied then raise exception 'workflow_blocked'; end if;
        moved:=true; pending:=pending-1; seen:=seen||jsonb_build_object(k,true);
      end if;
    end loop;
    if not moved then raise exception 'workflow_cycle'; end if;
  end loop;
  if excluded='{}' and not exists(select from jsonb_array_elements(pieces) p where p->>'kind'='choice')
    then return pieces; end if;
  return (select coalesce(jsonb_agg(
    case when p->>'kind'='choice' and (p->>'value')::numeric>0
      then jsonb_set(p,'{value}',p->'steps') else p end order by n),'[]'::jsonb)
    from jsonb_array_elements(pieces) with ordinality a(p,n)
    where not excluded ? (p->>'id'));
end $$;

revoke all on function tracker_internal.effective_parts(jsonb,jsonb) from public,anon,authenticated;

create or replace function tracker_internal.assert_flow(flow jsonb, pieces jsonb) returns void
language plpgsql immutable set search_path='' as $$
begin
  perform tracker_internal.effective_parts(pieces, flow);
end $$;


-- A started item contributes its measured fraction. Do not assume that a
-- plain in-progress flag means half finished or count shared assignments twice.
create or replace function tracker_internal.progress_units(items jsonb) returns numeric
language sql immutable set search_path='' as $$
  select coalesce(sum(case
    when task->>'status'='done' then 1::numeric
    when task->>'status'='in_progress' and task ? 'subtasks' then (
      select coalesce(sum(w * (p->>'value')::numeric / nullif((p->>'steps')::numeric,0)) / nullif(sum(w),0),0)
      from jsonb_array_elements(case when task ? 'workflow'
        then tracker_internal.effective_parts(task->'subtasks',task->'workflow')
        else task->'subtasks' end) p
      cross join lateral (select coalesce((p->>'weight')::numeric,(p->>'minutes')::numeric,1) w) weights
    ) else 0 end),0)
  from jsonb_array_elements(items) task
$$;
revoke all on function tracker_internal.progress_units(jsonb) from public,anon,authenticated;
