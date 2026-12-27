-- Validate the small arithmetic grammar before storing a community document.
-- This function never interpolates an expression into SQL or runs user code.
create function tracker_internal.formula_keys(fields jsonb, used jsonb) returns jsonb
language plpgsql immutable set search_path='' as $$
declare
  by_key jsonb; field jsonb; links jsonb:='{}'; refs jsonb; seen jsonb:='{}';
  k text; ref text; rest text; tok text; next_fn text;
  token constant text:='^([[:space:]]+|\{\{[[:space:]]*[A-Za-z][A-Za-z0-9_.-]{0,47}[[:space:]]*\}\}|[A-Za-z][A-Za-z0-9_.]{0,47}|(?:0|[1-9][0-9]{0,9})(?:\.[0-9]{1,8})?|[()+*/,-])';
  operand boolean; depth int; arity int[]; n int; more boolean; count_fields int;
begin
  select coalesce(jsonb_object_agg(value->>'key',value),'{}'::jsonb),count(*) into by_key,count_fields from jsonb_array_elements(fields);
  for k,field in select * from jsonb_each(by_key) loop
    if jsonb_array_length(field->'targets')>0 then used:=used||jsonb_build_object(k,true); end if;
    refs:='{}';
    if field ? 'formula' then
      if field->>'type'<>'number' or field ? 'default' then raise exception 'invalid_template'; end if;
      rest:=field->>'formula'; n:=0; depth:=0; arity:='{}'; operand:=true; next_fn:=null;
      while length(rest)>0 loop
        tok:=substring(rest collate "C" from token);
        if tok is null then raise exception 'invalid_template'; end if;
        rest:=substr(rest,length(tok)+1);
        if tok ~ '^[[:space:]]+$' then continue; end if;
        n:=n+1;
        if n>101 or (next_fn is not null and tok<>'(') then raise exception 'invalid_template'; end if;
        if tok='(' then
          if not operand or depth>=23 then raise exception 'invalid_template'; end if;
          depth:=depth+1;
          arity[depth]:=case when next_fn in ('min','max') then 2 else 1 end;
          next_fn:=null;
        elsif tok=')' then
          if operand or depth=0 or arity[depth]<>1 then raise exception 'invalid_template'; end if;
          depth:=depth-1;
        elsif tok=',' then
          if operand or depth=0 or arity[depth]<>2 then raise exception 'invalid_template'; end if;
          arity[depth]:=1; operand:=true;
        elsif tok in ('+','-','*','/') then
          if operand and tok in ('*','/') then raise exception 'invalid_template'; end if;
          operand:=true;
        elsif not operand then raise exception 'invalid_template';
        elsif tok ~ '^[0-9]' then operand:=false;
        elsif tok in ('ceil','floor','round','abs','min','max') and rest ~ '^[[:space:]]*\(' then
          next_fn:=tok;
        else
          ref:=regexp_replace(tok,'[{}[:space:]]','','g');
          if by_key#>>array[ref,'type'] is distinct from 'number' then raise exception 'invalid_template'; end if;
          refs:=refs||jsonb_build_object(ref,true);
          operand:=false;
        end if;
      end loop;
      if operand or depth<>0 then raise exception 'invalid_template'; end if;
    end if;
    links:=links||jsonb_build_object(k,refs);
  end loop;
  for i in 1..count_fields loop
    more:=false;
    for k,refs in select * from jsonb_each(links) loop
      if used ? k then used:=used||refs; end if;
      if not seen ? k and seen @> refs then seen:=seen||jsonb_build_object(k,true); more:=true; end if;
    end loop;
    if not more and (select count(*) from jsonb_object_keys(seen))<>count_fields then raise exception 'invalid_template'; end if;
  end loop;
  if (select count(*) from jsonb_object_keys(seen))<>count_fields then raise exception 'invalid_template'; end if;
  return used;
end $$;
revoke all on function tracker_internal.formula_keys(jsonb,jsonb) from public,anon,authenticated;
