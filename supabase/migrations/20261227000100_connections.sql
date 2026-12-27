-- 0.12 • Project links, contact cards and consent.

begin;

set local search_path = pg_catalog;

-- Contact requests and project access have separate lifetimes. A personal QR
-- only identifies a possible recipient. Both parties must agree to connect.
create table tracker_internal.contact_cards (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  code text not null unique check (code ~ '^[0-9a-f]{64}$'),
  changed_at timestamptz not null default clock_timestamp()
);
create table tracker_internal.contacts (
  id uuid primary key default gen_random_uuid(),
  sender uuid not null references auth.users(id) on delete cascade,
  recipient uuid not null references auth.users(id) on delete cascade,
  state text not null check (state in ('pending','connected','closed')),
  changed_at timestamptz not null default clock_timestamp(),
  read_at timestamptz,
  check (sender <> recipient)
);
create unique index contact_pair on tracker_internal.contacts(least(sender,recipient),greatest(sender,recipient));
create index contact_sent on tracker_internal.contacts(sender,state,changed_at desc);
create index contact_incoming on tracker_internal.contacts(recipient,state,changed_at desc);
create table tracker_internal.contact_usage (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  used int not null,
  started timestamptz not null default clock_timestamp()
);
alter table tracker_internal.contact_cards enable row level security;
alter table tracker_internal.contacts enable row level security;
alter table tracker_internal.contact_usage enable row level security;
revoke all on tracker_internal.contact_cards,tracker_internal.contacts,tracker_internal.contact_usage from public,anon,authenticated;

-- Email and role pairing continue to work for older clients. A bearer link
-- requires its full secret even if somebody knows the invitation row ID.
alter table tracker_internal.project_invitations
  add column link_only boolean not null default false,
  add column direct_user uuid references auth.users(id) on delete cascade,
  add constraint one_channel check (num_nonnulls(pair_user,direct_user,nullif(link_only,false))<=1);
create index direct_pending on tracker_internal.project_invitations(direct_user,expires_at)
  where direct_user is not null and accepted_at is null and revoked_at is null;

create function tracker_internal.contact_name(who uuid) returns text
language sql stable set search_path='' as $$
  select coalesce((select nullif(display_name,'Member') from tracker_internal.profiles where id=who),'Member')
$$;

create function tracker_internal.contact_list(bell boolean) returns jsonb
language sql stable set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',c.id,
    'name',tracker_internal.contact_name(case when c.sender=auth.uid() then c.recipient else c.sender end),
    'state',case when c.state='connected' then 'connected' when c.sender=auth.uid() then 'sent' else 'received' end,
    'at',c.changed_at
  ) order by c.changed_at desc,c.id),'[]'::jsonb)
  from tracker_internal.contacts c where auth.uid() in (c.sender,c.recipient) and
    ((c.state='pending' and c.changed_at>now()-interval '7 days' and (not bell or c.recipient=auth.uid()))
      or (c.state='connected' and (not bell or (c.sender=auth.uid() and c.read_at is null))))
$$;

create function tracker_internal.people(op text,body jsonb) returns jsonb
language plpgsql set search_path='' as $$
declare
  actor uuid:=auth.uid(); other_id uuid; own_name text; other_name text;
  token text:=body->>'code'; pair tracker_internal.contacts; item jsonb; cap int;
  confirmed_hash bytea; view_state text;
