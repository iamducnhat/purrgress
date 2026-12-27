-- Preferences follow a person, including when several people share a project.
-- Deleting a membership also forgets that person's view of the project.
create table tracker_internal.account_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  revision bigint not null default 1 check (revision>0),
  settings jsonb not null check (jsonb_typeof(settings)='object')
);
create table tracker_internal.project_preferences (
  project_id uuid not null,
  user_id uuid not null,
  revision bigint not null default 1 check (revision>0),
  settings jsonb not null check (jsonb_typeof(settings)='object'),
  primary key(project_id,user_id),
  foreign key(project_id,user_id) references tracker_internal.project_memberships(project_id,user_id) on delete cascade
);
-- Never use a login ID, account label, team name or email as a public identity.
create table tracker_internal.hub_authors (
  creator uuid primary key references auth.users(id) on delete cascade,
  public_id uuid not null default gen_random_uuid() unique,
  revision bigint not null default 1 check (revision>0),
  name text not null default '' check (length(name)<=48),
  bio text not null default '' check (length(bio)<=180)
);
alter table tracker_internal.account_preferences enable row level security;
alter table tracker_internal.project_preferences enable row level security;
alter table tracker_internal.hub_authors enable row level security;
revoke all on tracker_internal.account_preferences,tracker_internal.project_preferences,
  tracker_internal.hub_authors from public, anon, authenticated;

-- On older installations, reuse a pen name only when every visible post uses it.
insert into tracker_internal.hub_authors(creator,name)
select creator,case when min(byline)=max(byline) then min(byline) else '' end
from tracker_internal.hub_templates where creator is not null and access='public' and not held group by creator;

create function tracker_internal.assert_preferences(doc jsonb, personal boolean) returns void
language plpgsql immutable set search_path='' as $$
declare field text; val jsonb; layout jsonb:=doc->'layout';
begin
  if jsonb_typeof(doc) is distinct from 'object' or (doc-array['layout','theme','mode','language'])<>'{}'
    or (doc ? 'language' and (not personal or jsonb_typeof(doc->'language')<>'string'
      or doc->>'language' not in ('en','vi','fr','ja','ko','pt','es','zh-Hans')))
    or (doc ? 'theme')<>(doc ? 'mode')
    or (doc ? 'theme' and (jsonb_typeof(doc->'theme')<>'string' or jsonb_typeof(doc->'mode')<>'string'
      or doc->>'theme' not in ('tabby-cat','white-pearl','calico-cat','ginger-cat','black-cat','russian-blue')
      or doc->>'mode' not in ('system','light','dark')))
    then raise exception 'invalid_preferences'; end if;
  if layout is null then return; end if;
  if jsonb_typeof(layout)<>'object' or layout='{}' or layout->(layout->>'start')='false'
    then raise exception 'invalid_preferences'; end if;
  for field,val in select key,value from jsonb_each(layout) loop
    if (case
      when field='start' then val in ('"auto"','"list"','"eisenhower"','"gantt"','"map"','"io"')
      when field='density' then val in ('"compact"','"regular"')
      when field in ('priority','due','owner','estimate') then val in ('"auto"','"show"','"hide"')
      when field in ('eisenhower','gantt','map','io','assistant','workflows','compactSidebar') then jsonb_typeof(val)='boolean'
      else false end) is not true then raise exception 'invalid_preferences'; end if;
  end loop;
end $$;

create function tracker_internal.preferences(op text, body jsonb) returns jsonb
language plpgsql set search_path='' as $$
declare
  actor uuid:=auth.uid();
  pid uuid;
  personal tracker_internal.account_preferences;
  custom tracker_internal.project_preferences;
  author tracker_internal.hub_authors;
  target text:=body->>'scope';
  settings jsonb:=body->'values';
  label text;
  intro text;
