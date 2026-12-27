-- New first-party, localized workflow. Other starter IDs are seeded by 0.11.
insert into tracker_internal.hub_templates(id,access,byline)
values ('print-run','public','Purrgress');

-- A translation is reviewed content, never a new copy of a contributor's
-- project. Only the reviewer and the sender can see a pending draft.
create table tracker_internal.hub_languages (
  template_id text primary key references tracker_internal.hub_templates(id) on delete cascade,
  accepting boolean not null default false,
  revision integer not null default 0
);
create table tracker_internal.hub_editions (
  id uuid primary key default gen_random_uuid(),
  template_id text not null references tracker_internal.hub_templates(id) on delete cascade,
  source_revision integer not null,
  language text not null check(language in ('en','vi','fr','es','pt','ja','ko','zh-Hans')),
  author_id uuid not null references auth.users(id) on delete cascade,
  credit text not null default '' check(length(credit)<=48),
  document jsonb not null,
  published boolean not null default false,
  touched timestamptz not null default now()
);
create unique index hub_approved_language on tracker_internal.hub_editions(template_id,language)
 where published;
create unique index hub_waiting_language on tracker_internal.hub_editions(template_id,language,author_id)
 where not published;
create index hub_edition_author on tracker_internal.hub_editions(author_id,template_id);
create table tracker_internal.hub_history (
  template_id text not null references tracker_internal.hub_templates(id) on delete cascade,
  revision integer not null,
  document jsonb not null,
  saved timestamptz not null,
  primary key(template_id,revision)
);
create table tracker_internal.hub_follow (
  template_id text not null,
  actor uuid not null,
  revision integer not null,
  primary key(template_id,actor),
  foreign key(template_id,actor) references tracker_internal.hub_uses(template_id,actor) on delete cascade
);
alter table tracker_internal.hub_languages enable row level security;
alter table tracker_internal.hub_editions enable row level security;
alter table tracker_internal.hub_history enable row level security;
alter table tracker_internal.hub_follow enable row level security;
revoke all on tracker_internal.hub_languages,tracker_internal.hub_editions,
  tracker_internal.hub_history,tracker_internal.hub_follow from public,anon,authenticated;

-- Validate a translation as a structural diff, not a complete replacement.
-- Tokens can move in a sentence but never between fields. Choices keep
-- their order and the selected default follows the same option number.
create function tracker_internal.hub_same_shape(a jsonb,b jsonb,path text[],locale text)
returns boolean language plpgsql immutable set search_path='' as $$
declare
 k text;
 j integer;
 n int:=cardinality(path);
 field text:=path[n];
 old_text text;
 new_text text;
 token text:='\{\{[[:space:]]*([a-zA-Z][a-zA-Z0-9_.-]{0,47})[[:space:]]*\}\}';
begin
 if a is null or b is null or jsonb_typeof(a) is distinct from jsonb_typeof(b) then return false; end if;
 if a=b then return true; end if;
 if jsonb_typeof(a)='object' then
    if (select count(*) from jsonb_object_keys(a))<>(select count(*) from jsonb_object_keys(b)) then return false; end if;
    if n=2 and path[1]='fields' and a->>'type'='choice' then
      if jsonb_typeof(b->'options') is distinct from 'array' or
        (select count(distinct value) from jsonb_array_elements_text(b->'options'))<>jsonb_array_length(b->'options') then return false; end if;
      if a ? 'default' and
        (select i from jsonb_array_elements(a->'options') with ordinality x(val,i) where val=a->'default' order by i limit 1)
        is distinct from
        (select i from jsonb_array_elements(b->'options') with ordinality x(val,i) where val=b->'default' order by i limit 1)
        then return false; end if;
    end if;
    for k in select jsonb_object_keys(a) loop
      if n=2 and path[1]='fields' and k='default' and a->>'type' in ('choice','text') then
        if jsonb_typeof(b->'default') is distinct from 'string' then return false; end if;
        if a->>'type'='choice' then continue; end if;
      elsif n=2 and path[1]='fields' and k='default' and a->k is distinct from b->k then return false;
      end if;
      if not tracker_internal.hub_same_shape(a->k,b->k,path||array[k],locale) then return false; end if;
    end loop;
    return true;
 elsif jsonb_typeof(a)='array' then
    if jsonb_array_length(a)<>jsonb_array_length(b) then return false; end if;
    for j in 0..jsonb_array_length(a)-1 loop
      if not tracker_internal.hub_same_shape(a->j,b->j,path||array[j::text],locale) then return false; end if;
    end loop;
    return true;
 elsif jsonb_typeof(a)<>'string' then return false;
 end if;
 if path='{language}' or path='{plan,project,language}' then return b#>>'{}'=locale; end if;
 if not (
    (n=1 and field in ('name','description')) or
    (path[1]='fields' and ((n=3 and field in ('label','default')) or (n=4 and path[3]='options'))) or
    (path[1] in ('plan','procedure') and (field in ('name','title','description','details','objective','instructions',
      'criteria','label','role','successCriteria','definitionOfDone','input','output','unit','group')
      or (path[n-1] in ('options','successCriteria') and field ~ '^[0-9]+$')))
   ) then return false; end if;
 old_text:=a#>>'{}'; new_text:=b#>>'{}';
 if btrim(old_text)='' or btrim(new_text)='' or new_text ~ U&'[\202A-\202E\2066-\2069]' or
    regexp_replace(new_text,token,'','g') ~ '\{\{|\}\}' then return false; end if;
 return array(select matches[1] from regexp_matches(old_text,token,'g') matches order by 1)
      = array(select matches[1] from regexp_matches(new_text,token,'g') matches order by 1);