begin
  select sha256(convert_to(lower(btrim(u.email)),'UTF8')) into confirmed_hash from auth.users u
    where u.id=actor and u.email_confirmed_at is not null;
  if confirmed_hash is null then raise exception 'unconfirmed'; end if;
  if op='inspect_code' and body->>'kind'='join' then
    if token is null or token !~ '^[a-f0-9]{64}$' then raise exception 'inactive_link'; end if;
    select jsonb_build_object('kind','join','name',p.plan#>>'{project,name}',
      'sender',tracker_internal.contact_name(i.invited_by),'role',i.role,'linkOnly',i.link_only,
      'person',a.display_name,'title',a.role_label,'expiresAt',i.expires_at)
      into item from tracker_internal.project_invitations i
      join tracker_internal.projects p on p.id=i.project_id
      left join tracker_internal.project_people a on a.project_id=p.id and a.person_id=i.person_id
      where i.token_hash=sha256(convert_to(token,'UTF8')) and i.pair_user is null
        and (i.link_only or i.direct_user=actor or (i.direct_user is null and i.email_hash=confirmed_hash))
        and i.accepted_at is null and i.revoked_at is null and i.expires_at>clock_timestamp()
        and p.archived_at is null and (i.person_id is null or a.person_id is not null)
        and (tracker_internal.access_for(p.id)).role is null;
    if item is null then raise exception 'inactive_link'; end if;
    return item;
  end if;

  if op='my_contacts' then
    return jsonb_build_object('code',(select code from tracker_internal.contact_cards where owner_id=actor),
      'contacts',tracker_internal.contact_list(false));
  elsif op='contact_card' then
    -- Reject a stale tab replacing or revoking a different QR.
    perform pg_advisory_xact_lock(hashtextextended(actor::text,201));
    if (select code from tracker_internal.contact_cards where owner_id=actor) is distinct from token then
      raise exception 'stale_card';
    end if;
    if body->>'action'='disable' then
      delete from tracker_internal.contact_cards where owner_id=actor;
    elsif body->>'action'='issue' then
      if tracker_internal.contact_name(actor)='Member' then raise exception 'name_required'; end if;
      insert into tracker_internal.contact_cards(owner_id,code)
        values(actor,replace(gen_random_uuid()::text||gen_random_uuid()::text,'-',''))
        on conflict(owner_id) do update set code=excluded.code,changed_at=clock_timestamp();
    else raise exception 'invalid_request'; end if;
  elsif op='request_connection' or (op='inspect_code' and body->>'kind'='connect') then
    if token is null or token !~ '^[a-f0-9]{64}$' then raise exception 'inactive_card'; end if;
    select owner_id into other_id from tracker_internal.contact_cards where code=token for share;
    if other_id is null then raise exception 'inactive_card'; end if;
    if other_id=actor then raise exception 'own_card'; end if;
    other_name:=tracker_internal.contact_name(other_id);
    if other_name='Member' then raise exception 'inactive_card'; end if;
    if op='request_connection' then
      own_name:=tracker_internal.contact_name(actor);
      if own_name='Member' then raise exception 'name_required'; end if;
      perform pg_advisory_xact_lock(hashtextextended(least(actor,other_id)::text,202));
      perform pg_advisory_xact_lock(hashtextextended(greatest(actor,other_id)::text,202));
    end if;
    select * into pair from tracker_internal.contacts c where
      least(c.sender,c.recipient)=least(actor,other_id) and greatest(c.sender,c.recipient)=greatest(actor,other_id)
      for update;
    view_state:=case
      when pair.state='connected' then 'connected'
      when pair.state='pending' and pair.changed_at>now()-interval '7 days' then
        case when pair.sender=actor then 'sent' else 'received' end
      when pair.state='closed' and pair.changed_at>now()-interval '24 hours' then 'paused'
      else 'new' end;
    if op='inspect_code' or view_state<>'new' then
      return jsonb_build_object('kind','connect','name',other_name,'state',view_state,
        'id',case when view_state in ('sent','connected','received') then pair.id end);
    end if;
    if body->>'name' is distinct from other_name then raise exception 'stale_card'; end if;
    if (select count(*) from tracker_internal.contacts where recipient=other_id and state='pending'
         and changed_at>now()-interval '7 days')>=100 then raise exception 'contact_limit'; end if;
    insert into tracker_internal.contact_usage(owner_id,used) values(actor,1)
      on conflict(owner_id) do update set
        used=case when contact_usage.started<now()-interval '24 hours' then 1 else contact_usage.used+1 end,
        started=case when contact_usage.started<now()-interval '24 hours' then clock_timestamp() else contact_usage.started end
      returning used into cap;
    if cap>20 then raise exception 'contact_limit'; end if;
    if pair.id is not null then delete from tracker_internal.contacts where id=pair.id; end if;
    insert into tracker_internal.contacts(sender,recipient,state) values(actor,other_id,'pending') returning * into pair;
    return jsonb_build_object('kind','connect','id',pair.id,'name',other_name,'state','sent');
  elsif op='respond_connection' then
    select * into pair from tracker_internal.contacts c
      where c.id=(body->>'id')::uuid and actor in (c.sender,c.recipient) for update;
    if not found then raise exception 'contact_changed'; end if;
    if pair.state='pending' and pair.changed_at>clock_timestamp()-interval '7 days'
        and actor=pair.recipient and body->>'action'='accept' then
      update tracker_internal.contacts set state='connected',changed_at=clock_timestamp(),read_at=null where id=pair.id;
    elsif pair.state='connected' and actor=pair.sender and body->>'action'='read' then
      update tracker_internal.contacts set read_at=clock_timestamp() where id=pair.id;
    elsif (pair.state='pending' and ((actor=pair.sender and body->>'action'='withdraw') or
        (actor=pair.recipient and body->>'action'='decline'))) or (pair.state='connected' and body->>'action'='remove') then
      if pair.state='connected' then
        update tracker_internal.project_invitations i set revoked_at=clock_timestamp()
          where (i.invited_by,i.direct_user) in ((pair.sender,pair.recipient),(pair.recipient,pair.sender))
            and i.revoked_at is null and i.accepted_at is null;
      end if;
      update tracker_internal.contacts set state='closed',changed_at=clock_timestamp(),read_at=null where id=pair.id;
    else raise exception 'contact_changed'; end if;
  else raise exception 'invalid_request';
  end if;
  return jsonb_build_object('code',(select code from tracker_internal.contact_cards where owner_id=actor),
    'contacts',tracker_internal.contact_list(false));
