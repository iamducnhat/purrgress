begin;
reset role;
update tracker_internal.subscription_plans set seat_limit=6,project_limit=null;
create function tests.op(cmd text, pid uuid, extra jsonb default '{}') returns jsonb language sql as $$
  select public.tracker_v1(cmd, jsonb_build_object('id',pid)||extra)
$$;
create function tests.respond(cmd text, invitation uuid) returns jsonb language sql as $$
  select public.tracker_v1(cmd,jsonb_build_object('invitation',invitation))
$$;
create function tests.tracked() returns jsonb language sql as $$
  select jsonb_set(jsonb_set(tests.studio(),'{schemaVersion}','"1.1"'),'{tasks,1,subtasks}',
    '[{"id":"frames","kind":"slider","title":"Screens","steps":4,"value":0,"unit":"frames","group":"Design"},
      {"id":"review","kind":"check","title":"Review","steps":1,"value":0,"group":"Sign off"}]')
$$;
create function tests.step(pid uuid,r int,part text,v numeric,req uuid default gen_random_uuid()) returns jsonb language sql as $$
  select tests.op('advance',pid,jsonb_build_object('taskId','sketch','revision',r,'requestId',req,
    'subtaskId',part,'value',v,'status','done','plan',tests.solo(),'role','owner','steps',999))
$$;
select tests.expect('v1.1 accepts grouped steps and checks',tests.is_valid(tests.tracked()::text));
select tests.expect('v1.0 stays closed',not tests.is_valid(jsonb_set(tests.tracked(),'{schemaVersion}','"1.0"')::text));
select tests.expect('child id scope',not tests.is_valid(jsonb_set(tests.tracked(),'{tasks,1,subtasks,1,id}','"frames"')::text));
select tests.expect('check is binary',not tests.is_valid(jsonb_set(tests.tracked(),'{tasks,1,subtasks,1,steps}','3')::text));
select tests.expect('reject fractional value',not tests.is_valid(jsonb_set(tests.tracked(),'{tasks,1,subtasks,0,value}','0.6')::text));
select tests.expect('reject invalid rollup',not tests.is_valid(jsonb_set(tests.tracked(),'{tasks,1,status}','"done"')::text));
select tests.expect('reject unknown keys',not tests.is_valid(jsonb_set(tests.tracked(),'{tasks,1,subtasks,0,userId}','"private"')::text));
set role authenticated;
select tests.as_actor(6);
select public.tracker_v1('overview')->>'personal' wid \gset
-- Verify an archived invitation cannot be accepted, and a renamed role
-- must be requested again after restoration. A changed name is not consent.
select tests.seed(:'wid',gen_random_uuid(),tests.tracked())->>'id' other_pid \gset
select tests.invite(:'other_pid',7,'contributor','designer') new_code \gset
select tests.as_actor(7);
select public.tracker_v1('inbox')#>>'{invitations,0,id}' other_inv \gset
select tests.as_actor(6);
select tests.op('archive',:'other_pid',jsonb_build_object('revision',1,'requestId',gen_random_uuid()));
select tests.as_actor(7);
select tests.expect('pending invitations hidden while archived',not (public.tracker_v1('inbox')->'invitations' @> jsonb_build_array(jsonb_build_object('id',:'other_inv'))));
select tests.rejected('archived role not assignable',format('select tests.respond(''accept'',%L)',:'other_inv'),'archived');
select tests.as_actor(6);
select tests.op('restore',:'other_pid',jsonb_build_object('revision',2,'requestId',gen_random_uuid()));
select tests.as_actor(7);
select tests.expect('restored board keeps still-valid role invitation',public.tracker_v1('inbox')->'invitations' @> jsonb_build_array(jsonb_build_object('id',:'other_inv')));
select tests.as_actor(6);
select tests.replace(:'other_pid',3,jsonb_set(tests.tracked(),'{people,0,role}','"New role"'));
select tests.as_actor(7);
select tests.expect('role label change withdraws previous invitation',not (public.tracker_v1('inbox')->'invitations' @> jsonb_build_array(jsonb_build_object('id',:'other_inv'))));
select tests.rejected('old consent cannot attach a renamed identity',format('select tests.respond(''accept'',%L)',:'other_inv'),'invalid_invitation');
select tests.as_actor(6);
select tests.seed(:'wid',gen_random_uuid(),tests.tracked())->>'id' pid \gset
select tests.rejected('activity relation private','select * from tracker_internal.activity','permission denied');
select tests.rejected('inbox function private',$$select tracker_internal.inbox('inbox','{}')$$,'permission denied');
select tests.rejected('child view private','select * from tracker_internal.subtasks','permission denied');
select tests.invite(:'pid',7,'contributor','designer') code \gset
select public.tracker_v1('members',jsonb_build_object('id',:'pid'))#>>'{pending,0,id}' inv \gset
select tests.as_actor(9);
select tests.expect('invitations belong to recipients',not (public.tracker_v1('inbox')->'invitations' @> jsonb_build_array(jsonb_build_object('id',:'inv'))));
select tests.rejected('different account cannot accept by id',format('select tests.respond(''accept'',%L)',:'inv'),'invalid_invitation');
select tests.rejected('different account cannot decline by id',format('select tests.respond(''decline'',%L)',:'inv'),'invalid_invitation');
select tests.as_actor(7);
select tests.expect('bell shows the role, without the plan or token',
  public.tracker_v1('inbox')->'invitations' @> jsonb_build_array(jsonb_build_object('id',:'inv','role','contributor','pair',false))
  and not (public.tracker_v1('inbox')::text like '%'||:'code'||'%') and not (public.tracker_v1('inbox')::text like '%assigneeIds%'));
