begin;
reset role;
select tests.expect('a variable can move within its sentence',tracker_internal.hub_same_shape('"Meet {{user}} on {{date}}"','"{{date}} gặp {{ user }}"',array['description'],'vi'));
select tests.expect('duplicate tokens cannot be replaced',not tracker_internal.hub_same_shape('"Meet {{user}} and {{user}}"','"Gặp {{ user }}"',array['description'],'vi'));
select tests.expect('defaults travel with a translated choice',tracker_internal.hub_same_shape('{"type":"choice","options":["Yes","No"],"default":"Yes"}','{"type":"choice","options":["Có","Không"],"default":"Có"}',array['fields','0'],'vi'));
select tests.expect('translation cannot swap selected answer',not tracker_internal.hub_same_shape('{"type":"choice","options":["Yes","No"],"default":"Yes"}','{"type":"choice","options":["Có","Không"],"default":"Không"}',array['fields','0'],'vi'));
select tests.expect('number defaults cannot change',not tracker_internal.hub_same_shape('{"type":"number","default":"33"}','{"type":"number","default":"60"}',array['fields','0'],'vi'));
select tests.expect('formula must remain identical',not tracker_internal.hub_same_shape('{"formula":"ceil(a/2)"}','{"formula":"a+1"}',array['fields','0'],'vi'));
select jsonb_build_object('format','purrgress.template/1','kind','project','language','vi','category','work',
 'name','Lên lịch','description','Lịch làm việc.','fields','[]'::jsonb,'plan',jsonb_set(tests.workflow(),'{tasks,0,status}','"todo"')) doc \gset
