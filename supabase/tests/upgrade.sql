-- Executed in a disposable copy of the 0.2 database.
set role authenticated;
select set_config('testing.uid','00000000-1111-4222-8333-000000000001',false);
select public.tracker_v1('overview')->>'personal' wid \gset
select public.tracker_v1('create',jsonb_build_object('workspaceId',:'wid','requestId',gen_random_uuid(),'plan',tests.studio()))->>'id' pid \gset
select public.tracker_v1('invite',jsonb_build_object('id',:'pid','email','tester2@example.invalid','role','viewer'))->>'code' invite \gset
reset role;
\ir ../migrations/20261219000100_project_library.sql
\ir ../migrations/20261219000200_tracking_inbox.sql
\ir ../migrations/20261220000100_project_languages.sql
set role authenticated;
select tests.expect('upgraded owner keeps their version and full plan',
  public.tracker_v1('get',jsonb_build_object('id',:'pid')) @> jsonb_build_object('plan',tests.studio(),'revision',1,'archived',false,'role','owner'));
select tests.expect('upgraded projects receive actionable library rows',public.tracker_v1('overview')#>>'{projects,0,next,id}'='sketch');
select set_config('testing.uid','00000000-1111-4222-8333-000000000002',false);
select tests.expect('pending invite survives upgrade',public.tracker_v1('join',jsonb_build_object('code',:'invite'))->>'role'='viewer');
select tests.rejected('task summary helper stays private',$$select tracker_internal.pick_task(tests.studio(),null)$$,'permission denied');
reset role;
