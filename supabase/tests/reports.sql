begin;
reset role;
update tracker_internal.subscription_plans set seat_limit=10,project_limit=null;
insert into tracker_internal.report_access(proof_hash) values(sha256(convert_to(repeat('r',40),'UTF8')));
create function tests.report(op text,body jsonb) returns jsonb language sql as $$
  select public.tracker_report_v1(repeat('r',40),op,body)
$$;
create function tests.orders(op text,body jsonb) returns jsonb language sql as $$
  select public.tracker_report_order_v1(repeat('q',40),op,body||'{"mode":"sandbox"}'::jsonb)
$$;
set role authenticated;
select tests.as_actor(6);
select public.tracker_v1('overview')->>'personal' wid \gset
select tests.seed(:'wid',gen_random_uuid(),tests.decisions())->>'id' pid \gset
select tests.invite(:'pid',7,'contributor','designer') code \gset
select jsonb_build_object('id',:'pid') base \gset
select tests.rejected('even the owner cannot read private report data directly','select * from tracker_internal.report_links','permission denied');
select tests.rejected('owner cannot publish a forged snapshot without Worker',format('select public.tracker_report_v1(repeat(''x'',40),''publish'',%L)',:'base'),'forbidden');
select tests.rejected('no ordering from a client','select tests.orders(''lease'',''{}'')','permission denied');
select tests.expect('free owner can mask with no configured payment processor',tests.report('list',:'base')@>'{"masked":true,"capacity":1,"links":[],"evidence":0}');
select tests.as_actor(7);
select tests.join_code(:'code');
select tests.rejected('teammate cannot publish even with the worker present',format('select tests.report(''list'',%L)',:'base'),'forbidden');
select public.tracker_v1('advance',:'base'::jsonb||jsonb_build_object('revision',1,'taskId','sketch','subtaskId','draw','value',2,
  'requestId',gen_random_uuid(),'proof',jsonb_build_object('note','Finished both screens.')));
