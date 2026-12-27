begin;
reset role;
select jsonb_build_object('document',tests.project_recipe(),'visibility','private','byline','Author') recipe \gset
select jsonb_build_object('format','purrgress.template/1','kind','project','language','vi','category','work',
 'name','Planning for a team','description','Check how much work fits.','fields',jsonb_build_array(),
 'plan',jsonb_set(tests.workflow(),'{tasks,0,status}','"todo"')) template \gset
select jsonb_build_object('format','purrgress.template/1','kind','bundle','language','vi','category','creative',
 'name','Print proof','description','Prepare the proof','fields',jsonb_build_array(),
 'procedure',jsonb_build_object('workflow',tests.workflow()#>'{tasks,1,workflow}','subtasks',tests.workflow()#>'{tasks,1,subtasks}')) bundle \gset
select jsonb_build_object('document',:'template'::jsonb,'visibility','private','byline','Guest editor') initial \gset
select jsonb_build_object('document',:'bundle'::jsonb,'visibility','public','byline','Editor') other \gset
set role anon;
select set_config('testing.uid','',false);
select tests.expect('originals load without an account',jsonb_array_length(public.purrgress_templates('list','{"scope":"originals"}')->'items')=7);
select tests.rejected('guest cannot publish',format('select public.purrgress_templates(''save'',%L)',:'initial'),'unauthorized');
select tests.rejected('guest cannot enumerate drafts',$$select public.purrgress_templates('list','{"scope":"mine"}')$$,'unauthorized');
select tests.rejected('no table access for guest','select * from tracker_internal.hub_templates','permission denied');
reset role;
set role authenticated;
select tests.as_actor(8);
select tests.rejected('unconfirmed cannot write public content',format('select public.purrgress_templates(''save'',%L)',:'other'),'unauthorized');
select tests.as_actor(6);
select tests.rejected('direct review access denied','select * from tracker_internal.hub_reviews','permission denied');
select tests.rejected('no forged author fields',format('select public.purrgress_templates(''save'',%L::jsonb||jsonb_build_object(''creator'',tests.uid(1)))',:'initial'),'invalid_request');
select tests.rejected('no pending progress in shared plan',format('select public.purrgress_templates(''save'',jsonb_set(%L,''{document,plan,tasks,0,status}'',''"done"''))',:'initial'),'invalid_template');
select tests.rejected('no unknown template data',format('select public.purrgress_templates(''save'',jsonb_set(%L,''{document,authToken}'',''"abc"''))',:'initial'),'invalid_template');
select tests.rejected('no circular procedure',format('select public.purrgress_templates(''save'',jsonb_set(%L,''{document,procedure,workflow,nodes,1,dependsOn}'',''["approve"]''))',:'other'),'workflow_cycle');
select tests.rejected('fail on orphaned placeholders',format('select public.purrgress_templates(''save'',jsonb_set(%L,''{document,procedure,workflow,title}'',''"{{client}}"''))',:'other'),'invalid_template');
select tests.rejected('fail on broken token syntax',format('select public.purrgress_templates(''save'',jsonb_set(%L,''{document,procedure,workflow,title}'',''"{{bad key}}"'') )',:'other'),'invalid_template');
select tests.rejected('fail on unused input',format('select public.purrgress_templates(''save'',jsonb_set(%L,''{document,fields}'',''[{"key":"unused","type":"text","label":"Name"}]''))',:'other'),'invalid_template');
select public.purrgress_templates('save',:'initial')->>'id' first_id \gset
select public.purrgress_templates('save',:'other')->>'id' bid \gset
select jsonb_build_object('id',:'first_id') one \gset
select jsonb_build_object('id',:'bid') two \gset
select jsonb_build_object('id',:'bid','stars',5,'message','Worked well','revision',1) review \gset
select tests.expect('author sees both',jsonb_array_length(public.purrgress_templates('list','{"scope":"mine"}')->'items')=2);
select public.purrgress_templates('save',:'recipe')->>'id' rid \gset
select tests.expect('a mixed project template with repeated slider targets survives an account round trip',
 public.purrgress_templates('get',jsonb_build_object('id',:'rid'))->'document'=(:'recipe'::jsonb->'document'));
select tests.expect('the draft is removable independently of the original workflow',
 public.purrgress_templates('remove',jsonb_build_object('id',:'rid','revision',1))->>'removed'='true');
select tests.rejected('cannot rate own work',format('select public.purrgress_templates(''rate'',%L)',:'review'),'own_template');
select tests.as_actor(2);
select tests.rejected('cannot read comments under a private template',format('select public.purrgress_templates(''reviews'',%L)',:'one'),'not_available');
select tests.rejected('private read by id fails',format('select public.purrgress_templates(''get'',%L)',:'one'),'not_available');
select tests.rejected('cannot replace another author',format('select public.purrgress_templates(''save'',%L::jsonb||%L::jsonb)',:'other',:'two'),'not_available');
select tests.rejected('cannot remove another author',format('select public.purrgress_templates(''remove'',%L)',:'two'),'not_available');
select tests.rejected('cannot rate before use',format('select public.purrgress_templates(''rate'',%L)',:'review'),'use_first');
select public.purrgress_templates('use',:'two');
select public.purrgress_templates('use',:'two');
select public.purrgress_templates('rate',:'review');
select tests.expect('a review can be edited',public.purrgress_templates('rate',jsonb_set(:'review','{stars}','4'))->>'ok'='true');
select tests.expect('uses and scores count once',public.purrgress_templates('get',:'two') @> '{"uses":1,"stars":[0,0,0,1,0],"myReview":{"stars":4}}');
select tests.expect('used list is per reader',public.purrgress_templates('list','{"scope":"used"}')#>>'{items,0,id}'=:'bid');
select tests.as_actor(6);
select tests.expect('link-only can be shared',public.purrgress_templates('save',:'initial'::jsonb||:'one'::jsonb||'{"revision":1,"visibility":"link"}') @> '{"revision":2,"visibility":"link"}');
select tests.rejected('stale publisher rejected',format('select public.purrgress_templates(''save'',%L::jsonb||%L::jsonb||''{"revision":1}'')',:'initial',:'one'),'stale');
reset role;
set role anon;
select set_config('testing.uid','',false);
select tests.expect('guest reads an unlisted link',public.purrgress_templates('get',:'one')->'document'=:'template'::jsonb);
select tests.expect('unlisted absent from search',jsonb_array_length(public.purrgress_templates('list','{"query":"Planning"}')->'items')=0);
select tests.expect('search returns public summaries only',(public.purrgress_templates('list','{"kind":"bundle","sort":"rating","query":"print"}')#>>'{items,0,id}')=:'bid'
 and not (public.purrgress_templates('list')#>'{items,0}') ? 'document');
select tests.expect('no private account details in responses',public.purrgress_templates('get',:'two')::text not like '%'||tests.uid(2)::text||'%' and public.purrgress_templates('get',:'two')::text not like '%@example.invalid%');
select tests.expect('ratings filter excludes other scores',public.purrgress_templates('reviews',:'two'::jsonb||'{"stars":3}')='{"reviews":[],"more":false}'::jsonb);
select tests.expect('ratings filter returns only comments without the template document',(public.purrgress_templates('reviews',:'two'::jsonb||'{"stars":4}')#>>'{reviews,0,message}')='Worked well'
 and not public.purrgress_templates('reviews',:'two') ? 'document');
select tests.rejected('invalid star filter',format('select public.purrgress_templates(''reviews'',%L::jsonb||''{"stars":0}'')',:'two'),'invalid_request');
select tests.expect('guest can see review',public.purrgress_templates('get',:'two')#>>'{reviews,0,message}'='Worked well');
reset role;
set role authenticated;
select tests.as_actor(2);
select public.purrgress_templates('unrate',:'two');
select tests.expect('rating can be withdrawn',public.purrgress_templates('get',:'two')->'stars'='[0,0,0,0,0]');
select public.purrgress_templates('flag',:'two'::jsonb||'{"reason":"spam"}');
select public.purrgress_templates('flag',:'two'::jsonb||'{"reason":"spam"}');
select tests.as_actor(3);
select public.purrgress_templates('flag',:'two'::jsonb||'{"reason":"unsafe"}');
select tests.expect('reports deduplicate by person',public.purrgress_templates('get',:'two')->>'held'='false');
select tests.as_actor(4);
select public.purrgress_templates('flag',:'two'::jsonb||'{"reason":"unsafe"}');
select tests.rejected('held content disappears',format('select public.purrgress_templates(''get'',%L)',:'two'),'not_available');
select tests.as_actor(6);
select tests.expect('owner can still manage held content',public.purrgress_templates('get',:'two')->>'held'='true');
select tests.expect('owner can remove',public.purrgress_templates('remove',:'two'::jsonb||'{"revision":1}')->>'removed'='true');
select tests.rejected('removed templates stop resolving',format('select public.purrgress_templates(''get'',%L)',:'two'),'not_available');
rollback;
