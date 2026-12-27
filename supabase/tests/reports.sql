begin;
reset role;
update tracker_internal.subscription_plans set seat_limit=10,project_limit=null;
insert into tracker_internal.report_access(proof_hash) values(sha256(convert_to(repeat('r',40),'UTF8')));
insert into tracker_internal.billing_access values('sandbox',sha256(convert_to(repeat('q',40),'UTF8')),tests.uid(6));
create function tests.report(op text,body jsonb) returns jsonb language sql as $$
  select public.tracker_report_v1(repeat('r',40),op,case when op in ('read','ping') then body else body||'{"mode":"sandbox"}'::jsonb end)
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
select tests.expect('free owner can list and buy only as tester',tests.report('list',:'base')@>'{"enabled":true,"masked":false,"capacity":1,"links":[],"evidence":0}');
select tests.as_actor(7);
select tests.join_code(:'code');
select tests.rejected('teammate cannot publish even with the worker present',format('select tests.report(''list'',%L)',:'base'),'forbidden');
select public.tracker_v1('advance',:'base'::jsonb||jsonb_build_object('revision',1,'taskId','sketch','subtaskId','draw','value',2,
  'requestId',gen_random_uuid(),'proof',jsonb_build_object('note','Finished both screens.')));
select tests.as_actor(6);
select tests.expect('source uses server proof',tests.report('source',:'base'::jsonb||'{"scope":"full","revision":2}')#>>'{receipts,0,note}'='Finished both screens.');
select tests.rejected('paid preview locked on server',format('select tests.report(''source'',%L)',:'base'::jsonb||'{"scope":"masked","revision":2}'),'payment_required');
select jsonb_build_object('id',:'pid','link',gen_random_uuid(),'version',0,'seed',gen_random_uuid(),'digest',repeat('a',64),
  'request',gen_random_uuid(),'days',7,'scope','full','revision',2,'report',
  jsonb_build_object('revision',2,'evidence',(tests.report('list',:'base')->'evidence'),'names',true,'proof',false,'scope','full','test','preview')) first_link \gset
select tests.expect('publish after matching preview',tests.report('publish',:'first_link')@>'{"version":1}');
select tests.expect('same publication twice does not consume a link',tests.report('publish',:'first_link')@>'{"version":1}');
select tests.rejected('free limit serializes publishes',format('select tests.report(''publish'',%L)',:'first_link'::jsonb||
 jsonb_build_object('link',gen_random_uuid(),'request',gen_random_uuid())),'report_limit');
select tests.rejected('stale version cannot revoke',format('select tests.report(''revoke'',%L)',:'first_link'),'stale');
select tests.rejected('source refuses stale project revision',format('select tests.report(''source'',%L)',:'first_link'::jsonb||'{"revision":1}'),'stale');
select jsonb_build_object('id',:'pid','actor',tests.uid(6)) buyer \gset
select jsonb_build_object('digest',repeat('a',64)) key_a \gset
set role anon;
select tests.rejected('code hash alone is not a public database capability',format('select public.tracker_report_v1(repeat(''s'',40),''read'',%L)',:'key_a'),'forbidden');
select tests.expect('reader gets only snapshot and timestamps',tests.report('read',:'key_a')-array['report','published','expires','version']='{}'
  and tests.report('read',:'key_a')#>>'{report,test}'='preview');
select tests.expect('ping never receives the report',not tests.report('ping',:'key_a')?'report');
select tests.expect('false link has no existence signal',tests.report('read',jsonb_build_object('digest',repeat('b',64)))@>'{"gone":true}');
select tests.expect('another viewer cannot buy with sandbox privileges',tests.orders('lease',:'buyer'::jsonb||jsonb_build_object('actor',tests.uid(7)))@>'{"enabled":false}');
select tests.expect('checking a nonexistent order cannot create a lease',tests.orders('inspect',:'buyer')@>'{"enabled":true,"busy":false,"checkout":null}');
select tests.expect('a different person cannot see checkout details',tests.orders('inspect',:'buyer'::jsonb||jsonb_build_object('actor',tests.uid(7)))='{"enabled":false}'::jsonb);
select tests.orders('lease',:'buyer')->>'lease' lease \gset
select tests.expect('only one pending project checkout',tests.orders('lease',:'buyer')@>'{"busy":true}');
select :'buyer'::jsonb||jsonb_build_object('checkout',gen_random_uuid(),'lease',:'lease','expires',now()+interval '10 minutes') cart \gset
select tests.expect('checkout recorded before returning the URL',tests.orders('created',:'cart')@>'{"ok":true}');
select tests.expect('inspect resumes exactly the same checkout',tests.orders('inspect',:'buyer')->'checkout'=:'cart'::jsonb->'checkout');
reset role;
update tracker_internal.report_orders set expires_at=now()-interval '10 minutes' where project_id=:'pid' and mode='sandbox';
set role anon;
select tests.expect('expiry alone cannot replace a possibly paid checkout',tests.orders('lease',:'buyer')->'checkout'=:'cart'::jsonb->'checkout');
select tests.expect('expiry is not administrator confirmation of failure',tests.orders('inspect',:'buyer')@>'{"busy":true}');
set role authenticated;
select tests.expect('show a pending order without returning a checkout id',tests.report('list',:'base')@>'{"pendingOrder":true}'
  and not (tests.report('list',:'base') ?| array['checkout','lease','order']));
set role anon;
select tests.expect('release confirmed failure',tests.orders('release',:'cart')@>'{"ok":true}');
select tests.expect('release alone never grants access',tests.orders('inspect',:'buyer')@>'{"busy":false,"purchased":false,"checkout":null}');
select tests.orders('lease',:'buyer')->>'lease' lease \gset
select :'buyer'::jsonb||jsonb_build_object('checkout',gen_random_uuid(),'lease',:'lease','expires',now()+interval '10 minutes') cart \gset
select tests.expect('a new session is possible after provider failure',tests.orders('created',:'cart')@>'{"ok":true}');
select :'cart'::jsonb||jsonb_build_object('workspace',:'wid','order',gen_random_uuid(),'modified',now(),'event','paid-1','paid',true) purchase \gset
select tests.expect('an unrelated order is ignored',tests.orders('apply',:'purchase'::jsonb||jsonb_build_object('checkout',gen_random_uuid()))@>'{"ignored":true}');
select tests.expect('the payer workspace must match',tests.orders('apply',:'purchase'::jsonb||jsonb_build_object('workspace',gen_random_uuid()))@>'{"ignored":true}');
select tests.expect('paid order unlocks only the bound project',tests.orders('apply',:'purchase')@>'{"paid":true}');
select tests.expect('duplicate event is idempotent',tests.orders('apply',:'purchase')@>'{"duplicate":true}');
select tests.expect('an already paid order cannot be released by a late failure',tests.orders('inspect',:'buyer')@>'{"purchased":true,"checkout":null,"busy":false}');
select tests.expect('no second checkout after purchase',tests.orders('lease',:'buyer')@>'{"purchased":true}');
set role authenticated;
select tests.as_actor(6);
select tests.expect('purchased project has more links and limited AI',tests.report('list',:'base')@>'{"capacity":10,"masked":true,"remaining":12}');
select tests.report('screen',:'base'::jsonb||'{"units":10,"revision":2}');
select tests.expect('daily quota is charged before inference',tests.report('list',:'base')@>'{"remaining":2}');
select tests.rejected('quota enforced by server',format('select tests.report(''screen'',%L)',:'base'::jsonb||'{"units":3,"revision":2}'),'report_quota');
select :'first_link'::jsonb||jsonb_build_object('link',gen_random_uuid(),'request',gen_random_uuid(),'seed',gen_random_uuid(),
 'digest',repeat('b',64),'scope','masked','report',(:'first_link'::jsonb->'report')||'{"scope":"masked","names":false}') mask_link \gset
select tests.expect('second link can be redacted',tests.report('publish',:'mask_link')@>'{"version":1}');
select tests.rejected('updates cannot switch a protected link to full',format('select tests.report(''publish'',%L)',:'first_link'::jsonb||
 jsonb_build_object('version',1,'link',:'mask_link'::jsonb->>'link','request',gen_random_uuid())),'stale');
select tests.expect('same link can be refreshed',tests.report('publish',:'mask_link'::jsonb||jsonb_build_object('version',1,'request',gen_random_uuid()))@>'{"version":2}');
set role anon;
select jsonb_build_object('digest',repeat('b',64)) key_b \gset
select tests.expect('refund removes access',tests.orders('apply',:'purchase'::jsonb||'{"paid":false,"event":"refund-1"}')@>'{"paid":false}');
select tests.expect('late paid event cannot undo refund',tests.orders('apply',:'purchase'::jsonb||jsonb_build_object('event','paid-2','modified',now()+interval '1 second'))@>'{"ignored":true}');
select tests.expect('refund revokes masked URL but preserves free one',tests.report('read',:'key_b')@>'{"gone":true}' and tests.report('ping',:'key_a')?'version');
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
