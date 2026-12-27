-- Disposable accounts only. History follows project access, never an invitation.
begin;
reset role;
update tracker_internal.subscription_plans set seat_limit=6, project_limit=null;
set local role authenticated;
select tests.as_actor(5);
select public.tracker_v1('overview')->>'personal' workspace \gset
select tests.seed(:'workspace',gen_random_uuid())->>'id' board \gset
select tests.expect('imported plans have no invented history',tests.get(:'board')->'history'='[]');
select tests.rejected('history table is private','select * from tracker_internal.task_history','permission denied');
select tests.rejected('clients cannot call the activity trigger','select tracker_internal.capture_task_changes()','permission denied');
select tests.invite(:'board',9,'viewer') viewer_link \gset
select tests.invite(:'board',6,'contributor','designer') edit_link \gset
select tests.as_actor(6);
select tests.rejected('invite alone grants no history',format('select tests.get(%L)',:'board'),'forbidden');
select tests.join_code(:'edit_link');
select tests.expect('a contributor starts a task',tests.mark(:'board',1,'sketch','in_progress')#>'{history,0}' @> '{"id":"sketch","kind":"started","people":["designer"]}');
select tests.rejected('rejected writes fail before changes are visible',format('select tests.mark(%L,1,''sketch'',''done'')',:'board'),'stale');
select tests.as_actor(9);
select tests.join_code(:'viewer_link');
select tests.expect('the viewer can read exactly the committed changes',jsonb_array_length(tests.get(:'board')->'history')=1);
select tests.rejected('a viewer cannot write a history entry',format('select tests.mark(%L,2,''sketch'',''done'')',:'board'),'forbidden');
select tests.as_actor(5);
select tests.get(:'board')->'plan' current_plan \gset
select tests.replace(:'board',2,jsonb_set(jsonb_set(:'current_plan'::jsonb,'{tasks,1,assigneeIds}','["developer"]'),'{tasks,1,status}','"done"'))->'history' events \gset
select tests.expect('a move and a completion retain both events and both sides of the move',
  jsonb_array_length(:'events')=3 and (:'events'::jsonb->0) @> '{"from":["designer"],"people":["developer"],"kind":"moved"}'
    and (:'events'::jsonb->1) @> '{"people":["developer"],"kind":"done"}');
select tests.expect('no author, note or title columns enter activity',not exists(
  select 1 from jsonb_array_elements(:'events') e where e-array['at','kind','people','from','id']<>'{}' or jsonb_typeof(e->'at')<>'number'));
select tests.expect('no private metadata enters the list or project',
  not (tests.get(:'board')->'plan' ? 'history') and
  not exists(select 1 from jsonb_array_elements(public.tracker_v1('overview')->'projects') p where p ? 'history'));
select tests.expect('unchanged saves do not write phantom activity',
  tests.replace(:'board',3,tests.get(:'board')->'plan')->'history'=:'events'::jsonb);
select tests.as_actor(9);
select tests.expect('all members see the same sequence',tests.get(:'board')->'history'=:'events'::jsonb);
select tests.as_actor(5);
select tests.remove(:'board',9);
select tests.as_actor(9);
select tests.rejected('removed viewers lose all project access',format('select tests.get(%L)',:'board'),'forbidden');
select tests.as_actor(5);
select tests.seed(:'workspace',gen_random_uuid(),tests.solo())->>'id' other \gset
select tests.expect('another project is empty',tests.get(:'other')->'history'='[]');
select tests.expect('a solo task can have no assigned people', (tests.mark(:'other',1,'read-chapter','done')#>'{history,0,people}')='[]'::jsonb);
select tests.expect('reopening creates a new branch', tests.mark(:'other',2,'read-chapter','todo')#>>'{history,0,kind}'='reopened');
select tests.expect('changed description creates a single event',tests.replace(:'other',3,jsonb_set(tests.solo(),'{tasks,1,description}','"Temporary note"'))#>>'{history,0,kind}'='edited');
select tests.expect('removing a task prunes every event for that task',
  jsonb_array_length(tests.replace(:'other',4,tests.solo() #- '{tasks,1}')->'history')=2);
select tests.expect('adding one new task is logged once',
  tests.replace(:'other',5,tests.solo())#>>'{history,0,kind}'='added');
select set_config('testing.history_id',:'other',true);
do $test$
declare i int;
begin
  for i in 6..132 loop
    perform tests.mark(current_setting('testing.history_id')::uuid,i,'read-chapter',case when i%2=0 then 'done' else 'todo' end);
  end loop;
end $test$;
select tests.expect('per-board history stays capped at 120 with the newest first',
  jsonb_array_length(tests.get(:'other')->'history')=120 and tests.get(:'other')#>>'{history,0,kind}'='done'
    and tests.get(:'other')#>>'{history,119,kind}'='reopened');
rollback;
