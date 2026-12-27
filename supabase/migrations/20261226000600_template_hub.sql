-- 0.11 • Template Hub and community reviews.

begin;

set local search_path = pg_catalog;

-- The catalogue has no FK to a project, role pairing or roster. Publishing
-- stores a standalone, reset document. A private instance cannot change it.
create table tracker_internal.hub_templates (
  id text primary key,
  creator uuid references auth.users(id) on delete cascade,
  byline text not null default '',
  access text not null check(access in ('private','link','public')),
  revision integer not null default 1,
  document jsonb,
  held boolean not null default false,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  check((creator is null and document is null and access='public') or
        (creator is not null and document is not null and length(byline)<=48))
);
-- Library originals are localized in the client. The service stores only
-- genuine uses and reviews for them. It never invents engagement.
insert into tracker_internal.hub_templates(id,access,byline) values
 ('photo-book','public','Purrgress'),('launch-week','public','Purrgress'),
 ('study-plan','public','Purrgress'),('proof-pages','public','Purrgress'),
 ('field-notes','public','Purrgress'),('release-check','public','Purrgress');
create index hub_by_creator on tracker_internal.hub_templates(creator,updated_at desc);
create index hub_by_date on tracker_internal.hub_templates(updated_at desc,id) where access='public' and not held;

create table tracker_internal.hub_uses (
 template_id text not null references tracker_internal.hub_templates(id) on delete cascade,
 actor uuid not null references auth.users(id) on delete cascade,
 primary key(template_id,actor),
 created_at timestamptz not null default clock_timestamp()
);
create table tracker_internal.hub_reviews (
 template_id text not null, actor uuid not null,
 id uuid not null unique default gen_random_uuid(),
 stars smallint not null check(stars between 1 and 5),
 message text not null check(length(message)<=600),
 revision integer not null,
 held boolean not null default false,
 updated_at timestamptz not null default clock_timestamp(),
 primary key(template_id,actor),
 foreign key(template_id,actor) references tracker_internal.hub_uses(template_id,actor) on delete cascade
);
create index hub_review_order on tracker_internal.hub_reviews(template_id,updated_at desc);
create table tracker_internal.hub_flags (
 template_id text not null references tracker_internal.hub_templates(id) on delete cascade,
 actor uuid not null references auth.users(id) on delete cascade,
 target text not null,
 reason text not null check(reason in ('spam','privacy','unsafe','other')),
 created_at timestamptz not null default clock_timestamp(),
 primary key(template_id,actor,target)
);
create table tracker_internal.hub_limits (
 actor uuid primary key references auth.users(id) on delete cascade,
 since timestamptz not null, writes integer not null
);
alter table tracker_internal.hub_templates enable row level security;
alter table tracker_internal.hub_uses enable row level security;
alter table tracker_internal.hub_reviews enable row level security;
alter table tracker_internal.hub_flags enable row level security;
alter table tracker_internal.hub_limits enable row level security;
revoke all on tracker_internal.hub_templates,tracker_internal.hub_uses,tracker_internal.hub_reviews,
 tracker_internal.hub_flags,tracker_internal.hub_limits from public,anon,authenticated;

