begin;
reset role;
update tracker_internal.subscription_plans set seat_limit=10,project_limit=null;
set role authenticated;
select tests.as_actor(6);
select public.tracker_v1('overview')->>'personal' wid \gset
select jsonb_set(jsonb_set(replace(tests.studio()::text,'2027-', '2007-')::jsonb,'{schemaVersion}','"1.1"'),'{tasks,1,repeat}','"weekly"') doc \gset
select tests.seed(:'wid',gen_random_uuid(),:'doc')->>'id' pid \gset
select tests.expect('agenda on overdue board returns three unfinished tasks', (select count(*)=3 and bool_and((t->>'late')::boolean) from jsonb_array_elements(public.tracker_v1('today')->'tasks') t where t->>'projectId'=:'pid'));
select tests.expect('agenda identifies waiting tasks', (select count(*)=2 from jsonb_array_elements(public.tracker_v1('today')->'tasks') t where t->>'projectId'=:'pid' and (t->>'blocked')::boolean));
reset role;
select tests.expect('repeat with no deadline fails', not tests.is_valid(jsonb_set(:'doc','{tasks,1,dueDate}','null')::text));
select tests.expect('repeat with unknown interval fails', not tests.is_valid(jsonb_set(:'doc','{tasks,1,repeat}','"hourly"')::text));
set role authenticated;
select tests.expect('weekly completion increments once', jsonb_array_length(tests.mark(:'pid',1,'sketch','done')#>'{plan,tasks}')=5);
select tests.expect('new occurrence is reset in the next period',tests.get(:'pid')#>>'{plan,tasks,4,dueDate}'='2007-01-24' and tests.get(:'pid')#>>'{plan,tasks,4,status}'='todo' and tests.get(:'pid')#>>'{plan,tasks,4,periodId}'=tests.get(:'pid')#>>'{plan,tasks,2,periodId}');
select tests.expect('old occurrence no longer repeats',not ((tests.get(:'pid')#>'{plan,tasks,1}')?'repeat'));
select tests.mark(:'pid',2,'sketch','todo');
select tests.expect('reopening and completing does not create two copies',jsonb_array_length(tests.mark(:'pid',3,'sketch','done')#>'{plan,tasks}')=5);
select tests.seed(:'wid',gen_random_uuid(),jsonb_set(jsonb_set(:'doc'::jsonb,'{project,endDate}','"2007-02-24"'),'{tasks,1,dueDate}','"2007-02-13"'))->>'id' tail_pid \gset
select tests.expect('recurring work in unallocated days keeps the date and the last column',
  tests.mark(:'tail_pid',1,'sketch','done')#>'{plan,tasks,4}' @> '{"periodId":"p3","dueDate":"2007-02-20","repeat":"weekly","status":"todo"}');
select tests.invite(:'pid',7,'viewer') reader \gset
select tests.invite(:'pid',9,'editor') editor \gset
select jsonb_build_object('id',:'pid','taskId','sketch') base \gset
select tests.rejected('direct comment table access denied','select * from tracker_internal.task_comments','permission denied');
select tests.rejected('cannot mention a stranger', format($q$select public.tracker_v1('comment',%L::jsonb||jsonb_build_object('message','hello','requestId',gen_random_uuid(),'mentions',jsonb_build_array(tests.uid(7))))$q$,:'base'),'invalid_mention');
select tests.as_actor(7);
select tests.expect('outsider agenda excludes project',not (public.tracker_v1('today')->'tasks' @> jsonb_build_array(jsonb_build_object('projectId',:'pid'))));
select tests.rejected('pending invite cannot read thread',format('select public.tracker_v1(''discussion'',%L)',:'base'),'forbidden');
select tests.join_code(:'reader');
select tests.as_actor(9);
select tests.join_code(:'editor');
select (:'base'::jsonb||jsonb_build_object('message','Look at the sketch','requestId',gen_random_uuid(),'mentions',jsonb_build_array(tests.uid(7),tests.uid(7)))) payload \gset
select public.tracker_v1('comment',:'payload')#>>'{items,0,id}' cid \gset
select tests.expect('comment retry is idempotent',jsonb_array_length(public.tracker_v1('comment',:'payload')->'items')=1);
select tests.expect('private comments do not modify JSON',not (tests.get(:'pid')::text like '%Look at the sketch%'));
select tests.as_actor(7);
select tests.expect('reader can read but cannot reply',(public.tracker_v1('discussion',:'base')->>'canWrite')::boolean=false and public.tracker_v1('discussion',:'base')#>>'{items,0,message}'='Look at the sketch');
select tests.rejected('reader cannot post comments',format('select public.tracker_v1(''comment'',%L)',:'payload'),'forbidden');
select tests.expect('mention creates only one task notification',(select count(*)=1 from jsonb_array_elements(public.tracker_v1('inbox')->'events') e where e->>'kind'='mention' and e->>'taskId'='sketch'));
select tests.as_actor(9);
select tests.expect('author can remove comment',jsonb_array_length(public.tracker_v1('delete_comment',:'base'::jsonb||jsonb_build_object('commentId',:'cid'))->'items')=0);
select tests.as_actor(7);
select tests.expect('deleted comment leaves no mention',not (public.tracker_v1('inbox')->'events' @> '[{"kind":"mention"}]'));
select tests.as_actor(6);
select tests.remove(:'pid',7);
select tests.as_actor(7);
select tests.rejected('removed reader loses comments immediately',format('select public.tracker_v1(''discussion'',%L)',:'base'),'forbidden');
rollback;
