begin;
reset role;
insert into tracker_internal.billing_access values
('sandbox',sha256(convert_to(repeat('x',40),'UTF8')),tests.uid(6)),
('live',sha256(convert_to(repeat('z',40),'UTF8')),null);
set role authenticated;
select tests.as_actor(6);
select public.tracker_v1('overview')->>'personal' wid \gset
select tests.rejected('normal session has no billing write function',$$select public.tracker_billing_v1(repeat('x',40),'status','{}')$$,'permission denied');
select tests.rejected('no one can read billing credentials','select * from tracker_internal.billing_access','permission denied');
reset role;
select jsonb_build_object('mode','sandbox','actor',tests.uid(6),'tier','pro') tester \gset
select jsonb_build_object('mode','sandbox','actor',tests.uid(7),'tier','pro') other \gset
select jsonb_build_object('mode','sandbox','workspace',:'wid','tier','pro','cancelAtEnd',false,'state','active','subscription',gen_random_uuid(),'event','e1','modified',now(),'until',now()+interval '1 month') event \gset
set role anon;
select tests.rejected('anonymous cannot forge billing',format('select public.tracker_billing_v1(repeat(''w'',40),''apply'',%L)',:'event'),'forbidden');
select tests.rejected('sandbox proof cannot change live plan',format('select public.tracker_billing_v1(repeat(''x'',40),''apply'',%L::jsonb||''{"mode":"live"}'')',:'event'),'forbidden');
select tests.expect('sandbox is private',public.tracker_billing_v1(repeat('x',40),'status',:'other')='{"enabled":false}'::jsonb);
select public.tracker_billing_v1(repeat('x',40),'lease',:'tester')->>'lease' lease \gset
select tests.expect('competing checkouts excluded',public.tracker_billing_v1(repeat('x',40),'lease',:'tester')@>'{"busy":true}'::jsonb);
select public.tracker_billing_v1(repeat('x',40),'created',:'tester'::jsonb||jsonb_build_object('lease',:'lease','checkout',gen_random_uuid(),'expires',now()+interval '10 minutes'));
select tests.expect('server can reconcile a late checkout',public.tracker_billing_v1(repeat('x',40),'status',:'tester')?'checkout');
reset role;
update tracker_internal.billing_checkouts set expires_at=now()-interval '1 day' where mode='sandbox';
set role anon;
select tests.expect('never replace a possibly paid checkout on local expiry alone',public.tracker_billing_v1(repeat('x',40),'lease',:'tester')@>'{"busy":true}');
select tests.expect('sandbox billing visible only to tester',public.tracker_billing_v1(repeat('x',40),'apply',:'event')@>'{"tier":"pro","enabled":true}'::jsonb);
select tests.expect('dedupe event',public.tracker_billing_v1(repeat('x',40),'apply',:'event')@>'{"duplicate":true}'::jsonb);
select tests.expect('subscriber cannot create a new checkout',public.tracker_billing_v1(repeat('x',40),'lease',:'tester')@>'{"manage":true}'::jsonb);
reset role;
select tests.expect('sandbox can never upgrade a production board',(tracker_internal.limits(:'wid')).code='free');
select tests.expect('billing does not change membership',(select role='owner' from tracker_internal.workspace_memberships where workspace_id=:'wid' and user_id=tests.uid(6)));
select :'event'::jsonb||jsonb_build_object('mode','live','tier','team') live \gset
set role anon;
select public.tracker_billing_v1(repeat('z',40),'apply',:'live');
reset role;
select tests.expect('isolated simulated approval can update tier',(tracker_internal.limits(:'wid')).code='team');
set role anon;
select tests.expect('old change cannot overwrite newer subscription',public.tracker_billing_v1(repeat('z',40),'apply',:'live'::jsonb||jsonb_build_object('event','earlier','state','unpaid','modified',now()-interval '1 day'))@>'{"ignored":true}'::jsonb);
select tests.expect('scheduled cancellation keeps access until the end',public.tracker_billing_v1(repeat('z',40),'apply',:'live'::jsonb||jsonb_build_object('event','later','cancelAtEnd',true,'modified',now()+interval '1 second'))@>'{"tier":"team","cancelAtEnd":true}'::jsonb);
select public.tracker_billing_v1(repeat('z',40),'apply',:'live'::jsonb||jsonb_build_object('event','revoked','state','canceled','modified',now()+interval '1 minute'));
reset role;
select tests.expect('revoked plan returns to Free',(tracker_internal.limits(:'wid')).code='free');
rollback;
