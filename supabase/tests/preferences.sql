-- All identities and samples here exist only in the disposable test cluster.
begin;
reset role;
update tracker_internal.subscription_plans set seat_limit=9, project_limit=null;
select jsonb_build_object('userId',tests.uid(5)) me, jsonb_build_object('userId',tests.uid(7)) them,
 jsonb_build_object('userId',tests.uid(8)) waiting,
 jsonb_build_object('document',tests.project_recipe(),'visibility','public','byline','Fox') post \gset
set local role authenticated;
select tests.as_actor(8);
select tests.rejected('unconfirmed accounts do not load preferences',format('select public.tracker_v1(''preferences'',%L)',:'waiting'),'unauthorized');
select tests.as_actor(5);
select tests.rejected('account table is private','select * from tracker_internal.account_preferences','permission denied');
select tests.rejected('member view table is private','select * from tracker_internal.project_preferences','permission denied');
select tests.rejected('no direct author account access','select * from tracker_internal.hub_authors','permission denied');
select tests.rejected('private command has no direct grants',$$select tracker_internal.preferences('preferences','{}')$$,'permission denied');
select tests.rejected('a stale identity cannot read',format('select public.tracker_v1(''preferences'',%L)',:'them'),'unauthorized');
select tests.expect('new account inherits until saved',public.tracker_v1('preferences',:'me')#>'{account,values}'='{}');
select public.tracker_v1('overview')->>'personal' wid \gset
select tests.seed(:'wid',gen_random_uuid())->>'id' pid \gset
select tests.invite(:'pid',7,'viewer') code \gset
select (:'me'::jsonb||jsonb_build_object('projectId',:'pid')) here,( :'them'::jsonb||jsonb_build_object('projectId',:'pid')) there \gset
select (:'me'::jsonb||'{"scope":"account","revision":0,"values":{"language":"vi","theme":"white-pearl","mode":"system","layout":{"start":"eisenhower","compactSidebar":true,"gantt":false,"owner":"auto"}}}') defaults \gset
select tests.expect('save personal defaults',public.tracker_v1('save_preferences',:'defaults')#>>'{account,values,layout,start}'='eisenhower');
select tests.rejected('older device cannot clobber defaults',format('select public.tracker_v1(''save_preferences'',%L)',:'defaults'),'stale_preferences');
select (jsonb_set(:'defaults','{revision}','1')) next \gset
select tests.expect('sidebar is part of account defaults',public.tracker_v1('preferences',:'me')#>'{account,values,layout,compactSidebar}'='true');
select tests.rejected('only a boolean sidebar choice',format($q$select public.tracker_v1('save_preferences',jsonb_set(%L,'{values,layout,compactSidebar}','1'))$q$,:'next'),'invalid_preferences');
select tests.rejected('unknown theme denied',format($q$select public.tracker_v1('save_preferences',jsonb_set(%L,'{values,theme}','"other"'))$q$,:'next'),'invalid_preferences');
select tests.rejected('unknown language denied',format($q$select public.tracker_v1('save_preferences',jsonb_set(%L,'{values,language}','"x"'))$q$,:'next'),'invalid_preferences');
select tests.rejected('no storage changes in settings',format($q$select public.tracker_v1('save_preferences',jsonb_set(%L,'{values,layout,storage}','"account"'))$q$,:'next'),'invalid_preferences');
select tests.rejected('no hidden start mode',format($q$select public.tracker_v1('save_preferences',jsonb_set(%L,'{values,layout,eisenhower}','false'))$q$,:'next'),'invalid_preferences');
select tests.rejected('no string flags',format($q$select public.tracker_v1('save_preferences',jsonb_set(%L,'{values,layout,gantt}','"true"'))$q$,:'next'),'invalid_preferences');
select tests.rejected('no unrecognised top-level keys',format($q$select public.tracker_v1('save_preferences',jsonb_set(%L,'{values,right}','"admin"'))$q$,:'next'),'invalid_preferences');
select (:'here'::jsonb||'{"scope":"project","accountRevision":1,"revision":0,"values":{"layout":{"start":"gantt","gantt":true,"due":"show"}}}') custom \gset
select tests.rejected('language is a personal default',format($q$select public.tracker_v1('save_preferences',jsonb_set(%L,'{values,language}','"vi"'))$q$,:'custom'),'invalid_preferences');
select tests.expect('same board supports a different view',public.tracker_v1('save_preferences',:'custom')#>>'{project,values,layout,start}'='gantt');
select tests.expect('overrides leave global settings intact',public.tracker_v1('preferences',:'here')#>>'{account,values,theme}'='white-pearl');
select tests.as_actor(7);
select tests.rejected('non-member cannot load a board preference',format('select public.tracker_v1(''preferences'',%L)',:'there'),'forbidden');
select tests.rejected('session changed before write',format('select public.tracker_v1(''save_preferences'',%L)',:'custom'),'unauthorized');
select tests.join_code(:'code');
select tests.expect('viewers never see owner preferences',public.tracker_v1('preferences',:'there')#>'{project,values}'='{}');
select tests.expect('viewer may set a personal view',public.tracker_v1('save_preferences',:'there'::jsonb||'{"scope":"project","revision":0,"accountRevision":0,"values":{"layout":{"start":"io"}}}')#>>'{project,values,layout,start}'='io');
select tests.expect('another device reads the same settings',public.tracker_v1('preferences',:'there')#>>'{project,values,layout,start}'='io');
select tests.expect('personal view never edits a project',public.tracker_v1('get',jsonb_build_object('id',:'pid'))->>'revision'='1');
select tests.as_actor(5);
select tests.expect('owner keeps personal view',public.tracker_v1('preferences',:'here')#>>'{project,values,layout,start}'='gantt');
select tests.expect('a project can follow defaults again',public.tracker_v1('save_preferences',:'here'::jsonb||'{"scope":"project","revision":1,"accountRevision":1,"values":{}}')#>>'{project,revision}'='2');
select tests.rejected('old tab cannot revive a reset',format('select public.tracker_v1(''save_preferences'',%L)',:'custom'),'stale_preferences');
select tests.rejected('override cannot target outdated defaults',format($q$select public.tracker_v1('save_preferences',%L::jsonb||'{"scope":"project","revision":2,"accountRevision":0,"values":{}}')$q$,:'here'),'stale_preferences');
reset role;
delete from tracker_internal.project_memberships where project_id=:'pid' and user_id=tests.uid(7);
select tests.expect('removing membership drops its settings',not exists(select from tracker_internal.project_preferences where project_id=:'pid' and user_id=tests.uid(7)));
set local role authenticated;
select tests.as_actor(7);
select tests.rejected('former member loses view access',format('select public.tracker_v1(''preferences'',%L)',:'there'),'forbidden');
select tests.as_actor(5);
select (:'me'::jsonb||'{"scope":"author","revision":0,"values":{"name":"Mochi","bio":"I make paper books."}}') pen \gset
select tests.rejected('no login emails in public names',format($q$select public.tracker_v1('save_preferences',jsonb_set(%L,'{values,name}','"user@example.invalid"'))$q$,:'pen'),'invalid_author');
select tests.rejected('original identity is reserved',format($q$select public.tracker_v1('save_preferences',jsonb_set(%L,'{values,name}','"Purrgress"'))$q$,:'pen'),'invalid_author');
select public.tracker_v1('save_preferences',:'pen')#>>'{author,id}' aid \gset
select tests.expect('public key differs from account id',:'aid'<>tests.uid(5)::text);
select jsonb_build_object('id',:'aid') page \gset
select tests.rejected('no empty profile exposed',format('select public.purrgress_templates(''author'',%L)',:'page'),'not_available');
select tests.rejected('account switch blocks publication',format('select public.purrgress_templates(''save'',%L::jsonb||%L::jsonb)',:'post',:'them'),'unauthorized');
select tests.rejected('changed pen name requires fresh confirmation',format($q$select public.purrgress_templates('save',%L::jsonb||'{"authorRevision":0}')$q$,:'post'),'stale_preferences');
select public.purrgress_templates('save',:'post') firstpost \gset
select public.purrgress_templates('save',:'post')->>'id' second_id \gset
select public.purrgress_templates('save',jsonb_set(:'post','{visibility}','"link"')) hidden \gset
select public.purrgress_templates('save',jsonb_set(:'post','{visibility}','"private"'))->>'id' private_id \gset
select tests.expect('link-only templates remain unlinked',:'hidden'::jsonb->>'author' is null);
select tests.expect('identity is assigned by server',:'firstpost'::jsonb->>'author'=:'aid' and :'firstpost'::jsonb->>'byline'='Mochi');
select tests.expect('owner sees only public posts on their public page',jsonb_array_length(public.purrgress_templates('author',:'page')->'items')=2);
select tests.expect('all posts follow a rename',public.tracker_v1('save_preferences',jsonb_set(jsonb_set(:'pen','{revision}','1'),'{values,name}','"Inkwell"'))#>>'{author,id}'=:'aid');
select tests.expect('author search follows a rename',jsonb_array_length(public.purrgress_templates('list','{"scope":"public","query":"Inkwell"}')->'items')=2);
reset role;
update tracker_internal.hub_templates set held=true where id=:'second_id';
set local role anon;
select set_config('testing.uid','',true);
select public.purrgress_templates('author',:'page') public_page \gset
select tests.expect('guest sees only active posts', jsonb_array_length(:'public_page'::jsonb->'items')=1
   and :'public_page'::jsonb#>>'{items,0,byline}'='Inkwell'
   and :'public_page'::jsonb#>>'{items,0,id}'=(:'firstpost'::jsonb->>'id'));
select tests.expect('guest cannot correlate account or drafts',position(tests.uid(5)::text in :'public_page')=0
   and position(:'private_id' in :'public_page')=0 and position((:'hidden'::jsonb->>'id') in :'public_page')=0
   and position('@example.invalid' in :'public_page')=0 and not (:'public_page'::jsonb#>'{items,0}' ? 'document'));
select tests.rejected('author page cannot request private filters',format($q$select public.purrgress_templates('author',%L::jsonb||'{"scope":"mine"}')$q$,:'page'),'not_available');
select tests.rejected('no direct guest calls to internal helpers',$$select tracker_internal.author_page('{}',null)$$,'permission denied');
reset role;
set local role authenticated;
select tests.as_actor(5);
select public.purrgress_templates('save',:'post'::jsonb||jsonb_build_object('id',:'firstpost'::jsonb->>'id','revision',1,'visibility','private'));
select tests.rejected('page vanishes after last visible post is private',format('select public.purrgress_templates(''author'',%L)',:'page'),'not_available');
rollback;