end $$;

create function tracker_internal.hub_language_info(t tracker_internal.hub_templates,who uuid)
returns jsonb language sql stable set search_path='' as $$
 select case when t.creator is null then '{}'::jsonb else jsonb_build_object(
    'languages',coalesce((select jsonb_agg(jsonb_build_object('id',l.id,'language',l.language,'credit',l.credit,
       'revision',l.source_revision,'updated',l.touched,'name',l.document->>'name','description',l.document->>'description',
       'mine',coalesce(l.author_id=who,false)) order by l.language) from tracker_internal.hub_editions l
       where l.template_id=t.id and l.published and l.source_revision=t.revision),'[]'),
    'accepting',t.access='public' and not t.held and coalesce((select c.accepting from tracker_internal.hub_languages c where c.template_id=t.id),false),
    'contributed',exists(select from tracker_internal.hub_editions e where e.template_id=t.id and e.author_id=who),
    'followed',(select f.revision from tracker_internal.hub_follow f where f.template_id=t.id and f.actor=who),
    'pending',case when who=t.creator then (select count(*) from tracker_internal.hub_editions l where l.template_id=t.id
       and not l.published and l.source_revision=t.revision) end
 ) end
$$;
-- The source owner alone can read prior versions. When a template goes
-- private or changes visibility no previous public page or credit remains.
create function tracker_internal.hub_archive(t tracker_internal.hub_templates,access_level text)
returns void language plpgsql set search_path='' as $$
begin
 insert into tracker_internal.hub_history(template_id,revision,document,saved)
 values(t.id,t.revision,t.document,t.updated_at);
 delete from tracker_internal.hub_history h where h.template_id=t.id and h.revision<=t.revision-12;
 if t.access is distinct from access_level then
    update tracker_internal.hub_languages set accepting=false,revision=revision+1 where template_id=t.id;
    delete from tracker_internal.hub_editions where template_id=t.id and author_id<>t.creator;
 end if;
end $$;

create function tracker_internal.hub_language_action(op text,body jsonb,t tracker_internal.hub_templates,who uuid)
returns jsonb language plpgsql set search_path='' as $$
declare
 owner boolean:=who is not distinct from t.creator;
 cfg tracker_internal.hub_languages;
 row_item tracker_internal.hub_editions;
 locale text:=body->>'language';
 credit_name text:=btrim(coalesce(body->>'credit',''));
 doc jsonb:=body->'document';
 old_source jsonb;
 answer jsonb;
 is_open boolean;