end $$;
revoke all on function tracker_internal.contact_name(uuid),tracker_internal.contact_list(boolean),
  tracker_internal.people(text,jsonb) from public,anon,authenticated;

-- Lock a project before changing invitations or bindings. Joining by code and
-- accepting via the bell consume the same row and the same seat allocation.
create or replace function tracker_internal.sharing(op text, body jsonb) returns jsonb
language plpgsql set search_path='' as $$
declare
  actor uuid:=auth.uid(); pid uuid; target tracker_internal.projects; invitation tracker_internal.project_invitations;
  token text; digest_email bytea; target_email text; requested text:=body->>'role'; person text:=nullif(body->>'person','');
  seat_limit int; removed uuid; notice jsonb:='{}'; counterpart uuid; inv uuid; project_owner uuid;
  responding boolean:=op in ('join','accept','decline'); binding tracker_internal.project_memberships;
  label text; recipient text;
  via_link boolean:=op='invite_link'; via_friend boolean:=op='invite_contact'; friend uuid;
begin
  if via_link or via_friend then op:='invite'; end if;
  if responding then
    select sha256(convert_to(lower(btrim(u.email)),'UTF8')) into digest_email
      from auth.users u where u.id=actor and u.email_confirmed_at is not null;
    if digest_email is null then raise exception 'invalid_invitation'; end if;
    if op='join' then
      token:=body->>'code';
      if token is null or token !~ '^[a-f0-9]{64}$' then raise exception 'invalid_invitation'; end if;
      select i.id into inv from tracker_internal.project_invitations i where i.pair_user is null
        and i.token_hash=sha256(convert_to(token,'UTF8'))
        and (i.link_only or i.direct_user=actor or (i.direct_user is null and i.email_hash=digest_email));
    else inv:=(body->>'invitation')::uuid;
    end if;
    select i.project_id into pid from tracker_internal.project_invitations i where i.id=inv
      and ((i.pair_user is null and i.direct_user is null and not i.link_only and i.email_hash=digest_email)
        or i.pair_user=actor or i.direct_user=actor
        or (op='join' and i.link_only and i.token_hash=sha256(convert_to(token,'UTF8'))))
      and i.accepted_at is null and i.revoked_at is null and i.expires_at>clock_timestamp();
    if pid is null then raise exception 'invalid_invitation'; end if;
  else
    pid:=(body->>'id')::uuid;
    if (tracker_internal.access_for(pid)).role is null then raise exception 'forbidden'; end if;
  end if;
  select * into target from tracker_internal.projects where id=pid for update;
  if not found then raise exception 'forbidden'; end if;
  select m.user_id into project_owner from tracker_internal.project_memberships m where m.project_id=pid and m.role='owner';
  if not responding and actor is distinct from project_owner and not
    (op='unpair' and actor is not distinct from (body->>'userId')::uuid) then raise exception 'forbidden'; end if;
  if target.archived_at is not null and op in ('invite','join','pair','accept') then raise exception 'archived'; end if;
  if op='members' then
    return jsonb_build_object(
      'members',coalesce((select jsonb_agg(jsonb_build_object('userId',m.user_id,'role',m.role,'person',m.person_id,
        'name',case when m.user_id=actor then 'Bạn' else coalesce(nullif(p.display_name,'Member'),left(split_part(u.email,'@',1),32),'Thành viên') end)
        order by m.joined_at) from tracker_internal.project_memberships m
        left join tracker_internal.profiles p on p.id=m.user_id left join auth.users u on u.id=m.user_id where m.project_id=pid),'[]'),
      'pending',coalesce((select jsonb_agg(jsonb_build_object('id',i.id,'recipient',i.recipient,'role',i.role,
        'person',i.person_id,'pairUser',i.pair_user,'expiresAt',i.expires_at,'linkOnly',i.link_only,'direct',i.direct_user is not null)
        order by i.expires_at) from tracker_internal.project_invitations i where i.project_id=pid
        and i.expires_at>clock_timestamp() and i.accepted_at is null and i.revoked_at is null),'[]')
    );
  elsif op in ('invite','pair') then
    if op='pair' then
      counterpart:=(body->>'userId')::uuid;
      select * into binding from tracker_internal.project_memberships m where m.project_id=pid and m.user_id=counterpart;
      if not found or person is null then raise exception 'invalid_person'; end if;
      if binding.person_id is not null then raise exception 'linked_person'; end if;
      requested:=binding.role;
      select lower(btrim(u.email)) into target_email from auth.users u where u.id=counterpart;
    else
      if via_friend then
        select case when c.sender=actor then c.recipient else c.sender end into friend
          from tracker_internal.contacts c where c.id=(body->>'contact')::uuid and c.state='connected'
            and actor in (c.sender,c.recipient) for share;
        if friend is null then raise exception 'contact_changed'; end if;
        select lower(btrim(u.email)) into target_email from auth.users u where u.id=friend and u.email_confirmed_at is not null;
      elsif not via_link then target_email:=lower(btrim(body->>'email')); end if;
      if requested is null or requested not in ('viewer','editor','contributor') or
        (requested='contributor' and person is null) then raise exception 'invalid_invitation'; end if;
      if exists(select from tracker_internal.project_memberships m join auth.users u on m.user_id=u.id
        where m.project_id=pid and lower(btrim(u.email))=target_email) then raise exception 'already_member'; end if;
    end if;
    if not via_link and (target_email is null or length(target_email)>254 or target_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$')
      then raise exception 'invalid_invitation'; end if;
    if person is not null and not exists(select 1 from tracker_internal.project_people a where a.project_id=pid and a.person_id=person)
       then raise exception 'invalid_person'; end if;
    if person is not null and exists(select 1 from tracker_internal.project_memberships m where m.project_id=pid and m.person_id=person)
       then raise exception 'linked_person'; end if;
    digest_email:=case when via_link then sha256(convert_to(gen_random_uuid()::text,'UTF8'))
      else sha256(convert_to(target_email,'UTF8')) end;
    update tracker_internal.project_invitations i set revoked_at=now()
     where i.project_id=pid and (i.email_hash=digest_email or i.person_id=person or i.pair_user=counterpart or i.direct_user=friend)
       and i.revoked_at is null and i.accepted_at is null;
    if counterpart=actor then
      update tracker_internal.project_memberships set person_id=person where project_id=pid and user_id=actor;
      notice:=jsonb_build_object('linked',true);
    else
      if (select count(*) from tracker_internal.project_invitations i where i.project_id=pid and i.accepted_at is null
        and i.revoked_at is null and i.expires_at>now())>=200 then raise exception 'invite_limit'; end if;
      token:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
      recipient:=case when via_link then 'Link' when via_friend then tracker_internal.contact_name(friend)
        when counterpart is null then left(split_part(target_email,'@',1),2)||'…@'||split_part(target_email,'@',2)
        else coalesce((select nullif(display_name,'Member') from tracker_internal.profiles where id=counterpart),
          left(split_part(target_email,'@',1),32)) end;
      insert into tracker_internal.project_invitations(workspace_id,project_id,email_hash,recipient,token_hash,role,person_id,invited_by,expires_at,pair_user,link_only,direct_user)
      values(target.workspace_id,pid,digest_email,recipient,sha256(convert_to(token,'UTF8')),requested,person,actor,clock_timestamp()+interval '48 hours',counterpart,via_link,friend)
      returning * into invitation;
      notice:=jsonb_build_object('id',invitation.id,'expiresAt',invitation.expires_at);
      if op='invite' and not via_friend then notice:=notice||jsonb_build_object('code',token); end if;
    end if;
  elsif responding then
    select * into invitation from tracker_internal.project_invitations i
      where i.id=inv and i.project_id=pid and ((i.pair_user is null and i.direct_user is null and not i.link_only and i.email_hash=digest_email)
        or i.pair_user=actor or i.direct_user=actor
        or (op='join' and i.link_only and i.token_hash=sha256(convert_to(token,'UTF8'))))
      and i.accepted_at is null and i.revoked_at is null and i.expires_at>clock_timestamp() for update;
    if not found then raise exception 'invalid_invitation'; end if;
    if op='join' and body ? 'expectedName' and body->>'expectedName' is distinct from target.plan#>>'{project,name}' then
      raise exception 'changed_invite';
    end if;
    if invitation.person_id is not null then
      select a.display_name||' · '||a.role_label into label from tracker_internal.project_people a
        where a.project_id=pid and a.person_id=invitation.person_id;
      if label is null then raise exception 'invalid_person'; end if;
    end if;
    if op='decline' then
      update tracker_internal.project_invitations set revoked_at=clock_timestamp() where id=inv;
      -- Declining a cold invitation must not disclose an account ID or profile.
      insert into tracker_internal.activity(project_id,recipient,kind,subject,summary)
        values(pid,project_owner,'declined',invitation.recipient,label);
    else
      if invitation.person_id is not null and exists(select from tracker_internal.project_memberships m
        where m.project_id=pid and m.person_id=invitation.person_id) then raise exception 'linked_person'; end if;
      if invitation.pair_user is not null then
        update tracker_internal.project_memberships set person_id=invitation.person_id
          where project_id=pid and user_id=actor and person_id is null and role=invitation.role;
        if not found then raise exception 'invalid_invitation'; end if;
      else
        if (tracker_internal.access_for(pid)).role is not null then raise exception 'invalid_invitation'; end if;
        perform 1 from tracker_internal.workspaces w where w.id=target.workspace_id for update;
        if not exists(select 1 from tracker_internal.workspace_memberships w where w.workspace_id=target.workspace_id and w.user_id=actor) then
          seat_limit:=(tracker_internal.limits(target.workspace_id)).seat_limit;
          if seat_limit is not null and (select count(*) from tracker_internal.workspace_memberships w
             where w.workspace_id=target.workspace_id)>=seat_limit then raise exception 'seat_limit'; end if;
          insert into tracker_internal.workspace_memberships(workspace_id,user_id,role,via_invite)
           values(target.workspace_id,actor,'member',true);
        end if;
        insert into tracker_internal.project_memberships(workspace_id,project_id,user_id,role,person_id)
          values(target.workspace_id,pid,actor,invitation.role,invitation.person_id);
      end if;
      update tracker_internal.project_invitations set accepted_at=clock_timestamp() where id=inv;
      perform tracker_internal.post_activity(pid,project_owner,case when invitation.person_id is null then 'joined' else 'paired' end,label);
      notice:=tracker_internal.get_project(pid);
    end if;
  elsif op='unpair' then
    counterpart:=(body->>'userId')::uuid;
    select * into binding from tracker_internal.project_memberships m where m.project_id=pid and m.user_id=counterpart;
    if not found or binding.person_id is null or binding.person_id is distinct from person then raise exception 'invalid_person'; end if;
    select a.display_name||' · '||a.role_label into label from tracker_internal.project_people a
      where a.project_id=pid and a.person_id=binding.person_id;
    update tracker_internal.project_memberships set person_id=null,role=case when role='contributor' then 'viewer' else role end
     where project_id=pid and user_id=counterpart;
    perform tracker_internal.post_activity(pid,case when actor=project_owner then counterpart else project_owner end,'unpaired',label);
  elsif op='revoke' then
    update tracker_internal.project_invitations set revoked_at=clock_timestamp()
      where id=(body->>'invitation')::uuid and project_id=pid and revoked_at is null and accepted_at is null;
    if not found then raise exception 'invalid_invitation'; end if;
  elsif op='remove' then
    removed:=(body->>'userId')::uuid;
    perform 1 from tracker_internal.workspaces w where w.id=target.workspace_id for update;
    update tracker_internal.project_invitations set revoked_at=clock_timestamp()
      where project_id=pid and pair_user=removed and accepted_at is null and revoked_at is null;
    delete from tracker_internal.project_memberships where project_id=pid and user_id=removed and role<>'owner';
    if not found then raise exception 'forbidden'; end if;
    delete from tracker_internal.workspace_memberships w where w.workspace_id=target.workspace_id
      and w.user_id=removed and w.via_invite and not exists(select 1 from tracker_internal.project_memberships m
        where m.workspace_id=w.workspace_id and m.user_id=w.user_id);
  else raise exception 'invalid_request';
  end if;
  insert into tracker_internal.audit_events(project_id,actor_id,action,revision) values(pid,actor,op,target.revision);
  return notice;
end $$;

-- Invitations are read directly from their source. A cancelled, expired or
-- accepted invitation cannot turn into a stale action in another user's inbox.
create or replace function tracker_internal.inbox(op text, body jsonb) returns jsonb
language plpgsql set search_path='' as $$
declare
  current_actor uuid:=auth.uid(); hash_email bytea; invites jsonb; feed jsonb; unread int;
  lim int:=greatest(20,least(100,coalesce((body->>'limit')::int,30)));
  watermark timestamptz:=clock_timestamp();
  cursor_time timestamptz:=(body->>'beforeAt')::timestamptz;
  cursor_id uuid:=(body->>'beforeId')::uuid;
  only_new boolean:=coalesce((body->>'unreadOnly')::boolean,false);
begin
  if (cursor_time is null)<>(cursor_id is null) then raise exception 'invalid_request'; end if;
  if op='read_activity' then
    if body ? 'event' then
      update tracker_internal.activity set read_at=watermark
        where recipient=current_actor and id=(body->>'event')::uuid and read_at is null;
    elsif body ? 'through' then
      update tracker_internal.contacts set read_at=watermark
        where sender=current_actor and state='connected' and read_at is null
          and changed_at<=least(watermark,(body->>'through')::timestamptz);
      update tracker_internal.activity set read_at=watermark
        where recipient=current_actor and read_at is null and created_at<=least(watermark,(body->>'through')::timestamptz);
    else raise exception 'invalid_request'; end if;
  end if;
  select sha256(convert_to(lower(btrim(u.email)),'UTF8')) into hash_email from auth.users u
    where u.id=current_actor and u.email_confirmed_at is not null;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',v.id,'project',v.project_name,'role',v.role,'person',v.person_name,'title',v.position,
    'pair',v.pair_user is not null,'sender',v.sender,'expiresAt',v.expires_at) order by v.created_at desc),'[]')
  into invites from (
    select i.id,i.role,i.pair_user,i.expires_at,i.created_at,p.plan#>>'{project,name}' project_name,
      ident.j->>'name' person_name,ident.j->>'role' position,
      coalesce(nullif(pr.display_name,'Member'),nullif(left(split_part(u.email,'@',1),32),''),'Chủ dự án') sender
    from tracker_internal.project_invitations i join tracker_internal.projects p on p.id=i.project_id
      join auth.users u on u.id=i.invited_by left join tracker_internal.profiles pr on pr.id=i.invited_by
      left join lateral (select j from jsonb_array_elements(p.plan->'people') j where j->>'id'=i.person_id limit 1) ident on true
    where hash_email is not null and ((not i.link_only and i.direct_user is null and i.pair_user is null and i.email_hash=hash_email)
        or i.pair_user=current_actor or i.direct_user=current_actor)
      and i.revoked_at is null and i.accepted_at is null and i.expires_at>watermark and p.archived_at is null
      and (i.person_id is null or ident.j is not null)
    order by i.created_at desc limit 100
  ) v;
  select count(*) into unread from tracker_internal.activity where recipient=current_actor and read_at is null;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',a.id,'projectId',a.project_id,'project',p.plan#>>'{project,name}','kind',a.kind,'at',a.created_at,
    'subject',a.subject,'detail',a.summary,'read',a.read_at is not null,'taskId',a.task_id,
    'author',case when a.actor is null then null else
      coalesce(nullif(pr.display_name,'Member'),nullif(left(split_part(u.email,'@',1),32),''),'Thành viên') end)
    order by a.created_at desc,a.id desc),'[]') into feed
  from (select * from tracker_internal.activity n where n.recipient=current_actor
    and (not only_new or n.read_at is null)
    and (cursor_time is null or (n.created_at,n.id)<(cursor_time,cursor_id))
    order by n.created_at desc,n.id desc limit lim+1) a
    join tracker_internal.projects p on p.id=a.project_id
    join tracker_internal.project_memberships m on m.project_id=a.project_id and m.user_id=current_actor
    left join tracker_internal.profiles pr on pr.id=a.actor left join auth.users u on u.id=a.actor;
  return jsonb_build_object('connections',tracker_internal.contact_list(true),'invitations',invites,'events',feed-lim,'more',jsonb_array_length(feed)>lim,
      'unread',unread,'through',watermark);
