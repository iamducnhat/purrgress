begin;
reset role;
update tracker_internal.subscription_plans set seat_limit=10,project_limit=null;
select tests.workflow() doc \gset
select tests.expect('workflows accept parallel chains and a join',tests.is_valid(:'doc'));
select tests.expect('old plans remain closed',not tests.is_valid(jsonb_set(:'doc','{schemaVersion}','"1.1"')::text));
select tests.expect('reject start after due',not tests.is_valid(jsonb_set(:'doc','{tasks,1,startDate}','"2027-01-18"')::text));
select tests.expect('reject shared step controls',not tests.is_valid(jsonb_set(:'doc','{tasks,1,workflow,nodes,2,partIds}','["screens"]')::text));
select tests.expect('reject cross chain cycles',not tests.is_valid(jsonb_set(:'doc','{tasks,1,workflow,nodes,1,dependsOn}','["approve"]')::text));
select tests.expect('reject dangling prerequisites',not tests.is_valid(jsonb_set(:'doc','{tasks,1,workflow,nodes,2,dependsOn}','["missing"]')::text));
select tests.expect('reject implicit cycles',not tests.is_valid(jsonb_set(:'doc','{tasks,1,workflow,nodes,0,dependsOn}','["approve"]')::text));
set role authenticated;
select tests.as_actor(6);
select public.tracker_v1('overview')->>'personal' wid \gset
select tests.seed(:'wid',gen_random_uuid(),jsonb_set(:'doc','{tasks,1,repeat}','"weekly"'))->>'id' pid \gset
reset role;
create function tests.do_step_w(pid uuid,r int,part text,v numeric) returns jsonb language sql as $$
  select public.tracker_v1('advance',jsonb_build_object('id',pid,'taskId','sketch','revision',r,'requestId',gen_random_uuid(),'subtaskId',part,'value',v))
$$;
set role authenticated;
select tests.rejected('cannot bypass a chain',format('select tests.do_step_w(%L,1,''sign'',1)',:'pid'),'workflow_blocked');
select tests.do_step_w(:'pid',1,'screens',4);
select tests.do_step_w(:'pid',2,'narrow',1);
select tests.rejected('cannot skip a parallel prerequisite',format('select tests.do_step_w(%L,3,''sign'',1)',:'pid'),'workflow_blocked');
select tests.do_step_w(:'pid',3,'cases',3);
select tests.expect('weekly repetition shifts range and clears progress',tests.do_step_w(:'pid',4,'sign',1)#>'{plan,tasks,4}' @> '{"startDate":"2027-01-18","dueDate":"2027-01-24","status":"todo","subtasks":[{"id":"sign","value":0}]}');
select tests.rejected('cannot reopen prerequisites midstream',format('select tests.do_step_w(%L,5,''cases'',1)',:'pid'),'workflow_blocked');
rollback;
