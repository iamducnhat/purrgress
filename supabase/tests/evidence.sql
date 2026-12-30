begin;
reset role;
update tracker_internal.subscription_plans set seat_limit=10, project_limit=null;
create function tests.ev(cmd text,pid uuid, data jsonb default '{}') returns jsonb language sql as $$
  select public.tracker_v1(cmd,jsonb_build_object('id',pid,'requestId',gen_random_uuid())||data)
$$;
create function tests.log_for(pid uuid) returns jsonb language sql as $$
  select public.tracker_v1('work_log',jsonb_build_object('id',pid))
$$;
set role authenticated;
select tests.as_actor(6);
select public.tracker_v1('overview')->>'personal' wid \gset
select tests.seed(:'wid',gen_random_uuid(),tests.decisions())->>'id' pid \gset
select tests.expect('imports cannot manufacture receipts',jsonb_array_length(tests.log_for(:'pid')->'receipts')=0);
select tests.invite(:'pid',7,'contributor','designer') code \gset
select tests.invite(:'pid',9,'viewer') spectator \gset
select tests.ev('pair',:'pid',jsonb_build_object('userId',tests.uid(6),'person','developer'));
select tests.ev('require_proof',:'pid','{"revision":0,"required":true}');
select tests.expect('opening a project includes policy',public.tracker_v1('get',jsonb_build_object('id',:'pid'))#>>'{proof,required}'='true');
select tests.rejected('owner cannot bypass proof on batch save',format('select tests.ev(''save'',%L,%L)',:'pid',
  jsonb_build_object('revision',1,'plan',jsonb_set(tests.decisions(),'{tasks,1,title}','"Changed"'))),'proof_required');
select tests.as_actor(5);
select tests.rejected('outsider cannot enumerate receipts',format('select tests.log_for(%L)',:'pid'),'forbidden');
select tests.as_actor(7);
select tests.join_code(:'code');
select tests.rejected('non-owner cannot turn off proof',format('select tests.ev(''require_proof'',%L,''{"revision":1,"required":false}'')',:'pid'),'forbidden');
select tests.rejected('every progress path checks proof',format('select tests.ev(''advance'',%L,''{"revision":1,"taskId":"sketch","subtaskId":"draw","value":2}'')',:'pid'),'proof_required');
select tests.rejected('reject active URLs',format('select tests.ev(''advance'',%L,''{"revision":1,"taskId":"sketch","subtaskId":"draw","value":2,"proof":{"note":"The two mobile screens.","url":"javascript:void(0)"}}'')',:'pid'),'invalid_proof');
select jsonb_build_object('revision',1,'taskId','sketch','subtaskId','draw','value',2,'requestId',gen_random_uuid(),'proof',
    jsonb_build_object('note','Completed both mobile screens','url','https://example.org/demo')) as entry \gset
select tests.ev('advance',:'pid',:'entry');
select tests.ev('advance',:'pid',:'entry');
select tests.expect('retry is one receipt with actor and weighted change',
  jsonb_array_length(tests.log_for(:'pid')->'receipts')=1 and tests.log_for(:'pid')#>'{receipts,0}' @>
    '{"revision":2,"version":1,"mine":true,"actor":{"person":"designer"},"checks":[],"changes":[{"before":0,"after":27,"task":"sketch"}]}');
select tests.rejected('receipt table private','select * from tracker_internal.work_receipts','permission denied');
select tests.rejected('submitter cannot self-certify',format('select tests.ev(''check_proof'',%L,''{"revision":2,"version":1,"decision":"confirm"}'')',:'pid'),'forbidden');
select tests.as_actor(9);
select tests.join_code(:'spectator');
select tests.rejected('spectator cannot certify',format('select tests.ev(''check_proof'',%L,''{"revision":2,"version":1,"decision":"confirm"}'')',:'pid'),'forbidden');
select tests.as_actor(6);
select tests.expect('team receives evidence notification',public.tracker_v1('inbox')->'events' @> '[{"kind":"proof"}]');
select tests.expect('no raw account identifiers in the log',tests.log_for(:'pid')::text not like '%'||tests.uid(7)::text||'%');
select tests.rejected('owner cannot replace a teammate’s evidence',format('select tests.ev(''submit_proof'',%L,''{"revision":2,"version":1,"proof":{"note":"Replace evidence"}}'')',:'pid'),'forbidden');
select tests.ev('check_proof',:'pid','{"revision":2,"version":1,"decision":"confirm"}');
select tests.rejected('repeat votes do not count twice',format('select tests.ev(''check_proof'',%L,''{"revision":2,"version":1,"decision":"confirm"}'')',:'pid'),'already_checked');
select tests.log_for(:'pid')#>>'{receipts,0,checks,0,at}' initial_review \gset
select tests.rejected('an old tab cannot overwrite a new vote',format('select tests.ev(''check_proof'',%L,''{"revision":2,"version":1,"decision":"question","reason":"Only first screen visible"}'')',:'pid'),'stale_proof');
select tests.rejected('null is not a review cursor',format('select tests.ev(''check_proof'',%L,''{"revision":2,"version":1,"decision":"question","reason":"Only first screen visible","previousCheckAt":null}'')',:'pid'),'invalid_proof');
select tests.ev('check_proof',:'pid','{"revision":2,"version":1,"decision":"question","reason":"Only first screen visible"}'::jsonb||jsonb_build_object('previousCheckAt',:'initial_review'));
select tests.rejected('stale confirmation cannot erase a new question',format('select tests.ev(''check_proof'',%L,%L)',:'pid',jsonb_build_object('revision',2,'version',1,'decision','confirm','previousCheckAt',:'initial_review')),'stale_proof');
select tests.expect('disagreement supersedes confirmation',tests.log_for(:'pid')#>'{receipts,0,checks}' @> '[{"decision":"question","actor":{"person":"developer"}}]' and
  jsonb_array_length(tests.log_for(:'pid')#>'{receipts,0,checks}')=1);
select tests.as_actor(7);
select tests.ev('submit_proof',:'pid','{"revision":2,"version":1,"proof":{"note":"Attached the full pair of screens."}}');
select tests.expect('updated proof needs fresh votes and preserves the earlier challenge count',tests.log_for(:'pid')#>'{receipts,0}' @> '{"version":2,"earlierQuestions":1,"checks":[]}');
select tests.as_actor(6);
select tests.rejected('stale approval rejected',format('select tests.ev(''check_proof'',%L,''{"revision":2,"version":1,"decision":"confirm"}'')',:'pid'),'stale_proof');
select tests.ev('check_proof',:'pid','{"revision":2,"version":2,"decision":"confirm"}');
select tests.ev('require_proof',:'pid',jsonb_build_object('revision',tests.log_for(:'pid')->'revision','required',false));
select tests.ev('advance',:'pid','{"revision":2,"taskId":"sketch","subtaskId":"draw","value":3}');
select tests.expect('an edit without proof is visible, not verified',tests.log_for(:'pid')#>'{receipts,0}' @> '{"version":0,"checks":[],"required":false}');
select tests.ev('submit_proof',:'pid','{"revision":3,"version":0,"proof":{"note":"I finished the third screen."}}');
select tests.as_actor(7);
select tests.expect('review queue excludes the submitter',jsonb_array_length(public.tracker_v1('work_log',jsonb_build_object('id',:'pid','review',true))->'receipts')=1);
select tests.ev('check_proof',:'pid','{"revision":3,"version":1,"decision":"confirm"}');
select tests.expect('review queue drops checked receipts',jsonb_array_length(public.tracker_v1('work_log',jsonb_build_object('id',:'pid','review',true))->'receipts')=0);
rollback;