begin
  -- userId is only a guard against session changes. All lookups use auth.uid().
  if actor is null or body->>'userId' is distinct from actor::text or
     not exists(select from auth.users where id=actor and email_confirmed_at is not null)
    then raise exception 'unauthorized'; end if;
  if octet_length(body::text)>4096 or (case op
    when 'preferences' then body-array['userId','projectId']
    when 'save_preferences' then body-array['userId','projectId','scope','accountRevision','revision','values']
    else body end)<>'{}' then raise exception 'invalid_request'; end if;
  if body ? 'projectId' then
    if jsonb_typeof(body->'projectId')<>'string' or body->>'projectId' !~ '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$'
      then raise exception 'invalid_request'; end if;
    pid:=(body->>'projectId')::uuid;
    -- Settings saves and a move out of the account must agree on one snapshot.
    if op='save_preferences' then
      perform 1 from tracker_internal.projects p join tracker_internal.project_memberships m on m.project_id=p.id
        where p.id=pid and m.user_id=actor for key share of p;
      if not found then raise exception 'forbidden'; end if;
    end if;
    perform 1 from tracker_internal.project_memberships where project_id=pid and user_id=actor for key share;
    if not found then raise exception 'forbidden'; end if;
  end if;
  if op='save_preferences' then
    if target is null or target not in ('account','project','author') or
       (target='project' and pid is null) or jsonb_typeof(body->'revision') is distinct from 'number'
       or jsonb_typeof(settings) is distinct from 'object' then raise exception 'invalid_request'; end if;
    perform pg_advisory_xact_lock(hashtextextended(actor::text,217));
  end if;
  select * into personal from tracker_internal.account_preferences where user_id=actor;
  if pid is not null then
    select * into custom from tracker_internal.project_preferences where project_id=pid and user_id=actor;
  end if;
  select * into author from tracker_internal.hub_authors where creator=actor;
  if op='save_preferences' then
    if body->'revision' is distinct from to_jsonb(coalesce(case target
       when 'account' then personal.revision when 'project' then custom.revision else author.revision end,0))
       or (target='project' and body->'accountRevision' is distinct from to_jsonb(coalesce(personal.revision,0)))
      then raise exception 'stale_preferences'; end if;
    if target='author' then
      label:=btrim(settings->>'name');
      intro:=btrim(settings->>'bio');
      if (settings-array['name','bio'])<>'{}' or jsonb_typeof(settings->'name') is distinct from 'string'
        or jsonb_typeof(settings->'bio') is distinct from 'string' or length(label)>48 or length(intro)>180
        or lower(label)='purrgress' or label ~ '[[:cntrl:]@]' or intro ~ '[[:cntrl:]]'
        or (label||intro) ~ U&'[\202A-\202E\2066-\2069]' then raise exception 'invalid_author'; end if;
      insert into tracker_internal.hub_authors as h(creator,name,bio) values(actor,label,intro)
        on conflict (creator) do update set name=excluded.name,bio=excluded.bio,revision=h.revision+1
        returning * into author;
    elsif target='account' then
      perform tracker_internal.assert_preferences(settings,true);
      insert into tracker_internal.account_preferences as a(user_id,settings) values(actor,settings)
        on conflict (user_id) do update set settings=excluded.settings,revision=a.revision+1
        returning * into personal;
    else
      perform tracker_internal.assert_preferences(settings,false);
      -- An empty override is a versioned reset. An old tab cannot revive it.
      insert into tracker_internal.project_preferences as p(project_id,user_id,settings) values(pid,actor,settings)
        on conflict (project_id,user_id) do update set settings=excluded.settings,revision=p.revision+1
        returning * into custom;
    end if;
  end if;
  return jsonb_build_object(
    'account',jsonb_build_object('revision',coalesce(personal.revision,0),'values',coalesce(personal.settings,'{}')),
    'project',jsonb_build_object('revision',coalesce(custom.revision,0),'values',coalesce(custom.settings,'{}')),
    'author',jsonb_build_object('revision',coalesce(author.revision,0),'id',author.public_id,
      'name',coalesce(author.name,''),'bio',coalesce(author.bio,''),'count',
      (select count(*) from tracker_internal.hub_templates t where t.creator=actor and t.access='public' and not t.held)));
end $$;
revoke all on function tracker_internal.assert_preferences(jsonb,boolean),tracker_internal.preferences(text,jsonb)
 from public,anon,authenticated;