select tests.as_actor(6);
select tests.expect('source uses server proof',tests.report('source',:'base'::jsonb||'{"scope":"full","revision":2}')#>>'{receipts,0,note}'='Finished both screens.');
select tests.expect('masking preview is included on Free',tests.report('source',:'base'::jsonb||'{"scope":"masked","revision":2}')?'plan');
select jsonb_build_object('id',:'pid','link',gen_random_uuid(),'version',0,'seed',gen_random_uuid(),'digest',repeat('a',64),
  'request',gen_random_uuid(),'days',7,'scope','full','revision',2,'report',
  jsonb_build_object('revision',2,'evidence',(tests.report('list',:'base')->'evidence'),'names',true,'proof',false,'scope','full','test','preview')) first_link \gset
select tests.expect('publish after matching preview',tests.report('publish',:'first_link')@>'{"version":1}');
select tests.expect('same publication twice does not consume a link',tests.report('publish',:'first_link')@>'{"version":1}');
select tests.rejected('free limit serializes publishes',format('select tests.report(''publish'',%L)',:'first_link'::jsonb||
 jsonb_build_object('link',gen_random_uuid(),'request',gen_random_uuid())),'report_limit');
select tests.rejected('stale version cannot revoke',format('select tests.report(''revoke'',%L)',:'first_link'),'stale');
select tests.rejected('source refuses stale project revision',format('select tests.report(''source'',%L)',:'first_link'::jsonb||'{"revision":1}'),'stale');
select jsonb_build_object('digest',repeat('a',64)) key_a \gset
set role anon;
select tests.rejected('code hash alone is not a public database capability',format('select public.tracker_report_v1(repeat(''s'',40),''read'',%L)',:'key_a'),'forbidden');
select tests.expect('reader gets only snapshot and timestamps',tests.report('read',:'key_a')-array['report','published','expires','version']='{}'
  and tests.report('read',:'key_a')#>>'{report,test}'='preview');
select tests.expect('ping never receives the report',not tests.report('ping',:'key_a')?'report');
select tests.expect('false link has no existence signal',tests.report('read',jsonb_build_object('digest',repeat('b',64)))@>'{"gone":true}');
select tests.rejected('worker cannot open the retired checkout','select tests.orders(''lease'',''{}'')','permission denied');
set role authenticated;
select tests.as_actor(6);
select tests.expect('free project has one link and limited AI',tests.report('list',:'base')@>'{"capacity":1,"masked":true,"remaining":12}');
select tests.report('screen',:'base'::jsonb||'{"units":10,"revision":2}');
select tests.expect('daily quota is charged before inference',tests.report('list',:'base')@>'{"remaining":2}');
select tests.rejected('quota enforced by server',format('select tests.report(''screen'',%L)',:'base'::jsonb||'{"units":3,"revision":2}'),'report_quota');
select :'first_link'::jsonb||jsonb_build_object('link',gen_random_uuid(),'request',gen_random_uuid(),'seed',gen_random_uuid(),
 'digest',repeat('b',64),'scope','masked','report',(:'first_link'::jsonb->'report')||'{"scope":"masked","names":false}') mask_link \gset
select tests.rejected('full and masked share a single free slot',format('select tests.report(''publish'',%L)',:'mask_link'),'report_limit');
select tests.report('screen',:'base'::jsonb||'{"units":2,"revision":2}');
select tests.rejected('daily limit does not permit more requests',format('select tests.report(''screen'',%L)',:'base'::jsonb||'{"units":1,"revision":2}'),'report_quota');
select tests.expect('revoking one link frees the slot',tests.report('revoke',:'first_link'::jsonb||'{"version":1}')@>'{"ok":true}');
select tests.rejected('masked snapshots must exclude proof',format('select tests.report(''publish'',%L)',jsonb_set(:'mask_link'::jsonb,'{report,proof}','true')),'invalid_request');
select tests.expect('manual masking still works with no AI quota or billing',tests.report('publish',:'mask_link')@>'{"version":1}');
select tests.rejected('updates cannot switch a protected link to full',format('select tests.report(''publish'',%L)',:'first_link'::jsonb||
 jsonb_build_object('version',1,'link',:'mask_link'::jsonb->>'link','request',gen_random_uuid())),'stale');
select tests.expect('same link can be refreshed',tests.report('publish',:'mask_link'::jsonb||jsonb_build_object('version',1,'request',gen_random_uuid()))@>'{"version":2}');
set role anon;
select jsonb_build_object('digest',repeat('b',64)) key_b \gset
select tests.expect('masked link readable with no provider',tests.report('read',:'key_b')#>>'{report,scope}'='masked');
select tests.expect('original link stays revoked',tests.report('ping',:'key_a')@>'{"gone":true}');
reset role;
update tracker_internal.subscriptions set plan_code='pro',valid_until=now()+interval '1 month' where workspace_id=:'wid';
set role authenticated;
select tests.as_actor(6);
select tests.expect('Pro includes 10 links with masking',tests.report('list',:'base')@>'{"capacity":10,"masked":true}');
select tests.expect('Pro can share another copy',tests.report('publish',:'first_link')@>'{"version":1}');
reset role;
update tracker_internal.subscriptions set plan_code='team' where workspace_id=:'wid';
set role authenticated;
select tests.expect('Team includes 10 links',tests.report('list',:'base')@>'{"capacity":10}');
reset role;
update tracker_internal.subscriptions set valid_until=now()-interval '1 minute' where workspace_id=:'wid';
set role authenticated;
select tests.expect('downgrade retains both current snapshots',tests.report('ping',:'key_a')?'version' and tests.report('ping',:'key_b')?'version');
select tests.rejected('downgrade blocks excess renewals',format('select tests.report(''publish'',%L)',:'mask_link'::jsonb||jsonb_build_object('version',2,'request',gen_random_uuid())),'report_limit');
select tests.expect('owner can revoke excess after downgrade',tests.report('revoke',:'mask_link'::jsonb||'{"version":2}')@>'{"ok":true}');
select tests.expect('revoked masked report inaccessible',tests.report('ping',:'key_b')@>'{"gone":true}');
set role authenticated;
select tests.as_actor(7);
select public.tracker_v1('submit_proof',:'base'::jsonb||jsonb_build_object('revision',2,'version',1,
  'requestId',gen_random_uuid(),'proof',jsonb_build_object('note','Corrected the first screen and uploaded again.')));
select tests.as_actor(6);
select tests.expect('replaced evidence invalidates prior report',tests.report('read',:'key_a')@>'{"gone":true}');
select tests.rejected('stale evidence blocks publish',format('select tests.report(''publish'',%L)',:'first_link'::jsonb||
 jsonb_build_object('request',gen_random_uuid(),'version',1)),'stale');
select tests.expect('owner can revoke paused report',tests.report('revoke',:'first_link'::jsonb||'{"version":1}')@>'{"ok":true}');
select tests.expect('revoked report gone from management',tests.report('list',:'base')@>'{"links":[]}');
select tests.report('publish',jsonb_set(:'first_link'::jsonb,'{report,evidence}',tests.report('list',:'base')->'evidence'));
select public.tracker_v1('archive',:'base'::jsonb||jsonb_build_object('revision',2,'requestId',gen_random_uuid()));
select tests.expect('archive closes reports',tests.report('read',:'key_a')@>'{"gone":true}');
reset role;
select tests.expect('archive permanently removes snapshot', not exists(select from tracker_internal.report_links where project_id=:'pid'));
rollback;
