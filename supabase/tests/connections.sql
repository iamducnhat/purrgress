-- All data in this scenario is isolated from the other suites.
begin;
create function tests.code_info(k text,token text) returns jsonb language sql as $$
  select public.tracker_v1('inspect_code',jsonb_build_object('kind',k,'code',token))
$$;
create function tests.respond(k text,edge uuid) returns jsonb language sql as $$
  select public.tracker_v1('respond_connection',jsonb_build_object('action',k,'id',edge))
$$;
create function tests.ask(token text,who text) returns jsonb language sql as $$
  select public.tracker_v1('request_connection',jsonb_build_object('code',token,'name',who))
$$;
create function tests.link_invite(pid uuid,capability text,person text default null) returns jsonb language sql as $$
  select public.tracker_v1('invite_link',jsonb_build_object('id',pid,'role',capability,'person',person))
$$;
set local role authenticated;
select tests.as_actor(5);
select public.tracker_v1('overview')->>'personal' workspace \gset
select tests.seed(:'workspace',gen_random_uuid())->>'id' board \gset
select tests.rejected('contact metadata is private','select * from tracker_internal.contacts','permission denied');
select tests.rejected('contact cards are private','select * from tracker_internal.contact_cards','permission denied');
select tests.rejected('no calls to the private social handler',$$select tracker_internal.people('my_contacts','{}')$$,'permission denied');
select public.tracker_v1('profile','{"displayName":"Mai"}');
select public.tracker_v1('contact_card','{"action":"issue"}')->>'code' old_card \gset
select tests.rejected('own card cannot connect to self',format('select tests.code_info(''connect'',%L)',:'old_card'),'own_card');
select tests.rejected('a stale window cannot reset the QR',$$select public.tracker_v1('contact_card','{"action":"disable"}')$$,'stale_card');
select public.tracker_v1('contact_card',jsonb_build_object('action','issue','code',:'old_card'))->>'code' card \gset
select tests.expect('rotate creates a distinct valid personal code',:'card'~'^[0-9a-f]{64}$' and :'card'<>:'old_card');
select tests.rejected('no editor QR for an owner',format('select tests.link_invite(%L,''owner'')',:'board'),'invalid_invitation');
select tests.rejected('no assignment-free contributor link',format('select tests.link_invite(%L,''contributor'')',:'board'),'invalid_invitation');
select tests.link_invite(:'board','viewer')::text open_link \gset
select (:'open_link'::jsonb->>'code') token,(:'open_link'::jsonb->>'id') invitation \gset
select tests.expect('an open link does not appear as a public ticket in members',position(:'token' in public.tracker_v1('members',jsonb_build_object('id',:'board'))::text)=0);
select tests.invite(:'board',9,'viewer') email_link \gset
select tests.as_actor(8);
select tests.rejected('an unverified account cannot inspect private projects',format('select tests.code_info(''join'',%L)',:'token'),'unconfirmed');
select tests.as_actor(6);
select tests.rejected('wrong account cannot preview an email invitation',format('select tests.code_info(''join'',%L)',:'email_link'),'inactive_link');
select tests.rejected('personal codes cannot preview a project',format('select tests.code_info(''join'',%L)',:'card'),'inactive_link');
select tests.rejected('project codes cannot add a contact',format('select tests.code_info(''connect'',%L)',:'token'),'inactive_card');
select tests.rejected('old QR is invalid after rotation',format('select tests.code_info(''connect'',%L)',:'old_card'),'inactive_card');
select tests.expect('an inspection has only minimal contact details',tests.code_info('connect',:'card') @> '{"kind":"connect","name":"Mai","state":"new"}' and
  tests.code_info('connect',:'card')::text not like '%@%');
select tests.expect('project preview has only a name, sender and permissions',tests.code_info('join',:'token') @> '{"linkOnly":true,"sender":"Mai","role":"viewer"}'
  and not (tests.code_info('join',:'token') ?| array['plan','tasks','email','id']));
select tests.rejected('the preview alone grants no access',format('select tests.get(%L)',:'board'),'forbidden');
select tests.rejected('a row id is insufficient to accept a link',format('select public.tracker_v1(''accept'',jsonb_build_object(''invitation'',%L))',:'invitation'),'invalid_invitation');
select tests.rejected('a link cannot be declined by id',format('select public.tracker_v1(''decline'',jsonb_build_object(''invitation'',%L))',:'invitation'),'invalid_invitation');
select tests.expect('unclaimed links never reach the invitation list',not ((public.tracker_v1('inbox')->'invitations') @> jsonb_build_array(jsonb_build_object('id',:'invitation'))));
select tests.expect('one-time QR joins at the issued role even if caller sends another role',
  public.tracker_v1('join',jsonb_build_object('code',:'token','role','editor'))->>'role'='viewer');