begin
 if t.creator is null then raise exception 'not_available'; end if;
 select * into cfg from tracker_internal.hub_languages where template_id=t.id;
 is_open:=t.access='public' and not t.held and coalesce(cfg.accepting,false);
 if op='translation' then
   if body-array['id','edition']<>'{}' then raise exception 'invalid_request'; end if;
   select * into row_item from tracker_internal.hub_editions x where x.template_id=t.id and x.id::text=body->>'edition';
   if not found or (not owner and row_item.author_id is distinct from who and
       (not row_item.published or row_item.source_revision<>t.revision)) then raise exception 'not_available'; end if;
   -- Only a contributor or the owner can rebase that contributor's own work.
   if row_item.source_revision<>t.revision and (owner or row_item.author_id=who) then
      select document into old_source from tracker_internal.hub_history h where h.template_id=t.id and h.revision=row_item.source_revision;
      if old_source is null then raise exception 'stale'; end if;
   end if;
   return jsonb_build_object('document',row_item.document,'source',old_source,'revision',row_item.source_revision,
      'credit',row_item.credit,'language',row_item.language,'mine',coalesce(row_item.author_id=who,false),'published',row_item.published);
 elsif op='translation_desk' then
   if who is null then raise exception 'unauthorized'; end if;
   if body-'id'<>'{}' then raise exception 'invalid_request'; end if;
   select jsonb_build_object('revision',t.revision,'serial',coalesce(cfg.revision,0),'accepting',is_open,
     'entries',coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'revision',x.source_revision,
       'language',x.language,'credit',x.credit,'mine',x.author_id=who,'published',x.published,'updated',x.touched)
       order by x.published,x.touched desc)
       from tracker_internal.hub_editions x where x.template_id=t.id and (owner or x.author_id=who)),'[]'),
     'history',case when owner then coalesce((select jsonb_agg(jsonb_build_object('revision',h.revision,'updated',h.saved,'name',h.document->>'name')
        order by h.revision desc) from tracker_internal.hub_history h where h.template_id=t.id),'[]') else '[]'::jsonb end)
     into answer;
   return answer;
 elsif op='edition_source' then
   if not owner or body-array['id','source']<>'{}' then raise exception 'not_available'; end if;
   select jsonb_build_object('revision',h.revision,'document',h.document) into answer from tracker_internal.hub_history h
     where h.template_id=t.id and h.revision::text=body->>'source';
   if answer is null then raise exception 'not_available'; end if;
   return answer;
 end if;
 -- The caller already locked the same parent row used for editing, rating
 -- and moderation. Never apply a review to another source or proposal.
 if who is null then raise exception 'unauthorized'; end if;
 if t.revision::text is distinct from body->>'revision' or coalesce(cfg.revision,0)::text is distinct from body->>'serial'
   then raise exception 'stale'; end if;
 if (t.held and op<>'withdraw') or (not owner and t.access<>'public') then raise exception 'not_available'; end if;
 if op='translation_mode' then
   if not owner or t.access<>'public' then raise exception 'not_available'; end if;
   if body-array['id','serial','revision','accepting']<>'{}' or jsonb_typeof(body->'accepting') is distinct from 'boolean'
    then raise exception 'invalid_request'; end if;
 elsif op='propose' then
   if not owner and not is_open then raise exception 'not_available'; end if;
   if body-array['id','serial','revision','language','credit','document']<>'{}'
    or locale is null or locale not in ('en','vi','fr','es','pt','ja','ko','zh-Hans')
    or locale=t.document->>'language' or locale is distinct from doc->>'language'
    or (doc ? 'plan' and doc#>>'{plan,project,language}' is distinct from locale)
    or length(credit_name)>48 or credit_name ~ '[[:cntrl:]@]' or credit_name ~ U&'[\202A-\202E\2066-\2069]'
    or lower(credit_name)='purrgress' or (body?'credit' and jsonb_typeof(body->'credit') is distinct from 'string')
    then raise exception 'invalid_request'; end if;
   if not owner and not exists(select from tracker_internal.hub_editions x where x.template_id=t.id and x.author_id=who and not x.published and x.language=locale) and
       (select count(*) from tracker_internal.hub_editions x where x.template_id=t.id and not x.published)>=28
       then raise exception 'template_limit'; end if;
   perform tracker_internal.assert_template(doc);
   if tracker_internal.hub_same_shape(t.document,doc,'{}',locale) is not true or
     (doc-'language')#-'{plan,project,language}'=(t.document-'language')#-'{plan,project,language}'
     then raise exception 'invalid_translation'; end if;
   -- A resubmission always gets a fresh ID. A review open before this write
   -- may never approve different text under the old ID.
   delete from tracker_internal.hub_editions x where x.template_id=t.id and x.language=locale and
     ((owner and x.published) or (x.author_id=who and not x.published));
   insert into tracker_internal.hub_editions(template_id,source_revision,language,author_id,credit,document,published)
    values(t.id,t.revision,locale,who,credit_name,doc,owner) returning * into row_item;
 elsif op in ('approve','withdraw') then
   if body-array['id','serial','revision','edition']<>'{}' then raise exception 'invalid_request'; end if;
   select * into row_item from tracker_internal.hub_editions x where x.template_id=t.id and x.id::text=body->>'edition';
   if not found or (not owner and (op='approve' or row_item.author_id<>who)) then raise exception 'not_available'; end if;
   if op='approve' then
     if row_item.published or row_item.source_revision<>t.revision then raise exception 'stale'; end if;
     delete from tracker_internal.hub_editions x where x.template_id=t.id and x.language=row_item.language and x.published;
     update tracker_internal.hub_editions set published=true,touched=clock_timestamp() where id=row_item.id;
   else
     delete from tracker_internal.hub_editions where id=row_item.id;
   end if;
 else raise exception 'invalid_request';
 end if;
 insert into tracker_internal.hub_languages as c(template_id,revision,accepting)
   values(t.id,1,case when op='translation_mode' then (body->>'accepting')::boolean else coalesce(cfg.accepting,false) end)
   on conflict(template_id) do update set revision=c.revision+1,accepting=excluded.accepting;
 return jsonb_build_object('ok',true,'edition',row_item.id,'published',op='approve' or (op='propose' and owner));
end $$;

revoke all on function tracker_internal.hub_same_shape(jsonb,jsonb,text[],text),
 tracker_internal.hub_language_info(tracker_internal.hub_templates,uuid),
 tracker_internal.hub_archive(tracker_internal.hub_templates,text),
 tracker_internal.hub_language_action(text,jsonb,tracker_internal.hub_templates,uuid) from public,anon,authenticated;
