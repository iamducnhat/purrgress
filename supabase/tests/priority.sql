begin;
reset role;
select jsonb_set(jsonb_set(jsonb_set(tests.workflow(),'{schemaVersion}','"1.3"'),
  '{tasks,1,priority}','73'),'{tasks,1,urgency}','"urgent"') ranked \gset
select tests.expect('priority coexists with a workflow',tests.is_valid(:'ranked'));
select tests.expect('legacy version remains closed to scores',not tests.is_valid(jsonb_set(:'ranked','{schemaVersion}','"1.2"')::text));
select tests.expect('score can be zero',tests.is_valid(jsonb_set(:'ranked','{tasks,1,priority}','0')::text));
select tests.expect('score can be 100',tests.is_valid(jsonb_set(:'ranked','{tasks,1,priority}','100')::text));
select tests.expect('negative scores rejected',not tests.is_valid(jsonb_set(:'ranked','{tasks,1,priority}','-1')::text));
select tests.expect('huge scores rejected',not tests.is_valid(jsonb_set(:'ranked','{tasks,1,priority}','101')::text));
select tests.expect('decimal scores rejected',not tests.is_valid(jsonb_set(:'ranked','{tasks,1,priority}','12.3')::text));
select tests.expect('text scores rejected',not tests.is_valid(jsonb_set(:'ranked','{tasks,1,priority}','"95"')::text));
select tests.expect('unknown urgency rejected',not tests.is_valid(jsonb_set(:'ranked','{tasks,1,urgency}','"now"')::text));
select tests.expect('later is explicit even with a date',tests.is_valid(jsonb_set(:'ranked','{tasks,1,urgency}','"later"')::text));
select tests.expect('shelf compares scores as numbers with legacy values',tracker_internal.pick_task(
  '{"periods":[{"id":"p","label":"p"}],"tasks":[
   {"id":"low","periodId":"p","status":"todo","priority":9},
   {"id":"mid","periodId":"p","status":"todo","priority":"P1"},
   {"id":"winner","periodId":"p","status":"todo","priority":100}]}'::jsonb, null)->>'id'='winner');
select jsonb_build_object('format','purrgress.template/1','kind','project','language','vi','category','creative',
 'name','Matrix','description','Work','fields',jsonb_build_array(),
 'plan',jsonb_set(:'ranked','{tasks,0,status}','"todo"')) ranked_template \gset
select tracker_internal.assert_template(:'ranked_template');
select tests.rejected('scored templates reject values beyond the slider',
  format('select tracker_internal.assert_template(%L::jsonb)',
         jsonb_set(:'ranked_template','{plan,tasks,1,priority}','101')),
  'invalid_template');
rollback;