end $$;

create or replace function tracker_internal.handle(op text, body jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid();
begin
  if actor is null or not exists(select 1 from auth.users where id=actor) then raise exception 'unauthorized'; end if;
  if jsonb_typeof(body) is distinct from 'object' or octet_length(body::text)>2650000 then raise exception 'invalid_request'; end if;
  if op='overview' then return tracker_internal.overview(actor);
  elsif op in ('my_contacts','contact_card','inspect_code','request_connection','respond_connection') then
    return tracker_internal.people(op,body);
  elsif op='today' then return tracker_internal.today();
  elsif op in ('discussion','comment','delete_comment') then return tracker_internal.discussion(op,body);
  elsif op='profile' then
    if (body-'displayName')<>'{}' or jsonb_typeof(body->'displayName') is distinct from 'string' or
       length(btrim(body->>'displayName'))>60 or body->>'displayName' ~ '[[:cntrl:]]' or
       body->>'displayName' ~ U&'[\202A-\202E\2066-\2069]' then raise exception 'invalid_profile'; end if;
    perform tracker_internal.ensure_account(actor);
    perform pg_advisory_xact_lock(hashtextextended(actor::text,201));
    if btrim(body->>'displayName') in ('','Member') then
      delete from tracker_internal.contact_cards where owner_id=actor;
    end if;
    update tracker_internal.profiles set display_name=coalesce(nullif(btrim(body->>'displayName'),''),'Member') where id=actor;
    return jsonb_build_object('updated',true);
  elsif op in ('ai_info','ai_claim','ai_finish') then return tracker_internal.planner(op,body);
  elsif op='get' then return tracker_internal.get_project((body->>'id')::uuid);
  elsif op in ('inbox','read_activity') then return tracker_internal.inbox(op,body);
  elsif op in ('create','save','status','advance','archive','restore') then return tracker_internal.write_project(op,body);
  elsif op in ('members','invite','invite_link','invite_contact','join','remove','revoke','accept','decline','pair','unpair') then return tracker_internal.sharing(op,body);
  else raise exception 'invalid_request';
  end if;
end $$;

commit;
