begin;
reset role;
update tracker_internal.subscription_plans set seat_limit=10,project_limit=null;
select tests.expect('partial units are averaged within tasks before adding',tracker_internal.progress_units('[{"status":"in_progress","subtasks":[{"steps":6,"value":2,"weight":3},{"steps":1,"value":0,"weight":1}]},{"status":"done"},{"status":"in_progress"},{"status":"todo"}]')=1.25);
select tests.expect('empty plans have no progress',tracker_internal.progress_units('[]')=0);
select tests.expect('approved choices are complete and unused corrections are excluded', tracker_internal.progress_units(jsonb_build_array(
  jsonb_set(jsonb_set(jsonb_set(tests.decisions()#>'{tasks,1}','{subtasks,0,value}','4'),'{subtasks,1,value}','1'),'{status}','"in_progress"')))=75::numeric/80);
select tests.decisions() doc \gset
select tests.expect('decisions require 1.4',not tests.is_valid(jsonb_set(:'doc','{schemaVersion}','"1.3"')::text));
select tests.expect('choice requires unique answers',not tests.is_valid(jsonb_set(:'doc','{tasks,1,subtasks,1,options}','["Ok","Ok "]')::text));
select tests.expect('two different weights on a part are invalid',not tests.is_valid(jsonb_set(:'doc','{tasks,1,subtasks,0,weight}','1')::text));
select tests.expect('conditions need a decision',not tests.is_valid(jsonb_set(:'doc','{tasks,1,workflow,nodes,2,when,step}','"draw"')::text));
select jsonb_build_object('format','purrgress.template/1','kind','workflow','name','Review','description','Review flow','category','work','language','en','fields',
 '[{"key":"units","label":"Units","type":"number","formula":"ceil(chapters / days)","targets":["draw"]},{"key":"days","type":"number","label":"Days"},{"key":"chapters","label":"Chapters","type":"number"}]'::jsonb,
 'procedure',jsonb_build_object('workflow',tests.decisions()#>'{tasks,1,workflow}','subtasks',tests.decisions()#>'{tasks,1,subtasks}')) recipe \gset
select tracker_internal.assert_template(:'recipe');
select tests.rejected('invalid operator rejected',format('select tracker_internal.assert_template(%L)',jsonb_set(:'recipe','{fields,0,formula}','"chapters + days %"')),'invalid_template');
select tests.rejected('cycles rejected',format('select tracker_internal.assert_template(%L)',jsonb_set(:'recipe','{fields,1,formula}','"units"')),'invalid_template');
select tests.rejected('invalid references rejected',format('select tracker_internal.assert_template(%L)',jsonb_set(:'recipe','{fields,0,formula}','"chapters / seconds"')),'invalid_template');
select tracker_internal.assert_template(jsonb_set(:'recipe','{fields,0,formula}','"max(2,ceil({{chapters}} / days))"'));
create function tests.decision(pid uuid,r int,part text,v numeric) returns jsonb language sql as $$
  select public.tracker_v1('advance',jsonb_build_object('id',pid,'taskId','sketch','revision',r,'requestId',gen_random_uuid(),'subtaskId',part,'value',v))
$$;
set role authenticated;
select tests.as_actor(6);
select public.tracker_v1('overview')->>'personal' wid \gset
select tests.seed(:'wid',gen_random_uuid(),:'doc')->>'id' pid \gset
select tests.rejected('decision requires drawing',format('select tests.decision(%L,1,''review'',1)',:'pid'),'workflow_blocked');
select tests.decision(:'pid',1,'draw',4);
select tests.decision(:'pid',2,'review',2);
select tests.rejected('changes block sign-off',format('select tests.decision(%L,3,''sign'',1)',:'pid'),'workflow_blocked');
select tests.decision(:'pid',3,'review',1) as approved \gset
select tests.rejected('cannot advance a skipped step',format('select tests.decision(%L,4,''revise'',1)',:'pid'),'workflow_blocked');
select tests.expect('skipped item excluded on completion',tests.decision(:'pid',4,'sign',1)#>>'{plan,tasks,1,status}'='done');
select tests.rejected('cannot change past decision on finished task',format('select tests.decision(%L,5,''review'',2)',:'pid'),'workflow_blocked');
reset role;
select tests.expect('shelf excludes skipped work',tracker_internal.pick_task(:'approved'::jsonb->'plan',null)->'parts' @> '{"done":2,"total":3}');
rollback;
