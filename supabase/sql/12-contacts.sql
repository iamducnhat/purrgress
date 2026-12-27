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
