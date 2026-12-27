-- Disposable cluster only. No production project, credentials or client keys.
begin;
reset role;
update tracker_internal.subscription_plans set seat_limit=6, project_limit=null;
set local role authenticated;
select tests.as_actor(5);
select public.tracker_v1('overview')->>'personal' wid \gset
select tests.rejected('move receipts are private','select * from tracker_internal.browser_moves','permission denied');
select tests.rejected('raw transfer helper is private',$$select tracker_internal.transfer_project('move_check','{}')$$,'permission denied');
select tests.rejected('history validator is private',$$select tracker_internal.check_browser_history('{}','[]')$$,'permission denied');

select jsonb_build_object('workspaceId',:'wid','userId',tests.uid(5),'requestId',gen_random_uuid(),
  'plan',jsonb_set(jsonb_set(tests.studio(),'{schemaVersion}','"1.1"'),'{tasks,1,subtasks}',
    '[{"id":"frames","kind":"slider","title":"Screens","steps":4,"value":0,"unit":"frames","group":"Design"}]'),
  'history','[{"id":"sketch","kind":"progress","people":["designer"],"at":1234567890000,
    "range":{"partId":"frames","before":1,"after":0,"steps":4}},
    {"id":"sketch","kind":"moved","people":["designer"],"from":[],"at":1234567880000}]'::jsonb) upload \gset
select tests.rejected('no foreign person in history',format($q$select public.tracker_v1('move_from_browser',jsonb_set(%L,'{history,0,people}','["stranger"]'))$q$,:'upload'),'invalid_history');
select tests.rejected('no unexpected metadata',format($q$select public.tracker_v1('move_from_browser',jsonb_set(%L,'{history,0,name}','"private"'))$q$,:'upload'),'invalid_history');
select tests.rejected('slider values must fit',format($q$select public.tracker_v1('move_from_browser',jsonb_set(%L,'{history,0,range,after}','5'))$q$,:'upload'),'invalid_history');
select tests.rejected('events need a task',format($q$select public.tracker_v1('move_from_browser',jsonb_set(%L,'{history,0,id}','"unknown"'))$q$,:'upload'),'invalid_history');
select tests.rejected('no partial transfer',format($q$select public.tracker_v1('move_from_browser',%L::jsonb-'history')$q$,:'upload'),'invalid_history');
select tests.as_actor(6);
select tests.rejected('identity changed before upload',format('select public.tracker_v1(''move_from_browser'',%L)',:'upload'),'forbidden');
select tests.rejected('no upload into another workspace',format($q$select public.tracker_v1('move_from_browser',%L::jsonb||jsonb_build_object('userId',tests.uid(6)))$q$,:'upload'),'forbidden');
select tests.as_actor(5);
select tests.rejected('account settings cannot hitch a ride with a project',format($q$select public.tracker_v1('move_from_browser',%L::jsonb||'{"view":{"language":"vi"}}')$q$,:'upload'),'invalid_preferences');
select :'upload'::jsonb||'{"view":{"layout":{"due":"hide","compactSidebar":true},"theme":"black-cat","mode":"dark"}}'::jsonb upload \gset
select public.tracker_v1('move_from_browser',:'upload') uploaded \gset
select :'uploaded'::jsonb->>'id' pid \gset
select tests.expect('transfer creates an owned project with plan and history',
  tests.get(:'pid')->'plan'=:'upload'::jsonb->'plan' and tests.get(:'pid')->'history'=:'upload'::jsonb->'history' and tests.get(:'pid')->>'role'='owner');
select tests.expect('replay never creates a duplicate',public.tracker_v1('move_from_browser',:'upload')=:'uploaded'::jsonb);
select tests.rejected('key cannot carry new content',format($q$select public.tracker_v1('move_from_browser',jsonb_set(%L,'{history}','[]'))$q$,:'upload'),'idempotency_conflict');
select jsonb_build_object('id',:'pid','userId',tests.uid(5),'requestId',gen_random_uuid(),
  'revision',1,'plan',:'upload'::jsonb->'plan','history',:'upload'::jsonb->'history') back \gset
select tests.expect('moving into account imports and acknowledges the private overrides',
  :'uploaded'::jsonb->'view'=:'upload'::jsonb->'view' and
  public.tracker_v1('move_check',:'back')->'view'=:'upload'::jsonb->'view');
