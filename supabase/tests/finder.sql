-- Entirely synthetic accounts and quotas, confined to the disposable cluster.
begin;
reset role;
update tracker_internal.subscription_plans set seat_limit=10, project_limit=null;
insert into tracker_internal.report_access(proof_hash) values(sha256(convert_to(repeat('f',40),'UTF8')));
create function tests.suggest(pid uuid default null) returns text language sql as $$
  select public.tracker_finder_v1(repeat('f',40),pid)
$$;
create function tests.opt_in(n int, v jsonb) returns jsonb language sql as $$
  with actor as (select jsonb_build_object('userId',tests.uid(n)) doc)
  select public.tracker_v1('save_preferences', doc||jsonb_build_object('scope','account',
    'revision',public.tracker_v1('preferences',doc)#>'{account,revision}',
    'values',jsonb_build_object('drexActions',v,'language','vi'))) from actor
$$;
set local role anon;
select tests.rejected('guest cannot request action suggestions','select tests.suggest()','permission denied');
set local role authenticated;
select tests.as_actor(6);
select public.tracker_v1('overview')->>'personal' wid \gset
select tests.seed(:'wid',gen_random_uuid(),tests.decisions())->>'id' pid \gset
select tests.invite(:'pid',7,'contributor','designer') code \gset
select tests.rejected('usage counters are not a client table','select * from tracker_internal.finder_usage','permission denied');
select tests.rejected('opt in requires a boolean',$$select tests.opt_in(6,'1')$$,'invalid_preferences');
select tests.expect('account opt-in round trips',tests.opt_in(6,'true')#>'{account,values}'='{"language":"vi","drexActions":true}');
select tests.expect('a preference does not turn Free into a paid subscription',tests.suggest()='denied');
select jsonb_build_object('userId',tests.uid(6),'projectId',:'pid') owner_view,
       jsonb_build_object('userId',tests.uid(7),'projectId',:'pid') member_view \gset
select tests.expect('a free account can star actions without a paid seat',
  public.tracker_v1('save_preferences',:'owner_view'::jsonb||
    '{"scope":"account","revision":1,"values":{"drexActions":true,"language":"vi","finderStars":["a:map","a:gantt"]}}')
    #>'{account,values,finderStars}'='["a:map","a:gantt"]');
select tests.expect('a free account can star a task on this board',
  public.tracker_v1('save_preferences',:'owner_view'::jsonb||
    '{"scope":"project","revision":0,"accountRevision":2,"values":{"finderStars":["t:first"]}}')
    #>'{project,values,finderStars}'='["t:first"]');
select tests.expect('stars round trip separately from private AI consent',
  public.tracker_v1('preferences',:'owner_view')#>'{project,values,finderStars}'='["t:first"]'
  and public.tracker_v1('preferences',:'owner_view')#>'{account,values,finderStars}'='["a:map","a:gantt"]'
  and public.tracker_v1('preferences',:'owner_view')#>'{account,values,drexActions}'='true');
reset role;
select tests.rejected('projects cannot opt in on behalf of people',
  $$select tracker_internal.assert_preferences('{"drexActions":true}',false)$$,'invalid_preferences');
select tracker_internal.assert_preferences('{"drexActions":true,"finderStars":["a:map","a:editTask"]}',true);
select tracker_internal.assert_preferences('{"finderStars":["t:first","t:do-this_one"]}',false);
select tests.rejected('task pins cannot leak into global account preferences',
  $$select tracker_internal.assert_preferences('{"finderStars":["t:first"]}',true)$$,'invalid_preferences');
select tests.rejected('actions stay in personal rather than project preferences',
  $$select tracker_internal.assert_preferences('{"finderStars":["a:map"]}',false)$$,'invalid_preferences');
select tests.rejected('no raw search phrases in stars',
  $$select tracker_internal.assert_preferences('{"finderStars":["who will be late?"]}',true)$$,'invalid_preferences');
select tests.rejected('duplicate pins are rejected',
  $$select tracker_internal.assert_preferences('{"finderStars":["t:first","t:first"]}',false)$$,'invalid_preferences');
select tests.rejected('star count is bounded',
  $$select tracker_internal.assert_preferences(jsonb_build_object('finderStars',
    (select jsonb_agg('t:item'||n) from generate_series(1,41)n)),false)$$,'invalid_preferences');
update tracker_internal.subscriptions set plan_code='pro', valid_until=now()+interval '1 day' where workspace_id=:'wid';
set local role authenticated;
select tests.expect('forged server proof fails',public.tracker_finder_v1(repeat('x',40))='denied');
select tests.expect('Pro may request suggestions for a local board',tests.suggest()='allowed');
select tests.opt_in(6,'false');
select tests.expect('turning suggestions off blocks old clients immediately',tests.suggest()='denied');
select tests.opt_in(6,'true');
select tests.as_actor(7);
select tests.join_code(:'code');
select tests.expect('other members cannot read the owner’s task stars',
  public.tracker_v1('preferences',:'member_view')#>'{project,values}'='{}');
select tests.expect('another member can independently star a different task',
  public.tracker_v1('save_preferences',:'member_view'::jsonb||
    '{"scope":"project","revision":0,"accountRevision":0,"values":{"finderStars":["t:other"]}}')
    #>'{project,values,finderStars}'='["t:other"]');
select tests.opt_in(7,'true');
select tests.expect('an invitation to a Pro project is not a paid seat',tests.suggest(:'pid')='denied');
reset role;
update tracker_internal.subscriptions set plan_code='team' where workspace_id=:'wid';
set local role authenticated;
select tests.expect('Team seat is scoped to its own project',tests.suggest(:'pid')='allowed'
  and tests.suggest()='denied' and tests.suggest(gen_random_uuid())='denied');
select tests.as_actor(5);
select tests.opt_in(5,'true');
select tests.expect('knowing a Team project ID is insufficient',tests.suggest(:'pid')='denied');
select tests.as_actor(6);
select tests.expect('board preference edits remain per member',
  public.tracker_v1('preferences',:'owner_view')#>'{project,values,finderStars}'='["t:first"]');
select tests.expect('Team owner has personal access',tests.suggest()='allowed');
reset role;
select tests.expect('only actual reservations were counted',(select sum(today)=3 from tracker_internal.finder_usage));
update tracker_internal.finder_usage set burst=20 where user_id=tests.uid(6);
set local role authenticated;
select tests.expect('burst cap is enforced',tests.suggest()='limited');
reset role;
update tracker_internal.finder_usage set minute=minute-interval '1 minute',today=240 where user_id=tests.uid(6);
set local role authenticated;
select tests.expect('new minute does not reset the daily cap',tests.suggest()='limited');
reset role;
update tracker_internal.finder_usage set day=day-1 where user_id=tests.uid(6);
set local role authenticated;
select tests.expect('fresh UTC day resets the user budget',tests.suggest()='allowed');
reset role;
update tracker_internal.subscriptions set valid_until=now() where workspace_id=:'wid';
set local role authenticated;
select tests.expect('expired owner is no longer paid',tests.suggest()='denied');
select tests.as_actor(7);
select tests.expect('an expired Team seat is blocked too',tests.suggest(:'pid')='denied');
reset role;
update tracker_internal.subscriptions set valid_until=now()+interval '1 day' where workspace_id=:'wid';
delete from tracker_internal.project_memberships where project_id=:'pid' and user_id=tests.uid(7);
set local role authenticated;
select tests.expect('a removed Team member loses the right to suggest',tests.suggest(:'pid')='denied');
select tests.rejected('a removed member cannot load task stars',
  format('select public.tracker_v1(''preferences'',%L)',:'member_view'),'forbidden');
rollback;