select tests.rejected('viewer cannot create a link',format('select tests.link_invite(%L,''viewer'')',:'board'),'forbidden');
select public.tracker_v1('profile','{"displayName":"An"}');
select tests.rejected('the recipient changed since preview',format('select tests.ask(%L,''Wrong'')',:'card'),'stale_card');
select tests.ask(:'card','Mai')->>'id' edge \gset
select tests.expect('repeated scans keep one request',tests.ask(:'card','Mai')->>'id'=:'edge');
select tests.expect('sender sees sent state',tests.code_info('connect',:'card')->>'state'='sent');
select tests.rejected('requester cannot accept on someone else’s behalf',format('select tests.respond(''accept'',%L)',:'edge'),'contact_changed');
select tests.as_actor(7);
select tests.rejected('used project link stays used',format('select tests.join_code(%L)',:'token'),'invalid_invitation');
select tests.rejected('bystanders cannot accept a contact',format('select tests.respond(''accept'',%L)',:'edge'),'contact_changed');
select tests.as_actor(5);
select tests.expect('the bell lists the incoming request',public.tracker_v1('inbox')#>>'{connections,0,name}'='An');
select tests.expect('reading activity never accepts a request',public.tracker_v1('read_activity',jsonb_build_object('through',now()))#>>'{connections,0,state}'='received');
select tests.rejected('pending contact cannot be used to invite',format('select public.tracker_v1(''invite_contact'',jsonb_build_object(''id'',%L,''contact'',%L,''role'',''viewer''))',:'board',:'edge'),'contact_changed');
select tests.expect('contact accepted by recipient',tests.respond('accept',:'edge')#>>'{contacts,0,state}'='connected');
select tests.expect('accepted contact no longer appears as a request',jsonb_array_length(public.tracker_v1('inbox')->'connections')=0);
select tests.as_actor(6);
select tests.expect('sender gets one confirmation',public.tracker_v1('inbox')#>>'{connections,0,state}'='connected');
select tests.expect('one tap clears the confirmation',tests.respond('read',:'edge')#>>'{contacts,0,state}'='connected');
select tests.expect('read notification stays read',jsonb_array_length(public.tracker_v1('inbox')->'connections')=0);
select tests.as_actor(5);
select tests.remove(:'board',6);
select public.tracker_v1('invite_contact',jsonb_build_object('id',:'board','contact',:'edge','role','contributor','person','designer'))::text direct \gset
select tests.expect('the contact path issues no bearer code',not (:'direct'::jsonb?'code'));
select tests.expect('the project owner receives a name, not the contact email',
  public.tracker_v1('members',jsonb_build_object('id',:'board'))->'pending' @> '[{"recipient":"An","direct":true}]');
select tests.as_actor(6);
select tests.rejected('being a contact does not grant project access',format('select tests.get(%L)',:'board'),'forbidden');
select tests.expect('direct invitation appears in bell',public.tracker_v1('inbox')->'invitations' @> jsonb_build_array(jsonb_build_object('id',:'direct'::jsonb->>'id')));
select tests.expect('a contact consents separately to the project and role',
   public.tracker_v1('accept',jsonb_build_object('invitation',:'direct'::jsonb->>'id')) @> '{"role":"contributor","person":"designer"}');
select tests.respond('remove',:'edge');
select tests.expect('removing a contact does not silently evict project members',tests.get(:'board')->>'role'='contributor');
select tests.expect('a closed connection has a cooldown',tests.code_info('connect',:'card')->>'state'='paused');
select tests.as_actor(5);
select tests.expect('disabled personal QR returns no private token',public.tracker_v1('contact_card',jsonb_build_object('action','disable','code',:'card'))->>'code' is null);
select tests.link_invite(:'board','editor')::text revoke_me \gset
select public.tracker_v1('revoke',jsonb_build_object('id',:'board','invitation',:'revoke_me'::jsonb->>'id'));
select tests.as_actor(7);
select tests.rejected('a cancelled link cannot be redeemed',format('select tests.join_code(%L)',:'revoke_me'::jsonb->>'code'),'invalid_invitation');
select tests.rejected('disabled card no longer resolves',format('select tests.code_info(''connect'',%L)',:'card'),'inactive_card');
select tests.as_actor(9);
select tests.expect('targeted email links remain scoped',tests.code_info('join',:'email_link')->>'role'='viewer');
select tests.expect('an existing code works after the new flow',tests.join_code(:'email_link')='viewer');
rollback;