select jsonb_set(:'doc'::jsonb||'{"language":"fr","name":"Planifier la semaine","description":"Nouveau planning."}', '{plan,project,language}','"fr"') fr \gset
select jsonb_build_object('visibility','public','document',:'doc'::jsonb,'byline','Mai') src \gset
set role authenticated;
select tests.as_actor(6);
select public.purrgress_templates('save',:'src')->>'id' tid \gset
select jsonb_build_object('id',:'tid') k \gset
select jsonb_build_object('id',:'tid','revision',1,'serial',0) ver \gset
select jsonb_build_object('language','fr','credit','Camille','document',:'fr'::jsonb) lang \gset
select tests.as_actor(2);
select tests.rejected('translation off by default',format($q$select public.purrgress_templates('propose',%L::jsonb||%L::jsonb)$q$,:'ver',:'lang'),'not_available');
select tests.rejected('only author can open translations',format($q$select public.purrgress_templates('translation_mode',%L::jsonb||'{"accepting":true}')$q$,:'ver'),'not_available');
select tests.as_actor(6);
select public.purrgress_templates('translation_mode',:'ver'::jsonb||'{"accepting":true}');
select tests.as_actor(2);
select tests.expect('read languages after owner opted in',public.purrgress_templates('translation_desk',:'k')@>'{"revision":1,"serial":1,"accepting":true,"entries":[],"history":[]}');
select (:'ver'::jsonb||:'lang'::jsonb||'{"serial":1}') form \gset
select tests.rejected('contributors cannot change numeric estimates',format($q$select public.purrgress_templates('propose',jsonb_set(%L,'{document,plan,tasks,0,effortMinutes}','119'))$q$,:'form'),'invalid_translation');
select tests.rejected('no email in credits',format($q$select public.purrgress_templates('propose',jsonb_set(%L,'{credit}','"me@example.test"'))$q$,:'form'),'invalid_request');
select tests.rejected('no forged keys',format($q$select public.purrgress_templates('propose',%L::jsonb||'{"published":true}')$q$,:'form'),'invalid_request');
select public.purrgress_templates('propose',:'form')->>'edition' eid \gset
select (:'k'::jsonb||jsonb_build_object('edition',:'eid')) chosen \gset
select (:'chosen'::jsonb||'{"revision":1,"serial":2}') review \gset
select tests.rejected('translator cannot self-approve',format($q$select public.purrgress_templates('approve',%L)$q$,:'review'),'not_available');
select tests.rejected('concurrent submissions do not overwrite',format($q$select public.purrgress_templates('propose',%L)$q$,:'form'),'stale');
select tests.expect('contributor sees own draft',public.purrgress_templates('translation',:'chosen')@>'{"mine":true,"published":false}');
select tests.as_actor(3);
select tests.expect('another contributor sees no draft',public.purrgress_templates('translation_desk',:'k')#>>'{entries}'='[]');
select tests.rejected('pending edition is private',format($q$select public.purrgress_templates('translation',%L)$q$,:'chosen'),'not_available');
select tests.rejected('unrelated withdrawal rejected',format($q$select public.purrgress_templates('withdraw',%L)$q$,:'review'),'not_available');
select tests.rejected('no direct table access','select * from tracker_internal.hub_editions','permission denied');
select tests.as_actor(6);
select tests.expect('only owner sees pending count',public.purrgress_templates('get',:'k')@>'{"pending":1,"languages":[]}');
select tests.expect('owner can read complete source and edited text',public.purrgress_templates('translation',:'chosen')->'document'=:'fr'::jsonb);
select public.purrgress_templates('approve',:'review');
select tests.rejected('stale review is rejected',format($q$select public.purrgress_templates('withdraw',%L)$q$,:'review'),'stale');
reset role;
set role anon;
select set_config('testing.uid','',false);
select tests.expect('guest can read approved translation',public.purrgress_templates('translation',:'chosen')->'document'=:'fr'::jsonb);
select tests.expect('approved title is searchable in target language',public.purrgress_templates('list','{"language":"fr","query":"nouveau plann"}')#>>'{items,0,id}'=:'tid');
select tests.expect('credit only, no account key',public.purrgress_templates('get',:'k')#>>'{languages,0,credit}'='Camille' and public.purrgress_templates('translation',:'chosen')::text not like '%'||tests.uid(2)::text||'%');
select tests.rejected('guest cannot list submissions',format($q$select public.purrgress_templates('translation_desk',%L)$q$,:'k'),'unauthorized');
reset role;
set role authenticated;
select tests.as_actor(2);
select public.purrgress_templates('use',:'k'::jsonb||'{"revision":1}');
select tests.as_actor(6);
select public.purrgress_templates('save',(:'src'::jsonb||:'k'::jsonb||'{"revision":1}'));
select tests.expect('owner can recover past version',public.purrgress_templates('edition_source',:'k'::jsonb||'{"source":1}')->'document'=:'doc'::jsonb);
select tests.as_actor(3);
select tests.rejected('no access to archive',format($q$select public.purrgress_templates('edition_source',%L::jsonb||'{"source":1}')$q$,:'k'),'not_available');
select tests.rejected('out-of-date translations hidden',format($q$select public.purrgress_templates('translation',%L)$q$,:'chosen'),'not_available');
select tests.expect('search cannot reveal old translations',public.purrgress_templates('list','{"query":"nouveau plann"}')#>>'{items}'='[]');
select tests.as_actor(2);
select tests.expect('past use and new version are distinct',public.purrgress_templates('get',:'k')@>'{"followed":1,"revision":2,"languages":[]}');
select tests.expect('a translator can bring forward their own copy',public.purrgress_templates('translation',:'chosen')->'source'=:'doc'::jsonb);
select tests.rejected('using stale version cannot hide new one',format($q$select public.purrgress_templates('use',%L::jsonb||'{"revision":1}')$q$,:'k'),'stale');
select public.purrgress_templates('withdraw',:'review'::jsonb||'{"revision":2,"serial":3}');
select tests.as_actor(6);
select public.purrgress_templates('propose',:'form'::jsonb||'{"revision":2,"serial":4}');
select tests.expect('owner can publish own translation',public.purrgress_templates('get',:'k')#>>'{languages,0,language}'='fr');
select public.purrgress_templates('save',:'src'::jsonb||:'k'::jsonb||'{"revision":2,"visibility":"private"}');
select tests.as_actor(2);
select tests.rejected('saving as private hides the entire translation desk',format($q$select public.purrgress_templates('translation_desk',%L)$q$,:'k'),'not_available');
reset role;
rollback;