create function tracker_internal.assert_template(doc jsonb) returns void
language plpgsql set search_path='' as $$
declare
 spec constant jsonb:=$template${"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"urn:purrgress:template:1","title":"Purrgress template","type":"object","properties":{"format":{"const":"purrgress.template/1"},"kind":{"type":"string","enum":["project","workflow","bundle"]},"name":{"type":"string","minLength":1,"maxLength":120},"description":{"type":"string","minLength":1,"maxLength":640},"category":{"type":"string","enum":["work","study","creative","personal","engineering"]},"language":{"type":"string","enum":["vi","en","ja","ko","zh-Hans","fr","es","pt"]},"fields":{"type":"array","items":{"type":"object","properties":{"key":{"type":"string","minLength":1,"maxLength":48,"pattern":"^[A-Za-z][A-Za-z0-9_.-]*$"},"label":{"type":"string","minLength":1,"maxLength":110},"type":{"type":"string","enum":["text","number","date","choice"]},"default":{"type":"string","minLength":1,"maxLength":300},"options":{"type":"array","items":{"type":"string","minLength":1,"maxLength":90},"minItems":0,"maxItems":20,"uniqueItems":true},"targets":{"type":"array","items":{"type":"string","minLength":1,"maxLength":129},"minItems":0,"maxItems":100,"uniqueItems":true}},"required":["key","label","type"],"additionalProperties":false},"minItems":0,"maxItems":40},"plan":{"type":"object","properties":{"schemaVersion":{"const":"1.2"},"project":{"type":"object","properties":{"name":{"type":"string","minLength":1,"maxLength":160},"objective":{"type":"string","minLength":1,"maxLength":4000},"successCriteria":{"type":"array","items":{"type":"string","minLength":1,"maxLength":1000},"minItems":1,"maxItems":100},"language":{"type":"string","enum":["vi","en","ja","ko","zh-Hans","fr","es","pt"]},"timeZone":{"type":"string","minLength":1,"maxLength":100},"startDate":{"type":"string","pattern":"^[0-9]{4}-[0-9]{2}-[0-9]{2}$","format":"date"},"endDate":{"type":"string","pattern":"^[0-9]{4}-[0-9]{2}-[0-9]{2}$","format":"date"},"cadence":{"type":"string","enum":["week","sprint","month","phase","custom"]}},"required":["name","objective","successCriteria","language","timeZone","startDate","endDate","cadence"],"additionalProperties":false},"periods":{"type":"array","items":{"type":"object","properties":{"id":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"label":{"type":"string","minLength":1,"maxLength":160},"startDate":{"type":"string","pattern":"^[0-9]{4}-[0-9]{2}-[0-9]{2}$","format":"date"},"endDate":{"type":"string","pattern":"^[0-9]{4}-[0-9]{2}-[0-9]{2}$","format":"date"}},"required":["id","label","startDate","endDate"],"additionalProperties":false},"minItems":1,"maxItems":200},"people":{"type":"array","items":{"type":"object","properties":{"id":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"name":{"type":"string","minLength":1,"maxLength":160},"role":{"type":"string","minLength":1,"maxLength":160},"capacityMinutesPerWeek":{"anyOf":[{"type":"integer","minimum":0,"maximum":1000000},{"type":"null"}]}},"required":["id","name","role","capacityMinutesPerWeek"],"additionalProperties":false},"minItems":0,"maxItems":200},"goals":{"type":"array","items":{"type":"object","properties":{"id":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"name":{"type":"string","minLength":1,"maxLength":160},"successCriteria":{"type":"string","minLength":1,"maxLength":1000}},"required":["id","name","successCriteria"],"additionalProperties":false},"minItems":1,"maxItems":100},"milestones":{"type":"array","items":{"type":"object","properties":{"id":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"periodId":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"name":{"type":"string","minLength":1,"maxLength":160},"criteria":{"type":"string","minLength":1,"maxLength":2000},"dueDate":{"anyOf":[{"type":"string","pattern":"^[0-9]{4}-[0-9]{2}-[0-9]{2}$","format":"date"},{"type":"null"}]},"taskIds":{"type":"array","items":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"minItems":0,"maxItems":2000,"uniqueItems":true}},"required":["id","periodId","name","criteria","dueDate","taskIds"],"additionalProperties":false},"minItems":0,"maxItems":500},"tasks":{"type":"array","items":{"type":"object","properties":{"id":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"title":{"type":"string","minLength":1,"maxLength":200},"description":{"type":"string","minLength":1,"maxLength":4000},"periodId":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"goalId":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"priority":{"type":"string","enum":["P0","P1","P2"]},"status":{"type":"string","enum":["todo","in_progress","done"]},"assigneeIds":{"type":"array","items":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"minItems":0,"maxItems":200,"uniqueItems":true},"dependsOn":{"type":"array","items":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"minItems":0,"maxItems":50,"uniqueItems":true},"inputs":{"type":"array","items":{"type":"object","properties":{"title":{"type":"string","minLength":1,"maxLength":160},"details":{"type":"string","minLength":1,"maxLength":3000}},"required":["title","details"],"additionalProperties":false},"minItems":0,"maxItems":100},"outputs":{"type":"array","items":{"type":"object","properties":{"title":{"type":"string","minLength":1,"maxLength":160},"details":{"type":"string","minLength":1,"maxLength":3000}},"required":["title","details"],"additionalProperties":false},"minItems":0,"maxItems":100},"definitionOfDone":{"type":"string","minLength":1,"maxLength":3000},"dueDate":{"anyOf":[{"type":"string","pattern":"^[0-9]{4}-[0-9]{2}-[0-9]{2}$","format":"date"},{"type":"null"}]},"effortMinutes":{"anyOf":[{"type":"integer","minimum":0,"maximum":1000000},{"type":"null"}]},"repeat":{"type":"string","enum":["daily","weekly"]},"subtasks":{"type":"array","minItems":1,"maxItems":100,"items":{"type":"object","properties":{"id":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"title":{"type":"string","minLength":1,"maxLength":160},"kind":{"type":"string","enum":["check","slider"]},"steps":{"type":"integer","minimum":1,"maximum":10000},"value":{"type":"integer","minimum":0,"maximum":10000},"group":{"type":"string","minLength":1,"maxLength":80},"unit":{"type":"string","minLength":1,"maxLength":32}},"required":["id","title","kind","steps","value"],"additionalProperties":false}},"workflow":{"type":"object","properties":{"title":{"type":"string","minLength":1,"maxLength":160},"chains":{"type":"array","items":{"type":"object","properties":{"id":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"title":{"type":"string","minLength":1,"maxLength":160}},"required":["id","title"],"additionalProperties":false},"minItems":1,"maxItems":16},"nodes":{"type":"array","items":{"type":"object","properties":{"id":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"chainId":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"title":{"type":"string","minLength":1,"maxLength":160},"instructions":{"type":"string","minLength":1,"maxLength":4000},"input":{"type":"string","minLength":1,"maxLength":1400},"output":{"type":"string","minLength":1,"maxLength":1400},"criteria":{"type":"string","minLength":1,"maxLength":1400},"dependsOn":{"type":"array","items":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"minItems":0,"maxItems":64,"uniqueItems":true},"partIds":{"type":"array","items":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"minItems":1,"maxItems":100,"uniqueItems":true}},"required":["id","chainId","title","instructions","dependsOn","partIds"],"additionalProperties":false},"minItems":1,"maxItems":100}},"required":["title","chains","nodes"],"additionalProperties":false},"startDate":{"type":"string","pattern":"^[0-9]{4}-[0-9]{2}-[0-9]{2}$","format":"date"}},"required":["id","title","description","periodId","goalId","priority","status","assigneeIds","dependsOn","inputs","outputs","definitionOfDone","dueDate","effortMinutes"],"additionalProperties":false},"minItems":0,"maxItems":2000}},"required":["schemaVersion","project","periods","people","goals","milestones","tasks"],"additionalProperties":false},"procedure":{"type":"object","properties":{"workflow":{"type":"object","properties":{"title":{"type":"string","minLength":1,"maxLength":160},"chains":{"type":"array","items":{"type":"object","properties":{"id":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"title":{"type":"string","minLength":1,"maxLength":160}},"required":["id","title"],"additionalProperties":false},"minItems":1,"maxItems":16},"nodes":{"type":"array","items":{"type":"object","properties":{"id":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"chainId":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"title":{"type":"string","minLength":1,"maxLength":160},"instructions":{"type":"string","minLength":1,"maxLength":4000},"input":{"type":"string","minLength":1,"maxLength":1400},"output":{"type":"string","minLength":1,"maxLength":1400},"criteria":{"type":"string","minLength":1,"maxLength":1400},"dependsOn":{"type":"array","items":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"minItems":0,"maxItems":64,"uniqueItems":true},"partIds":{"type":"array","items":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"minItems":1,"maxItems":100,"uniqueItems":true}},"required":["id","chainId","title","instructions","dependsOn","partIds"],"additionalProperties":false},"minItems":1,"maxItems":100}},"required":["title","chains","nodes"],"additionalProperties":false},"subtasks":{"type":"array","minItems":1,"maxItems":100,"items":{"type":"object","properties":{"id":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"title":{"type":"string","minLength":1,"maxLength":160},"kind":{"type":"string","enum":["check","slider"]},"steps":{"type":"integer","minimum":1,"maximum":10000},"value":{"type":"integer","minimum":0,"maximum":10000},"group":{"type":"string","minLength":1,"maxLength":80},"unit":{"type":"string","minLength":1,"maxLength":32}},"required":["id","title","kind","steps","value"],"additionalProperties":false}}},"required":["workflow","subtasks"],"additionalProperties":false}},"required":["format","kind","name","description","category","language","fields"],"additionalProperties":false}$template$::jsonb;
 f jsonb; procedure_body jsonb; k text; part text; vars jsonb:='{}'; targets jsonb:='{}';
 slot text; used jsonb:='{}'; key_match text[];
 token constant text:='\{\{[[:space:]]*([a-zA-Z][a-zA-Z0-9_.-]{0,47})[[:space:]]*\}\}';
begin
 if doc is null or octet_length(doc::text)>600000 or tracker_internal.shape(doc,spec) is not true
   then raise exception 'invalid_template'; end if;
 if doc->>'kind'='project' then
   if not doc ? 'plan' or doc ? 'procedure' then raise exception 'invalid_template'; end if;
   perform tracker_internal.assert_plan(doc->'plan');
   if exists(select from jsonb_array_elements(doc#>'{plan,tasks}') t where t->>'status'<>'todo') then raise exception 'invalid_template'; end if;
 else
   if doc ? 'plan' or not doc ? 'procedure' then raise exception 'invalid_template'; end if;
   procedure_body:=doc->'procedure';
   if (doc->>'kind'='bundle')<>(jsonb_array_length(procedure_body#>'{workflow,chains}')>1)
    or (select count(distinct p->>'id') from jsonb_array_elements(procedure_body->'subtasks') p)<>jsonb_array_length(procedure_body->'subtasks')
    or (select sum(jsonb_array_length(n->'partIds')) from jsonb_array_elements(procedure_body#>'{workflow,nodes}') n)<>jsonb_array_length(procedure_body->'subtasks')
    or exists(select from jsonb_array_elements(procedure_body->'subtasks') p where (p->>'value')::numeric<>0
       or ((p->>'kind'='check') is distinct from ((p->>'steps')::numeric=1)) or (p->>'kind'='check' and p ? 'unit'))
    then raise exception 'invalid_template'; end if;
   perform tracker_internal.assert_flow(procedure_body->'workflow',procedure_body->'subtasks');
 end if;
 -- Check individual strings, not serialized JSON, so adjacent closing
 -- object braces cannot be mistaken for a half-typed placeholder.
 for slot in select value#>>'{}' from jsonb_path_query(coalesce(doc->'plan',doc->'procedure'),
     'strict $.** ? (@.type() == "string")') as s(value)
     where value#>>'{}' ~ '\{\{|\}\}' loop
   if regexp_replace(slot,token,'','g') ~ '\{\{|\}\}' then raise exception 'invalid_template'; end if;
   for key_match in select regexp_matches(slot,token,'g') loop
     if key_match[1] not in ('today','start','end') then
       used:=used||jsonb_build_object(key_match[1],true);
       if (select count(*) from jsonb_object_keys(used))>40 then raise exception 'invalid_template'; end if;
     end if;
   end loop;
 end loop;
 for f in select value from jsonb_array_elements(doc->'fields') loop
   k:=f->>'key';
   if vars ? k or k in ('today','start','end','constructor','toString','hasOwnProperty','isPrototypeOf','valueOf','propertyIsEnumerable','toLocaleString')
     or (not used ? k and coalesce(jsonb_array_length(f->'targets'),0)=0)
     or (f->>'type'='choice') is distinct from (f ? 'options')
     or exists(select from jsonb_array_elements_text(f->'options') opt where opt ~ '\{\{|\}\}')
     or (f ? 'options' and jsonb_array_length(f->'options')=0)
     or (f->>'type'='choice' and f ? 'default' and not (f->'options') ? (f->>'default'))
     or (f->>'type'='number' and f ? 'default' and (f->>'default') !~ '^-?(0|[1-9][0-9]{0,9})(\.[0-9]{1,8})?$')
     or (f->>'type'='date' and f ? 'default' and to_char((f->>'default')::date,'YYYY-MM-DD')<>f->>'default')
     or (f ? 'default' and (f->>'default' like '%{{%' or f->>'default' like '%}}%'))
    then raise exception 'invalid_template'; end if;
   vars:=vars||jsonb_build_object(k,true);
   for part in select jsonb_array_elements_text(f->'targets') loop
    if targets ? part or f->>'type'<>'number' then raise exception 'invalid_template'; end if;
    if f ? 'default' and ((f->>'default')::numeric not between 2 and 10000 or (f->>'default')::numeric<>trunc((f->>'default')::numeric)) then raise exception 'invalid_template'; end if;
    if doc->>'kind'='project' then
      if not exists(select from jsonb_array_elements(doc#>'{plan,tasks}') t, jsonb_array_elements(t->'subtasks') p
         where p->>'kind'='slider' and (t->>'id')||'.'||(p->>'id')=part) then raise exception 'invalid_template'; end if;
    elsif not exists(select from jsonb_array_elements(procedure_body->'subtasks') p
         where p->>'kind'='slider' and p->>'id'=part) then raise exception 'invalid_template'; end if;
    targets:=targets||jsonb_build_object(part,true);
   end loop;
 end loop;
 if not vars @> used then raise exception 'invalid_template'; end if;
end $$;

create function tracker_internal.hub_summary(t tracker_internal.hub_templates, who uuid) returns jsonb
language sql stable set search_path='' as $$
 select jsonb_build_object('id',t.id,'builtIn',t.creator is null,'mine',coalesce(who=t.creator,false),
   'byline',t.byline,'visibility',t.access,'revision',t.revision,'updated',t.updated_at,'held',t.held,
   'name',t.document->>'name','description',t.document->>'description','language',t.document->>'language',
   'category',t.document->>'category','kind',t.document->>'kind',
   'steps',case when t.document ? 'plan' then jsonb_array_length(t.document#>'{plan,tasks}') else jsonb_array_length(t.document#>'{procedure,workflow,nodes}') end,
   'variables',jsonb_array_length(t.document->'fields'),
   'uses',(select count(*) from tracker_internal.hub_uses u where u.template_id=t.id),
   'used',exists(select from tracker_internal.hub_uses u where u.template_id=t.id and u.actor=who),
   'stars',(select jsonb_build_array(count(*) filter(where stars=1),count(*) filter(where stars=2),
    count(*) filter(where stars=3),count(*) filter(where stars=4),count(*) filter(where stars=5))
    from tracker_internal.hub_reviews r where r.template_id=t.id and not r.held))
$$;

-- Anonymous users receive execute permission on this narrow catalogue only.
-- They do not need USAGE on the schema holding workspaces and private limits.
create schema purrgress_catalog;
revoke all on schema purrgress_catalog from public,anon,authenticated;
create function purrgress_catalog.request(op text, body jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 actor_id uuid:=auth.uid();
 item tracker_internal.hub_templates;
 item_id text:=body->>'id';
 scope text:=coalesce(body->>'scope','public');
 sort_key text:=coalesce(body->>'sort','recent');
 query_text text:=lower(btrim(coalesce(body->>'query','')));
 access_level text:=body->>'visibility';
 cursor_at int;
 total int;
 raw jsonb;
 author_name text;
 reason_code text;
 target_id text;
 rating int;
 my_review jsonb;
begin
 if jsonb_typeof(body) is distinct from 'object' or octet_length(body::text)>605000 or op is null or
    op not in ('list','get','reviews','save','remove','use','rate','unrate','flag') then raise exception 'invalid_request'; end if;
 if coalesce(body->>'offset','0') !~ '^[0-9]{1,6}$' then raise exception 'invalid_request'; end if;
 cursor_at:=coalesce((body->>'offset')::int,0);
 if actor_id is not null and not exists(select from auth.users where id=actor_id and email_confirmed_at is not null) then actor_id:=null; end if;
 if op='list' then
   if (body-array['scope','kind','category','language','sort','offset','query'])<>'{}' or
      scope not in ('public','originals','mine','used') or length(query_text)>120 or
      sort_key not in ('rating','uses','recent') then raise exception 'invalid_request'; end if;
   if scope in ('mine','used') and actor_id is null then raise exception 'unauthorized'; end if;
   with pool as (
     select t from tracker_internal.hub_templates t
      where (case scope
        when 'mine' then t.creator=actor_id
        when 'originals' then t.creator is null and not t.held
        when 'used' then not t.held and t.access<>'private' and exists(select from tracker_internal.hub_uses u where u.template_id=t.id and u.actor=actor_id)
        else t.creator is not null and not t.held and t.access='public' end)
        and (not body ? 'kind' or t.document->>'kind'=body->>'kind')
        and (not body ? 'category' or t.document->>'category'=body->>'category')
        and (not body ? 'language' or t.document->>'language'=body->>'language')
        and (query_text='' or strpos(lower((t.document->>'name')||' '||(t.document->>'description')||' '||t.byline),query_text)>0)
      order by
        case when sort_key='rating' then (select avg(stars) from tracker_internal.hub_reviews r where r.template_id=t.id and not r.held) end desc nulls last,
        case when sort_key='uses' then (select count(*) from tracker_internal.hub_uses u where u.template_id=t.id) end desc,
        t.updated_at desc, t.id limit 25 offset cursor_at
   )
   select coalesce(jsonb_agg(tracker_internal.hub_summary(t,actor_id)),'[]') into raw from pool;
   return jsonb_build_object('items',raw-24,'more',jsonb_array_length(raw)>24);
 end if;
 if op not in ('get','reviews') then
   if actor_id is null then raise exception 'unauthorized'; end if;
   insert into tracker_internal.hub_limits as h(actor,since,writes) values(actor_id,clock_timestamp(),1)
    on conflict(actor) do update set
      since=case when h.since<now()-interval '1 hour' then now() else h.since end,
      writes=case when h.since<now()-interval '1 hour' then 1 else h.writes+1 end returning writes into total;
   if total>120 and op not in ('remove','unrate') then raise exception 'slow_down'; end if;
 end if;
 if item_id is not null then
   if length(item_id)>64 then raise exception 'not_available'; end if;
   if op in ('get','reviews') then
     select * into item from tracker_internal.hub_templates where id=item_id;
   else
     select * into item from tracker_internal.hub_templates where id=item_id for update;
   end if;
   if not found or ((item.held or item.access='private') and (item.creator is null or item.creator is distinct from actor_id) and op<>'unrate') then raise exception 'not_available'; end if;
 elsif op<>'save' then raise exception 'not_available';
 end if;
 if op='save' then
   if (body-array['id','revision','document','byline','visibility'])<>'{}' or access_level is null or access_level not in ('private','link','public') then raise exception 'invalid_request'; end if;
   author_name:=btrim(coalesce(body->>'byline',''));
   if length(author_name)>48 or author_name ~ '[[:cntrl:]@]' or author_name ~ U&'[\202A-\202E\2066-\2069]'
     or lower(author_name)='purrgress' then raise exception 'invalid_byline'; end if;
   if item_id is not null then
     if item.creator is distinct from actor_id then raise exception 'not_available'; end if;
     if item.revision::text is distinct from body->>'revision' then raise exception 'stale'; end if;
   end if;
   perform tracker_internal.assert_template(body->'document');
   if item_id is null then
     if (select count(*) from tracker_internal.hub_templates where creator=actor_id)>=100 then raise exception 'template_limit'; end if;
     insert into tracker_internal.hub_templates(id,creator,byline,access,document)
       values(gen_random_uuid()::text,actor_id,author_name,access_level,body->'document') returning * into item;
   else
     update tracker_internal.hub_templates set document=body->'document',access=access_level,byline=author_name,
      revision=revision+1,updated_at=clock_timestamp() where id=item_id returning * into item;
   end if;
   return tracker_internal.hub_summary(item,actor_id);
 elsif op='remove' then
   if item.creator is distinct from actor_id then raise exception 'not_available'; end if;
   if item.revision::text is distinct from body->>'revision' then raise exception 'stale'; end if;
   delete from tracker_internal.hub_templates where id=item_id;
   return '{"removed":true}';
 elsif op='unrate' then
   delete from tracker_internal.hub_reviews where template_id=item_id and actor=actor_id;
   return '{"removed":true}';
 elsif op='use' then
   if item.creator is distinct from actor_id then
     insert into tracker_internal.hub_uses(template_id,actor) values(item_id,actor_id) on conflict do nothing;
   end if;
   return '{"ok":true}';
 elsif op='rate' then
   if item.creator=actor_id then raise exception 'own_template'; end if;
   if not exists(select from tracker_internal.hub_uses where template_id=item_id and actor=actor_id)
     then raise exception 'use_first'; end if;
   if (body-array['id','stars','message','revision'])<>'{}' or jsonb_typeof(body->'stars') is distinct from 'number'
     or body->>'stars' !~ '^[1-5]$' or jsonb_typeof(body->'message') is distinct from 'string' or
     length(body->>'message')>600 or body->>'message' ~ U&'[\202A-\202E\2066-\2069]' then raise exception 'invalid_review'; end if;
   if item.revision::text is distinct from body->>'revision' then raise exception 'stale'; end if;
   rating:=(body->>'stars')::int;
   insert into tracker_internal.hub_reviews(template_id,actor,stars,message,revision)
     values(item_id,actor_id,rating,btrim(body->>'message'),item.revision)
     on conflict(template_id,actor) do update set stars=excluded.stars,message=excluded.message,revision=excluded.revision,updated_at=clock_timestamp();
   return '{"ok":true}';
 elsif op='flag' then
   reason_code:=body->>'reason';
   target_id:=coalesce(body->>'review','template');
   if reason_code is null or reason_code not in ('spam','privacy','unsafe','other') then raise exception 'invalid_request'; end if;
   if target_id='template' then
     if item.creator is null or item.creator=actor_id then raise exception 'not_available'; end if;
   elsif not exists(select from tracker_internal.hub_reviews where id=target_id::uuid and template_id=item_id
      and not held and actor<>actor_id) then raise exception 'not_available';
   else target_id:=target_id::uuid::text;
   end if;
   insert into tracker_internal.hub_flags(template_id,actor,target,reason) values(item_id,actor_id,target_id,reason_code)
    on conflict do nothing;
   if (select count(*) from tracker_internal.hub_flags where template_id=item_id and target=target_id)>=3 then
     if target_id='template' then update tracker_internal.hub_templates set held=true where id=item_id;
     else update tracker_internal.hub_reviews set held=true where template_id=item_id and id=target_id::uuid; end if;
   end if;
   return '{"ok":true}';
 end if;
 if op='reviews' then
    if (body-array['id','offset','stars'])<>'{}' or
      (body ? 'stars' and (jsonb_typeof(body->'stars')<>'number' or body->>'stars' !~ '^[1-5]$'))
      then raise exception 'invalid_request'; end if;
    rating:=(body->>'stars')::int;
 elsif op<>'get' or (body-array['id','offset'])<>'{}' then raise exception 'invalid_request';
 end if;
 select jsonb_build_object('id',r.id,'stars',r.stars,'message',r.message,'revision',r.revision,'updated',r.updated_at,'held',r.held)
  into my_review from tracker_internal.hub_reviews r where r.template_id=item_id and r.actor=actor_id;
 select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'stars',r.stars,'message',r.message,
    'revision',r.revision,'updated',r.updated_at)),'[]') into raw
   from (select * from tracker_internal.hub_reviews where template_id=item_id and not held and message<>''
     and actor is distinct from actor_id and (rating is null or stars=rating)
     order by updated_at desc,id limit 13 offset cursor_at) r;
 if op='reviews' then
   return jsonb_build_object('reviews',raw-12,'more',jsonb_array_length(raw)>12);
 end if;
 return tracker_internal.hub_summary(item,actor_id)||jsonb_build_object('document',item.document,
   'reviews',raw-12,'more',jsonb_array_length(raw)>12,'myReview',my_review);
end $$;

create function public.purrgress_templates(op text, body jsonb default '{}'::jsonb) returns jsonb
language sql security invoker set search_path='' as $$
  select purrgress_catalog.request(op,body)
$$;
revoke all on function tracker_internal.assert_template(jsonb),tracker_internal.hub_summary(tracker_internal.hub_templates,uuid),
 purrgress_catalog.request(text,jsonb),public.purrgress_templates(text,jsonb) from public,anon,authenticated;
grant usage on schema purrgress_catalog to anon,authenticated;
grant execute on function purrgress_catalog.request(text,jsonb),public.purrgress_templates(text,jsonb) to anon,authenticated;

commit;
