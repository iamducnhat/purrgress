begin;
reset role;
update tracker_internal.subscription_plans set seat_limit=4,project_limit=3,
  regular_project_seats=case when code='free' then 2 end;
set role authenticated;
select tests.as_actor(6);
select public.tracker_v1('overview')->>'personal' wid \gset
select tests.seed(:'wid',gen_random_uuid())->>'id' a \gset
select tests.seed(:'wid',gen_random_uuid())->>'id' b \gset
select tests.seed(:'wid',gen_random_uuid())->>'id' c \gset
select tests.rejected('Free only allows three active projects',format('select tests.seed(%L,gen_random_uuid())',:'wid'),'project_limit');
select tests.invite(:'a',1,'viewer') a1,tests.invite(:'a',2,'editor') a2,tests.invite(:'a',3,'viewer') a3,
 tests.invite(:'a',4,'viewer') a4,tests.invite(:'b',1,'editor') b1,tests.invite(:'b',2,'viewer') b2,
 tests.invite(:'b',3,'viewer') b3,tests.invite(:'c',4,'viewer') c4 \gset
select tests.as_actor(1);
select tests.join_code(:'a1');
select tests.join_code(:'b1');
select tests.as_actor(2);
select tests.join_code(:'a2');
select tests.rejected('existing member cannot claim a second large project',format('select tests.join_code(%L)',:'b2'),'group_limit');
select tests.as_actor(3);
select tests.expect('fourth member allowed',tests.join_code(:'a3')='viewer');
select tests.as_actor(4);
select tests.rejected('fifth seat refused',format('select tests.join_code(%L)',:'a4'),'seat_limit');
select tests.rejected('different project cannot evade workspace seats',format('select tests.join_code(%L)',:'c4'),'seat_limit');
select tests.as_actor(6);
select tests.expect('count the owner and each collaborator once',public.tracker_v1('overview')->'usage' @>
  jsonb_build_object('seatLimit',4,'seats',4,'regularSeats',2,'groupProjects',jsonb_build_array(:'a'::text)));
select tests.expect('member screen indicates the group is already occupied',public.tracker_v1('members',jsonb_build_object('id',:'b'))@>'{"groupElsewhere":true,"regularSeats":2}');
select public.tracker_v1('archive',jsonb_build_object('id',:'a','revision',1,'requestId',gen_random_uuid()));
select tests.expect('archiving frees both the group and dormant seats',public.tracker_v1('overview')->'usage'@>'{"seats":2,"groupProjects":[]}');
select tests.as_actor(2);
select tests.expect('previously refused invitation still usable',tests.join_code(:'b2')='viewer');
select tests.as_actor(6);
select tests.rejected('restore cannot create a second large project',format('select public.tracker_v1(''restore'',%L)',
 jsonb_build_object('id',:'a','revision',2,'requestId',gen_random_uuid())),'group_limit');
select tests.remove(:'b',2);
select tests.as_actor(4);
select tests.join_code(:'c4');
select tests.as_actor(6);
select tests.rejected('restore accounts for dormant members',format('select public.tracker_v1(''restore'',%L)',
 jsonb_build_object('id',:'a','revision',2,'requestId',gen_random_uuid())),'seat_limit');
select tests.remove(:'c',4);
select public.tracker_v1('restore',jsonb_build_object('id',:'a','revision',2,'requestId',gen_random_uuid()));
select tests.expect('restore reclaims group after member removal',public.tracker_v1('overview')->'usage'@>'{"seats":4}');
reset role;
update tracker_internal.subscriptions set plan_code='pro',valid_until=now()+interval '1 month' where workspace_id=:'wid';
set role authenticated;
select tests.as_actor(3);
select tests.expect('Pro can grow several projects',tests.join_code(:'b3')='viewer');
reset role;
update tracker_internal.subscriptions set valid_until=now()-interval '1 minute' where workspace_id=:'wid';
set role authenticated;
select tests.as_actor(6);
select tests.expect('downgrade preserves members and shows both groups',jsonb_array_length(public.tracker_v1('overview')#>'{usage,groupProjects}')=2);
select tests.remove(:'a',2);
select tests.remove(:'a',3);
select tests.expect('shrinking to two releases the slot',public.tracker_v1('overview')#>'{usage,groupProjects}'=jsonb_build_array(:'b'::text));
rollback;
