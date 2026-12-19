-- Lock a project before changing invitations or bindings. Joining by code and
-- accepting via the bell consume the same row and the same seat allocation.
create function tracker_internal.sharing(op text, body jsonb) returns jsonb
language plpgsql set search_path='' as $$
declare
  actor uuid:=auth.uid(); pid uuid; target tracker_internal.projects; invitation tracker_internal.project_invitations;
  token text; digest_email bytea; target_email text; requested text:=body->>'role'; person text:=nullif(body->>'person','');
  seat_limit int; removed uuid; notice jsonb:='{}'; counterpart uuid; inv uuid; project_owner uuid;
  responding boolean:=op in ('join','accept','decline'); binding tracker_internal.project_memberships;
  label text; recipient text;
begin
  if responding then
    select sha256(convert_to(lower(btrim(u.email)),'UTF8')) into digest_email
      from auth.users u where u.id=actor and u.email_confirmed_at is not null;
    if digest_email is null then raise exception 'invalid_invitation'; end if;
    if op='join' then
      token:=body->>'code';
      if token is null or token !~ '^[a-f0-9]{64}$' then raise exception 'invalid_invitation'; end if;
      select i.id into inv from tracker_internal.project_invitations i where i.pair_user is null
        and i.token_hash=sha256(convert_to(token,'UTF8')) and i.email_hash=digest_email;
    else inv:=(body->>'invitation')::uuid;
    end if;
    select i.project_id into pid from tracker_internal.project_invitations i where i.id=inv
      and ((i.pair_user is null and i.email_hash=digest_email) or i.pair_user=actor)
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
        'person',i.person_id,'pairUser',i.pair_user,'expiresAt',i.expires_at)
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
      target_email:=lower(btrim(body->>'email'));
      if requested is null or requested not in ('viewer','editor','contributor') or
        (requested='contributor' and person is null) then raise exception 'invalid_invitation'; end if;
      if exists(select from tracker_internal.project_memberships m join auth.users u on m.user_id=u.id
        where m.project_id=pid and lower(btrim(u.email))=target_email) then raise exception 'already_member'; end if;
    end if;
    if target_email is null or length(target_email)>254 or target_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
      then raise exception 'invalid_invitation'; end if;
    if person is not null and not exists(select 1 from tracker_internal.project_people a where a.project_id=pid and a.person_id=person)
       then raise exception 'invalid_person'; end if;
    if person is not null and exists(select 1 from tracker_internal.project_memberships m where m.project_id=pid and m.person_id=person)
       then raise exception 'linked_person'; end if;
    digest_email:=sha256(convert_to(target_email,'UTF8'));
    update tracker_internal.project_invitations i set revoked_at=now()
     where i.project_id=pid and (i.email_hash=digest_email or i.person_id=person or i.pair_user=counterpart)
       and i.revoked_at is null and i.accepted_at is null;
    if counterpart=actor then
      update tracker_internal.project_memberships set person_id=person where project_id=pid and user_id=actor;
      notice:=jsonb_build_object('linked',true);
    else
      if (select count(*) from tracker_internal.project_invitations i where i.project_id=pid and i.accepted_at is null
        and i.revoked_at is null and i.expires_at>now())>=200 then raise exception 'invite_limit'; end if;
      token:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
      recipient:=case when counterpart is null then left(split_part(target_email,'@',1),2)||'…@'||split_part(target_email,'@',2)
        else coalesce((select nullif(display_name,'Member') from tracker_internal.profiles where id=counterpart),
          left(split_part(target_email,'@',1),32)) end;
      insert into tracker_internal.project_invitations(workspace_id,project_id,email_hash,recipient,token_hash,role,person_id,invited_by,expires_at,pair_user)
      values(target.workspace_id,pid,digest_email,recipient,sha256(convert_to(token,'UTF8')),requested,person,actor,clock_timestamp()+interval '48 hours',counterpart)
      returning * into invitation;
      notice:=jsonb_build_object('expiresAt',invitation.expires_at);
      if op='invite' then notice:=notice||jsonb_build_object('code',token); end if;
    end if;
  elsif responding then
    select * into invitation from tracker_internal.project_invitations i
      where i.id=inv and i.project_id=pid and ((i.pair_user is null and i.email_hash=digest_email) or i.pair_user=actor)
      and i.accepted_at is null and i.revoked_at is null and i.expires_at>clock_timestamp() for update;
    if not found then raise exception 'invalid_invitation'; end if;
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