select tests.expect('accept pair from bell', tests.respond('accept',:'inv') @> '{"role":"contributor","person":"designer"}');
select tests.rejected('acceptance consumes code',format('select tests.join_code(%L)',:'code'),'invalid_invitation');
select tests.rejected('cannot replay bell acceptance',format('select tests.respond(''accept'',%L)',:'inv'),'invalid_invitation');
select tests.rejected('cannot bypass child tracking',format('select tests.mark(%L,1,''sketch'',''done'')',:'pid'),'invalid_progress');
select tests.rejected('cannot invent child id',format('select tests.step(%L,1,''rogue'',1)',:'pid'),'invalid_progress');
select tests.rejected('cannot exceed steps',format('select tests.step(%L,1,''frames'',5)',:'pid'),'invalid_progress');
select tests.rejected('cannot use negative steps',format('select tests.step(%L,1,''frames'',-1)',:'pid'),'invalid_progress');
select tests.rejected('cannot use fractional steps',format('select tests.step(%L,1,''frames'',1.5)',:'pid'),'invalid_progress');
select tests.rejected('cannot change another assignment',format('select tests.op(''advance'',%L,''{"revision":1,"taskId":"test-booking","subtaskId":"frames","requestId":"00000001-0000-4000-8000-000000000010","value":1}'')',:'pid'),'forbidden');
select gen_random_uuid() request \gset
select tests.step(:'pid',1,'frames',1,:'request') doc \gset
select tests.expect('server changes only the chosen value and status', :'doc'::jsonb->'plan'=jsonb_set(jsonb_set(tests.tracked(),'{tasks,1,subtasks,0,value}','1'),'{tasks,1,status}','"in_progress"'));
select tests.expect('the slider event only stores an ID and actual limits',
  :'doc'::jsonb#>'{history,0,range}' = '{"partId":"frames","before":0,"after":1,"steps":4}'::jsonb);
select tests.expect('the project card has counts and a unit, not all subtasks',
  (select p#>'{next,parts}' = '{"done":0,"total":2,"slider":{"value":1,"steps":4,"unit":"frames"}}'::jsonb
    from jsonb_array_elements(public.tracker_v1('overview')->'projects') p where p->>'id'=:'pid'));
savepoint reset_slider;
select tests.step(:'pid',2,'frames',0) reset_doc \gset
select tests.expect('a slider reset shows the reversal rather than a fictitious 0 to 0 start',
  jsonb_array_length(:'reset_doc'::jsonb->'history')=2 and
  :'reset_doc'::jsonb#>'{history,0,range}' @> '{"before":1,"after":0}'::jsonb);
rollback to reset_slider;
savepoint slide;
select tests.step(:'pid',2,'frames',2);
select tests.step(:'pid',3,'frames',3) slider_doc \gset
select tests.expect('save every revision but combine arrow keys in the same session',
  :'slider_doc'::jsonb->>'revision'='4' and jsonb_array_length(:'slider_doc'::jsonb->'history')=1 and
  :'slider_doc'::jsonb#>'{history,0}' @> '{"kind":"started","range":{"partId":"frames","before":0,"after":3}}');
select tests.as_actor(6);
select tests.expect('a different editor starts a separate event',
  jsonb_array_length(tests.step(:'pid',4,'frames',4)->'history')=2);
select tests.expect('a checkbox completion stays separate',
  tests.step(:'pid',5,'review',1)#>>'{history,0,kind}'='done');
rollback to slide;
select tests.expect('replayed change is idempotent',tests.step(:'pid',1,'frames',1,:'request')->>'revision'='2');
select tests.rejected('stale update rejected',format('select tests.step(%L,1,''frames'',3)',:'pid'),'stale');
select tests.as_actor(6);
select tests.expect('display name starts empty',public.tracker_v1('overview')->'displayName'='null');
select tests.expect('profile alias is optional',public.tracker_v1('profile','{"displayName":"Mai"}')->>'updated'='true');
select tests.expect('user sees own display name',public.tracker_v1('overview')->>'displayName'='Mai');
select tests.rejected('profile cannot inject permissions',$$select public.tracker_v1('profile','{"displayName":"Mai","role":"owner"}')$$,'invalid_profile');
select tests.rejected('reject control characters in names',$$select public.tracker_v1('profile',jsonb_build_object('displayName',E'A\nB'))$$,'invalid_profile');
select tests.expect('one progress event despite replay',(select count(*) from jsonb_array_elements(public.tracker_v1('inbox')->'events') e where e->>'kind'='progress' and e->>'projectId'=:'pid')=1);
select tests.expect('owner sees pairing and progress', public.tracker_v1('inbox')->'events' @> '[{"kind":"paired"},{"kind":"progress","taskId":"sketch","read":false}]');
select public.tracker_v1('inbox')#>>'{events,0,id}' eid \gset
select tests.as_actor(7);
select public.tracker_v1('read_activity',jsonb_build_object('event',:'eid'));
select tests.as_actor(6);
select tests.expect('cannot mark another inbox read', public.tracker_v1('inbox')->'events' @> jsonb_build_array(jsonb_build_object('id',:'eid','read',false)));
select tests.expect('mark one read', public.tracker_v1('read_activity',jsonb_build_object('event',:'eid'))->'events' @> jsonb_build_array(jsonb_build_object('id',:'eid','read',true)));
select tests.expect('mark through watermark',public.tracker_v1('read_activity',jsonb_build_object('through',public.tracker_v1('inbox')->'through'))->>'unread'='0');
select public.tracker_v1('inbox')->>'through' watermark \gset
select tests.invite(:'pid',5,'editor') editor \gset
select tests.as_actor(5);
select tests.expect('join by code remains supported',tests.join_code(:'editor')='editor');
select tests.rejected('editor cannot pair itself',format('select tests.op(''pair'',%L,jsonb_build_object(''userId'',tests.uid(5),''person'',''developer''))',:'pid'),'forbidden');
select tests.as_actor(6);
select tests.expect('mark-through does not swallow an event delivered later',
  public.tracker_v1('read_activity',jsonb_build_object('through',:'watermark'))->'events' @> '[{"kind":"joined","read":false}]');
select tests.op('pair',:'pid',jsonb_build_object('userId',tests.uid(5),'person','developer'));
select tests.as_actor(5);
select tests.expect('pairing waits for consent',tests.get(:'pid')->'person'='null');
select public.tracker_v1('inbox')#>>'{invitations,0,id}' pair \gset
select tests.expect('existing access preserved on acceptance', tests.respond('accept',:'pair') @> '{"person":"developer","role":"editor"}');
select tests.as_actor(7);
select tests.expect('slider completed but check outstanding',tests.step(:'pid',2,'frames',4)#>>'{plan,tasks,1,status}'='in_progress');
select tests.expect('final check finishes the task',tests.step(:'pid',3,'review',1)#>>'{plan,tasks,1,status}'='done');
select tests.as_actor(6);
select tests.expect('owner sees completion and milestone',public.tracker_v1('inbox')->'events' @> '[{"kind":"completed","taskId":"sketch"},{"kind":"milestone"}]');
select tests.as_actor(5);
select tests.expect('newly ready work goes to paired account',public.tracker_v1('inbox')->'events' @> '[{"kind":"ready","taskId":"build-booking"}]');
select tests.mark(:'pid',4,'build-booking','in_progress');
select tests.as_actor(7);
select tests.rejected('a child cannot undo an active prerequisite',format('select tests.step(%L,5,''review'',0)',:'pid'),'blocked');
select tests.rejected('cannot remove someone else pairing',format('select tests.op(''unpair'',%L,jsonb_build_object(''userId'',tests.uid(5),''person'',''developer''))',:'pid'),'forbidden');
select tests.op('unpair',:'pid',jsonb_build_object('userId',tests.uid(7),'person','designer'));
select tests.expect('a detached contributor stays read only',tests.get(:'pid')->>'role'='viewer');
select tests.rejected('viewer cannot send updates',format('select tests.step(%L,5,''review'',0)',:'pid'),'forbidden');
select tests.as_actor(6);
select tests.op('pair',:'pid',jsonb_build_object('userId',tests.uid(6),'person','designer'));
select tests.expect('owner can claim own identity',tests.get(:'pid') @> '{"person":"designer","role":"owner"}');
select tests.remove(:'pid',5);
select tests.as_actor(5);
select tests.expect('membership removal clears project messages', not (public.tracker_v1('inbox')->'events' @> jsonb_build_array(jsonb_build_object('projectId',:'pid'))));
select tests.as_actor(6);
select tests.invite(:'pid',5,'viewer') another \gset
select tests.as_actor(5);
select public.tracker_v1('inbox')#>>'{invitations,0,id}' declined \gset
select tests.respond('decline',:'declined');
select tests.rejected('decline invalidates code',format('select tests.join_code(%L)',:'another'),'invalid_invitation');
select tests.as_actor(6);
select tests.expect('owner notified on decline',public.tracker_v1('inbox')->'events' @> '[{"kind":"declined"}]');
select tests.invite(:'pid',8,'viewer') unconfirmed \gset
select tests.as_actor(8);
select tests.expect('unconfirmed email has no inbox invitations',public.tracker_v1('inbox')->'invitations'='[]');
-- One finished task closes two milestones. The feed must not drop either.
select tests.as_actor(6);
select tests.seed(:'wid',gen_random_uuid(),jsonb_set(tests.tracked(),'{milestones,1,taskIds}','["sketch"]'))->>'id' dual_pid \gset
select tests.invite(:'dual_pid',7,'contributor','designer') dual_code \gset
select tests.as_actor(7);
select tests.join_code(:'dual_code');
select tests.step(:'dual_pid',1,'frames',4);
select tests.rejected('stale progress cannot overwrite teammate',format('select tests.step(%L,1,''review'',1)',:'dual_pid'),'stale');
select tests.step(:'dual_pid',2,'review',1);
select tests.as_actor(6);
select tests.expect('one notification lists both newly reached milestones',
  public.tracker_v1('inbox')->'events' @> '[{"kind":"milestone","subject":"2 mốc đã đạt","detail":"Chốt luồng đặt phòng · Có bản thử"}]');
reset role;
-- Deliberately tied timestamps exercise the stable secondary sort key.
insert into tracker_internal.activity(project_id,recipient,kind,subject,created_at,read_at)
  select :'pid',tests.uid(6),'updated','bulk-'||n,clock_timestamp()::date+interval '5 days',
    case when n%2=0 then now() end from generate_series(1,112)n;
set role authenticated;
select tests.as_actor(6);
select public.tracker_v1('inbox','{"limit":20}') first_page \gset
select tests.expect('bounded feed page with next cursor',jsonb_array_length(:'first_page'::jsonb->'events')=20 and (:'first_page'::jsonb->>'more')::boolean);
select public.tracker_v1('inbox',jsonb_build_object('limit',20,'beforeAt',:'first_page'::jsonb#>>'{events,19,at}',
  'beforeId',:'first_page'::jsonb#>>'{events,19,id}')) second_page \gset
select tests.expect('no duplicate across inbox pages',jsonb_array_length(:'second_page'::jsonb->'events')=20 and
  not exists(select 1 from jsonb_array_elements(:'first_page'::jsonb->'events') a
    join jsonb_array_elements(:'second_page'::jsonb->'events') b on a->>'id'=b->>'id'));
select tests.expect('unread filtering before pagination',jsonb_array_length(public.tracker_v1('inbox','{"unreadOnly":true,"limit":20}')->'events')=20 and
  not (public.tracker_v1('inbox','{"unreadOnly":true}')->'events' @> '[{"read":true}]'));
select tests.rejected('cursor requires both keys',$$select public.tracker_v1('inbox','{"beforeAt":"2026-12-18"}')$$,'invalid_request');
rollback;
