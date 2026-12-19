create function tests.uid(i int) returns uuid language sql as $$
  select ('00000000-1111-4222-8333-'||lpad(i::text,12,'0'))::uuid
$$;
create function tests.as_actor(i int) returns void language sql as $$
  select set_config('testing.uid',tests.uid(i)::text,false)
$$;
create function tests.seed(w uuid, req uuid, plan jsonb default tests.studio()) returns jsonb language sql as $$
  select public.tracker_v1('create',jsonb_build_object('workspaceId',w,'requestId',req,'plan',plan))
$$;
create function tests.invite(pid uuid,i int,level text,person text default null) returns text language sql as $$
  select public.tracker_v1('invite',jsonb_build_object('id',pid,'email','Tester'||i||'@example.invalid','role',level,'person',person))->>'code'
$$;
create function tests.join_code(code text) returns text language sql as $$
  select public.tracker_v1('join',jsonb_build_object('code',code))->>'role'
$$;
create function tests.mark(pid uuid,rev bigint,task text,mode text) returns jsonb language sql as $$
  select public.tracker_v1('status',jsonb_build_object('id',pid,'taskId',task,'status',mode,'revision',rev,'requestId',gen_random_uuid()))
$$;
create function tests.replace(pid uuid,rev bigint,doc jsonb) returns jsonb language sql as $$
  select public.tracker_v1('save',jsonb_build_object('id',pid,'plan',doc,'requestId',gen_random_uuid(),'revision',rev))
$$;
create function tests.get(pid uuid) returns jsonb language sql as $$
  select public.tracker_v1('get',jsonb_build_object('id',pid))
$$;
create function tests.remove(pid uuid,i int) returns jsonb language sql as $$
  select public.tracker_v1('remove',jsonb_build_object('id',pid,'userId',tests.uid(i)))
$$;