select tests.rejected('cannot discard a view that was not copied',format($q$select public.tracker_v1('move_to_browser',%L)$q$,:'back'),'stale');
select :'back'::jsonb||jsonb_build_object('view',:'upload'::jsonb->'view') back \gset
select tests.expect('eligible owner preview',public.tracker_v1('move_check',:'back')->'blocker'='null');
select tests.rejected('matching history required',format($q$select public.tracker_v1('move_to_browser',jsonb_set(%L,'{history}','[]'))$q$,:'back'),'stale');
select tests.rejected('matching plan required',format($q$select public.tracker_v1('move_to_browser',jsonb_set(%L,'{plan,project,name}','"different"'))$q$,:'back'),'stale');
select tests.rejected('matching revision required',format($q$select public.tracker_v1('move_to_browser',jsonb_set(%L,'{revision}','2'))$q$,:'back'),'stale');
select tests.as_actor(7);
select tests.rejected('other users cannot discover projects',format($q$select public.tracker_v1('move_check',%L::jsonb||jsonb_build_object('userId',tests.uid(7)))$q$,:'back'),'forbidden');
select tests.as_actor(5);
select tests.invite(:'pid',6,'editor') code \gset
select tests.expect('pending invite blocks move',public.tracker_v1('move_check',:'back')->>'blocker'='shared');
select tests.rejected('a new invitation invalidates consent',format('select public.tracker_v1(''move_to_browser'',%L)',:'back'),'move_blocked');
select tests.as_actor(6);
select tests.join_code(:'code');
select tests.rejected('editor cannot remove a project',format($q$select public.tracker_v1('move_to_browser',%L::jsonb||jsonb_build_object('userId',tests.uid(6)))$q$,:'back'),'move_blocked');
select tests.as_actor(5);
select tests.rejected('owner cannot remove a shared project',format('select public.tracker_v1(''move_to_browser'',%L)',:'back'),'move_blocked');
select tests.remove(:'pid',6);
select jsonb_build_object('id',:'pid','taskId','sketch') thread \gset
select public.tracker_v1('comment',:'thread'::jsonb||jsonb_build_object('message','hello','requestId',gen_random_uuid(),'mentions','[]'::jsonb))#>>'{items,0,id}' cid \gset
select tests.expect('a thread keeps the original available', public.tracker_v1('move_check',:'back')->>'blocker'='comments');
select tests.rejected('comments cannot be discarded by moving',format('select public.tracker_v1(''move_to_browser'',%L)',:'back'),'move_blocked');
select public.tracker_v1('delete_comment',:'thread'::jsonb||jsonb_build_object('commentId',:'cid'));
select tests.expect('changed sharing retains original plan and history',tests.get(:'pid')->'history'=:'upload'::jsonb->'history');
select public.tracker_v1('move_to_browser',:'back') result \gset
select tests.expect('move returns a scoped receipt',:'result'::jsonb @> jsonb_build_object('id',:'pid','moved',true,'revision',1,'requestId',:'back'::jsonb->>'requestId'));
select tests.expect('safe retry after lost response',public.tracker_v1('move_to_browser',:'back')=:'result'::jsonb);
select tests.rejected('receipt is bound to original project',format($q$select public.tracker_v1('move_to_browser',%L::jsonb||jsonb_build_object('id',gen_random_uuid()))$q$,:'back'),'idempotency_conflict');
select tests.rejected('old project cannot be fetched',format('select tests.get(%L)',:'pid'),'forbidden');
select tests.rejected('an earlier retry cannot resurrect a moved project',format('select public.tracker_v1(''move_from_browser'',%L)',:'upload'),'forbidden');
-- A retry is a read of the current board. Never reapply earlier history to
-- a board edited on another device, even if the first response was lost.
select (:'upload'::jsonb||jsonb_build_object('requestId',gen_random_uuid())) next_upload \gset
select public.tracker_v1('move_from_browser',:'next_upload')->>'id' newer \gset
select (:'back'::jsonb||jsonb_build_object('id',:'newer','requestId',gen_random_uuid())) reviewed \gset
select tests.expect('second preview accepts revision one',public.tracker_v1('move_check',:'reviewed')->'blocker'='null');
select public.tracker_v1('advance',jsonb_build_object('id',:'newer','taskId','sketch','revision',1,
 'requestId',gen_random_uuid(),'subtaskId','frames','value',2)) modified \gset
select tests.rejected('newer work prevents release',format('select public.tracker_v1(''move_to_browser'',%L)',:'reviewed'),'stale');
select public.tracker_v1('save_preferences',jsonb_build_object('projectId',:'newer','userId',tests.uid(5),
 'scope','project','revision',1,'accountRevision',0,'values','{"layout":{"due":"show"}}'::jsonb)) changed_view \gset
select tests.expect('upload retry preserves changes made after the first response',
  public.tracker_v1('move_from_browser',:'next_upload')=(:'modified'::jsonb||jsonb_build_object('view',:'changed_view'::jsonb#>'{project,values}')) and
  :'modified'::jsonb#>>'{history,0,range,after}'='2');
select public.tracker_v1('archive',jsonb_build_object('id',:'newer','revision',2,'requestId',gen_random_uuid())) archived \gset
select (:'reviewed'::jsonb||jsonb_build_object('revision',3,'plan',:'archived'::jsonb->'plan','history',:'archived'::jsonb->'history')) locked \gset
select tests.expect('archived preview explains restore first',public.tracker_v1('move_check',:'locked')->>'blocker'='archived');
select tests.rejected('archived content cannot leave the account',format('select public.tracker_v1(''move_to_browser'',%L)',:'locked'),'move_blocked');
reset role;
select tests.expect('no archive, plan, invitation, history or roles left',
  not exists(select 1 from tracker_internal.projects where id=:'pid') and
  not exists(select 1 from tracker_internal.project_memberships where project_id=:'pid') and
  not exists(select 1 from tracker_internal.task_history where project_id=:'pid') and
  not exists(select 1 from tracker_internal.project_invitations where project_id=:'pid'));
select tests.expect('move only removes the view of the transferred project',
  not exists(select 1 from tracker_internal.project_preferences where project_id=:'pid') and
  exists(select 1 from tracker_internal.project_preferences where project_id=:'newer'));
select tests.expect('audit metadata and idempotency retained',
  exists(select 1 from tracker_internal.audit_events where moved_id=:'pid' and project_id is null) and
  exists(select 1 from tracker_internal.mutation_requests where moved_id=:'pid' and project_id is null));
update tracker_internal.subscription_plans set project_limit=0;
set local role authenticated;
select tests.rejected('transfers respect plan limits',format($q$select public.tracker_v1('move_from_browser',%L::jsonb||jsonb_build_object('requestId',gen_random_uuid()))$q$,:'upload'),'project_limit');
rollback;