set role anon;
select tests.rejected('anonymous has no RPC', $$select public.tracker_v1('overview')$$, 'permission denied');
reset role;
set role authenticated;
select tests.rejected('no session', $$select public.tracker_v1('overview')$$,'unauthorized');
select tests.as_actor(1);
select tests.rejected('no direct project reads','select * from tracker_internal.projects','permission denied');
select tests.rejected('no private RPC calls','select tracker_internal.overview(tests.uid(2))','permission denied');
select tests.rejected('no direct subscription edits',$$update tracker_internal.subscriptions set plan_code='team'$$,'permission denied');
select tests.rejected('no client grant self owner',$$select public.tracker_v1('admin', '{"role":"owner"}')$$,'invalid_request');
select public.tracker_v1('overview')->>'personal' wid \gset
select tests.expect('default plan is free',public.tracker_v1('overview')#>>'{workspaces,0,tier}'='free');
select gen_random_uuid() rid \gset
select tests.seed(:'wid',:'rid')->>'id' pid \gset
select tests.expect('repeated create is idempotent',tests.seed(:'wid',:'rid')->>'id'=:'pid');
select tests.rejected('idempotency key cannot be reused on another payload',format('select tests.seed(%L,%L,tests.solo())',:'wid',:'rid'),'idempotency_conflict');
select tests.expect('canonical plan round trip',tests.get(:'pid')->'plan'=tests.studio());
select tests.expect('exactly one project',jsonb_array_length(public.tracker_v1('overview')->'projects')=1);
select tests.expect('usage starts with one seat and one owned project',public.tracker_v1('overview')->'usage' @> '{"seats":1,"projects":1,"projectLimit":null,"seatLimit":null}'::jsonb);
select tests.expect('library offers an actionable task only',public.tracker_v1('overview')#>'{projects,0,next}' @> '{"id":"sketch","state":"ready"}'::jsonb);
select tests.expect('library does not return raw board',not (public.tracker_v1('overview')#>'{projects,0}' ? 'plan'));
select tests.expect('creator is owner',tests.get(:'pid')->>'role'='owner');
select tests.rejected('block dangling project data',format('select tests.replace(%L,1,tests.studio()#-''{goals,0}'')',:'pid'),'invalid_reference');
select tests.rejected('no self removal',format('select tests.remove(%L,1)',:'pid'),'forbidden');
select tests.rejected('no owner invite',format('select tests.invite(%L,2,''owner'')',:'pid'),'invalid_invitation');
select tests.rejected('contributor requires linked person',format('select tests.invite(%L,2,''contributor'')',:'pid'),'invalid_invitation');
select tests.rejected('no invented person IDs',format('select tests.invite(%L,2,''contributor'',''invented'')',:'pid'),'invalid_person');
select tests.invite(:'pid',2,'viewer') viewer,
       tests.invite(:'pid',3,'contributor','designer') contributor,
       tests.invite(:'pid',4,'editor') editor,
       tests.invite(:'pid',7,'viewer') revoked,
       tests.invite(:'pid',8,'viewer') unconfirmed \gset
select tests.expect('only issued codes are pending',jsonb_array_length(public.tracker_v1('members',jsonb_build_object('id',:'pid'))->'pending')=5);

reset role;
select tests.expect('project RLS enabled',(select bool_and(rowwhere.relrowsecurity) from pg_class rowwhere
  where rowwhere.relnamespace='tracker_internal'::regnamespace and rowwhere.relkind='r'));
select tests.expect('one write for retried create',(select count(*) from tracker_internal.audit_events where action='create')=1);
select tests.expect('no invitation token in membership or audit',not exists(select from tracker_internal.audit_events a where a::text like '%'||:'viewer'||'%'));
select tests.expect('relational task edges',(select count(*) from tracker_internal.task_dependencies where project_id=:'pid')=3);
select tests.expect('relational assignees',(select count(*) from tracker_internal.task_assignees where project_id=:'pid')=5);
select tests.expect('relational milestone links',(select count(*) from tracker_internal.milestone_tasks where project_id=:'pid')>0);
select id revoked_id from tracker_internal.project_invitations where token_hash=sha256(convert_to(:'revoked','UTF8')) \gset
insert into tracker_internal.workspace_memberships(workspace_id,user_id,role) values(:'wid',tests.uid(5),'admin');
update tracker_internal.subscriptions set plan_code='team' where workspace_id=:'wid';
set role authenticated;
select public.tracker_v1('revoke',jsonb_build_object('id',:'pid','invitation',:'revoked_id'));
select tests.as_actor(5);
select tests.expect('paid workspace admin still sees zero private projects',jsonb_array_length(public.tracker_v1('overview')->'projects')=0);
select tests.rejected('admin cannot read someone else’s private project',format('select tests.get(%L)',:'pid'),'forbidden');
select tests.seed(:'wid',gen_random_uuid(),tests.solo())->>'id' private_pid \gset
select tests.as_actor(1);
select tests.rejected('paid owner has no implicit project read',format('select tests.get(%L)',:'private_pid'),'forbidden');
select tests.as_actor(6);
select tests.rejected('wrong email',format('select tests.join_code(%L)',:'viewer'),'invalid_invitation');
select tests.rejected('outside workspace create',format('select tests.seed(%L,gen_random_uuid())',:'wid'),'forbidden');
select tests.as_actor(7);
select tests.rejected('revoked code',format('select tests.join_code(%L)',:'revoked'),'invalid_invitation');
select tests.as_actor(8);
select tests.rejected('unconfirmed email',format('select tests.join_code(%L)',:'unconfirmed'),'invalid_invitation');
select tests.as_actor(2);
select tests.expect('matching viewer invite',tests.join_code(:'viewer')='viewer');
select tests.expect('viewer does not inherit the inviter usage',public.tracker_v1('overview')->'usage' @> '{"projects":0,"seats":1}'::jsonb);
select tests.rejected('invite only once',format('select tests.join_code(%L)',:'viewer'),'invalid_invitation');
select tests.rejected('viewer cannot modify a task',format('select tests.mark(%L,1,''sketch'',''done'')',:'pid'),'forbidden');
select tests.rejected('viewer cannot invite',format('select tests.invite(%L,6,''editor'')',:'pid'),'forbidden');
select tests.rejected('project guest cannot create other projects in inviter workspace',format('select tests.seed(%L,gen_random_uuid())',:'wid'),'forbidden');
select tests.expect('viewer reads plan',tests.get(:'pid')->'plan'=tests.studio());
select tests.as_actor(3);
select tests.expect('matching contributor invite',tests.join_code(:'contributor')='contributor');
select tests.rejected('contributor cannot replace plan',format('select tests.replace(%L,1,tests.solo())',:'pid'),'forbidden');
select tests.rejected('unassigned task unwritable',format('select tests.mark(%L,1,''test-booking'',''done'')',:'pid'),'forbidden');
select tests.rejected('assigned but blocked',format('select tests.mark(%L,1,''build-booking'',''done'')',:'pid'),'blocked');
select tests.expect('contributor updates only own task',(tests.mark(:'pid',1,'sketch','done')#>>'{plan,tasks,1,status}')='done');
select tests.expect('contributor sees their remaining assigned work only',public.tracker_v1('overview')#>'{projects,0,next}' @> '{"id":"build-booking","state":"ready"}'::jsonb);
select tests.rejected('stale write',format('select tests.mark(%L,1,''sketch'',''todo'')',:'pid'),'stale');
select tests.rejected('cannot reopen dependency of active task',format('select tests.mark(%L,2,''map-flow'',''todo'')',:'pid'),'blocked');
select tests.as_actor(4);
select tests.expect('matching editor invite',tests.join_code(:'editor')='editor');
select tests.rejected('editor cannot remove memberships',format('select tests.remove(%L,2)',:'pid'),'forbidden');
select tests.rejected('editor cannot remove a linked identity',format('select tests.replace(%L,2,tests.solo())',:'pid'),'linked_person');
select tests.expect('editor may adjust structure',(tests.replace(:'pid',2,jsonb_set(tests.get(:'pid')->'plan','{project,name}','"Updated"'))->>'revision')::int=3);
select tests.as_actor(1);
select tests.remove(:'pid',2);
select tests.as_actor(2);
select tests.rejected('revocation is immediate',format('select tests.get(%L)',:'pid'),'forbidden');
reset role;
update tracker_internal.subscription_plans set seat_limit=1,project_limit=1 where code='team';
set role authenticated;
select tests.as_actor(1);
select tests.expect('usage reflects server limits for the owner workspace',public.tracker_v1('overview')->'usage' @> '{"projectLimit":1,"seatLimit":1,"projects":2}'::jsonb);
select tests.rejected('server-side project limit',format('select tests.seed(%L,gen_random_uuid())',:'wid'),'project_limit');
select tests.invite(:'pid',9,'viewer') limited \gset
select tests.as_actor(9);
select tests.rejected('server-side seat limit',format('select tests.join_code(%L)',:'limited'),'seat_limit');
reset role;
select tests.expect('failed join has no partial membership',not exists(select 1 from tracker_internal.workspace_memberships where workspace_id=:'wid' and user_id=tests.uid(9)));
select tests.expect('failed writes did not increment revision',(select revision from tracker_internal.projects where id=:'pid')=3);
update tracker_internal.subscription_plans set seat_limit=null,project_limit=null where code='team';
update tracker_internal.project_invitations set expires_at=now()-interval '1 minute' where accepted_at is null;
set role authenticated;
select tests.rejected('expired invite',format('select tests.join_code(%L)',:'limited'),'invalid_invitation');
reset role;

-- The archive is reversible. Keep the reference data intact for the race test.
begin;
create function tests.switch_archive(pid uuid,rev bigint,operation text) returns jsonb language sql as $$
  select public.tracker_v1(operation,jsonb_build_object('id',pid,'revision',rev,'requestId',gen_random_uuid()))
$$;
set role authenticated;
select tests.as_actor(4);
select tests.rejected('editor cannot archive',format('select tests.switch_archive(%L,3,''archive'')',:'pid'),'forbidden');
select tests.as_actor(1);
select tests.rejected('stale archive',format('select tests.switch_archive(%L,2,''archive'')',:'pid'),'stale');
select tests.get(:'pid')->'plan' snapshot \gset
select tests.invite(:'pid',9,'viewer') pending \gset
select tests.expect('owner can archive',tests.switch_archive(:'pid',3,'archive')->>'archived'='true');
select tests.expect('archived plan is retained',(tests.get(:'pid')->'plan')=:'snapshot'::jsonb);
select tests.expect('archive releases one active project',public.tracker_v1('overview')#>>'{usage,projects}'='1');
select tests.expect('no suggestion for archived boards',(select t->'next'='null'::jsonb from jsonb_array_elements(public.tracker_v1('overview')->'projects') t where t->>'id'=:'pid'));
select tests.rejected('no archived status edits',format('select tests.mark(%L,4,''build-booking'',''done'')',:'pid'),'archived');
select tests.rejected('no archived document edits',format('select tests.replace(%L,4,tests.solo())',:'pid'),'archived');
select tests.rejected('no new invites on archive',format('select tests.invite(%L,8,''viewer'')',:'pid'),'archived');
select tests.as_actor(9);
select tests.rejected('no joining an archived board',format('select tests.join_code(%L)',:'pending'),'archived');
select tests.as_actor(4);
select tests.expect('editor can still read archive',tests.get(:'pid')->>'archived'='true');
select tests.rejected('editor cannot restore',format('select tests.switch_archive(%L,4,''restore'')',:'pid'),'forbidden');
reset role;
update tracker_internal.subscription_plans set project_limit=1 where code='team';
set role authenticated;
select tests.as_actor(1);
select tests.rejected('restore checks project quota',format('select tests.switch_archive(%L,4,''restore'')',:'pid'),'project_limit');
reset role;
update tracker_internal.subscription_plans set project_limit=2 where code='team';
set role authenticated;
select tests.as_actor(1);
select tests.expect('owner restores board',tests.switch_archive(:'pid',4,'restore')->>'archived'='false');
select tests.expect('restoring preserves all fields',tests.get(:'pid')->'plan'=:'snapshot'::jsonb);
select tests.expect('restoring changes revision',tests.get(:'pid')->>'revision'='5');
rollback;
