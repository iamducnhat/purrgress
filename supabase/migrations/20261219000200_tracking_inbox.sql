-- 0.4 • Generated from supabase/sql by scripts/migration.mjs. Apply once after 0.3.

begin;

set local search_path = pg_catalog;

-- A person's role on a plan (e.g. Photographer) and their access level are independent.
-- A contributor still needs an assignment identity, never implicit write access.
alter table tracker_internal.project_memberships drop constraint project_memberships_check,
  add constraint contributor_requires_person check (role<>'contributor' or person_id is not null);
alter table tracker_internal.project_invitations drop constraint project_invitations_check,
  add column pair_user uuid references auth.users(id) on delete cascade,
  add column created_at timestamptz not null default now(),
  add constraint invitation_requires_person check ((role<>'contributor' and pair_user is null) or person_id is not null);
create index pending_by_recipient on tracker_internal.project_invitations(email_hash,expires_at)
  where revoked_at is null and accepted_at is null;
create index pending_by_account on tracker_internal.project_invitations(pair_user,expires_at)
  where revoked_at is null and accepted_at is null and pair_user is not null;

create table tracker_internal.activity (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null,
  recipient uuid not null,
  actor uuid references auth.users(id) on delete set null,
  kind text not null check (kind in ('joined','paired','declined','unpaired','assigned','ready','updated','progress','completed','reopened','archived','restored','milestone')),
  task_id text,
  subject text,
  summary text,
  created_at timestamptz not null default clock_timestamp(),
  read_at timestamptz,
  foreign key (project_id,recipient) references tracker_internal.project_memberships(project_id,user_id) on delete cascade
);
alter table tracker_internal.activity enable row level security;
create index inbox_by_user on tracker_internal.activity(recipient,created_at desc,id desc);
create index unread_by_user on tracker_internal.activity(recipient,created_at desc,id desc) where read_at is null;
create index inbox_memberships on tracker_internal.activity(project_id,recipient);

create view tracker_internal.subtasks with (security_invoker=true) as
  select t.workspace_id,t.project_id,t.task_id,p->>'id' subtask_id,ord position,
    p->>'kind' kind,p->>'title' title,p->>'group' group_label,p->>'unit' unit,
    (p->'steps')::int steps,(p->'value')::int value
  from tracker_internal.tasks t cross join lateral
    jsonb_array_elements(t.detail->'subtasks') with ordinality s(p,ord);

create or replace function tracker_internal.rollup(pieces jsonb) returns text
language sql immutable set search_path='' as $$
  select case when bool_and(part->'value'=part->'steps') then 'done'
    when bool_or((part->'value')::numeric>0) then 'in_progress' else 'todo' end
  from jsonb_array_elements(pieces) part
$$;

create or replace function tracker_internal.post_activity(pid uuid, who uuid, event text, title text default null,
   task text default null, info text default null) returns void
language plpgsql set search_path='' as $$
declare sender uuid:=auth.uid();
begin
  if who is null or who=sender then return; end if;
  -- Coalesce consecutive, still-unread changes to a single task for this recipient.
  if task is not null and event in ('progress','completed','reopened','updated') then
    delete from tracker_internal.activity a where a.recipient=who and a.project_id=pid
      and a.actor=sender and a.task_id=task and a.read_at is null
      and a.kind in ('progress','completed','reopened','updated')
      and a.created_at>clock_timestamp()-interval '10 minutes';
  end if;
  insert into tracker_internal.activity(project_id,recipient,actor,kind,task_id,subject,summary)
    values(pid,who,sender,event,task,left(title,240),left(info,220));
end $$;

-- The closed subset below covers exactly the keywords in the pinned v1 contract.
-- The build script refuses an unknown keyword. No remote schema resolution.
create or replace function tracker_internal.shape(v jsonb, rule jsonb) returns boolean
language plpgsql immutable set search_path='' as $$
declare kind text := jsonb_typeof(v); s text; k text; x jsonb; n int;
begin
  if v is null or rule is null then return false; end if;
  if rule ? 'const' then return v=rule->'const'; end if;
  if rule ? 'anyOf' then
    for x in select value from jsonb_array_elements(rule->'anyOf') loop
      if tracker_internal.shape(v,x) then return true; end if;
    end loop;
    return false;
  end if;
  if kind='number' then
    return rule->>'type'='integer' and v::numeric=trunc(v::numeric) and
           v::numeric between (rule->>'minimum')::numeric and (rule->>'maximum')::numeric;
  end if;
  if kind is distinct from rule->>'type' then return false; end if;
  if rule ? 'enum' and not ((rule->'enum') @> jsonb_build_array(v)) then return false; end if;
  if kind='string' then
    s:=v#>>'{}';
    if btrim(s,E'\t\n\u000b\f\r \u001c\u001d\u001e\u001f\u0085\u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000')='' then return false; end if;
    if char_length(s)<(rule->>'minLength')::int or char_length(s)>(rule->>'maxLength')::int then return false; end if;
    if rule ? 'pattern' and s collate "C" !~ (rule->>'pattern') then return false; end if;
    if rule->>'format'='date' then
      begin
        if to_char(s::date,'YYYY-MM-DD')<>s then return false; end if;
      exception when data_exception then return false;
      end;
    end if;
  elsif kind='object' then
    if not (v ?& array(select jsonb_array_elements_text(rule->'required'))) then return false; end if;
    for k,x in select * from jsonb_each(v) loop
      if tracker_internal.shape(x,rule->'properties'->k) is not true then return false; end if;
    end loop;
  elsif kind='array' then
    n:=jsonb_array_length(v);
    if n<(rule->>'minItems')::int or n>(rule->>'maxItems')::int then return false; end if;
    if rule->>'uniqueItems'='true' and (select count(distinct value) from jsonb_array_elements(v))<>n then return false; end if;
    for x in select value from jsonb_array_elements(v) loop
      if tracker_internal.shape(x,rule->'items') is not true then return false; end if;
    end loop;
  end if;
  return true;
end $$;

create or replace function tracker_internal.assert_plan(doc jsonb) returns void
language plpgsql set search_path='' as $$
declare
  spec constant jsonb := case when doc->>'schemaVersion'='1.1'
    then $tracking${"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"urn:progress-tracker:project-plan:1.1","title":"Project plan 1.1","type":"object","properties":{"schemaVersion":{"const":"1.1"},"project":{"type":"object","properties":{"name":{"type":"string","minLength":1,"maxLength":160},"objective":{"type":"string","minLength":1,"maxLength":4000},"successCriteria":{"type":"array","items":{"type":"string","minLength":1,"maxLength":1000},"minItems":1,"maxItems":100},"language":{"type":"string","enum":["vi","en"]},"timeZone":{"type":"string","minLength":1,"maxLength":100},"startDate":{"type":"string","pattern":"^[0-9]{4}-[0-9]{2}-[0-9]{2}$","format":"date"},"endDate":{"type":"string","pattern":"^[0-9]{4}-[0-9]{2}-[0-9]{2}$","format":"date"},"cadence":{"type":"string","enum":["week","sprint","month","phase","custom"]}},"required":["name","objective","successCriteria","language","timeZone","startDate","endDate","cadence"],"additionalProperties":false},"periods":{"type":"array","items":{"type":"object","properties":{"id":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"label":{"type":"string","minLength":1,"maxLength":160},"startDate":{"type":"string","pattern":"^[0-9]{4}-[0-9]{2}-[0-9]{2}$","format":"date"},"endDate":{"type":"string","pattern":"^[0-9]{4}-[0-9]{2}-[0-9]{2}$","format":"date"}},"required":["id","label","startDate","endDate"],"additionalProperties":false},"minItems":1,"maxItems":200},"people":{"type":"array","items":{"type":"object","properties":{"id":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"name":{"type":"string","minLength":1,"maxLength":160},"role":{"type":"string","minLength":1,"maxLength":160},"capacityMinutesPerWeek":{"anyOf":[{"type":"integer","minimum":0,"maximum":1000000},{"type":"null"}]}},"required":["id","name","role","capacityMinutesPerWeek"],"additionalProperties":false},"minItems":0,"maxItems":200},"goals":{"type":"array","items":{"type":"object","properties":{"id":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"name":{"type":"string","minLength":1,"maxLength":160},"successCriteria":{"type":"string","minLength":1,"maxLength":1000}},"required":["id","name","successCriteria"],"additionalProperties":false},"minItems":1,"maxItems":100},"milestones":{"type":"array","items":{"type":"object","properties":{"id":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"periodId":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"name":{"type":"string","minLength":1,"maxLength":160},"criteria":{"type":"string","minLength":1,"maxLength":2000},"dueDate":{"anyOf":[{"type":"string","pattern":"^[0-9]{4}-[0-9]{2}-[0-9]{2}$","format":"date"},{"type":"null"}]},"taskIds":{"type":"array","items":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"minItems":0,"maxItems":2000,"uniqueItems":true}},"required":["id","periodId","name","criteria","dueDate","taskIds"],"additionalProperties":false},"minItems":0,"maxItems":500},"tasks":{"type":"array","items":{"type":"object","properties":{"id":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"title":{"type":"string","minLength":1,"maxLength":200},"description":{"type":"string","minLength":1,"maxLength":4000},"periodId":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"goalId":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"priority":{"type":"string","enum":["P0","P1","P2"]},"status":{"type":"string","enum":["todo","in_progress","done"]},"assigneeIds":{"type":"array","items":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"minItems":0,"maxItems":200,"uniqueItems":true},"dependsOn":{"type":"array","items":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"minItems":0,"maxItems":50,"uniqueItems":true},"inputs":{"type":"array","items":{"type":"object","properties":{"title":{"type":"string","minLength":1,"maxLength":160},"details":{"type":"string","minLength":1,"maxLength":3000}},"required":["title","details"],"additionalProperties":false},"minItems":0,"maxItems":100},"outputs":{"type":"array","items":{"type":"object","properties":{"title":{"type":"string","minLength":1,"maxLength":160},"details":{"type":"string","minLength":1,"maxLength":3000}},"required":["title","details"],"additionalProperties":false},"minItems":0,"maxItems":100},"definitionOfDone":{"type":"string","minLength":1,"maxLength":3000},"dueDate":{"anyOf":[{"type":"string","pattern":"^[0-9]{4}-[0-9]{2}-[0-9]{2}$","format":"date"},{"type":"null"}]},"effortMinutes":{"anyOf":[{"type":"integer","minimum":0,"maximum":1000000},{"type":"null"}]},"subtasks":{"type":"array","minItems":1,"maxItems":100,"items":{"type":"object","properties":{"id":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"title":{"type":"string","minLength":1,"maxLength":160},"kind":{"type":"string","enum":["check","slider"]},"steps":{"type":"integer","minimum":1,"maximum":10000},"value":{"type":"integer","minimum":0,"maximum":10000},"group":{"type":"string","minLength":1,"maxLength":80},"unit":{"type":"string","minLength":1,"maxLength":32}},"required":["id","title","kind","steps","value"],"additionalProperties":false}}},"required":["id","title","description","periodId","goalId","priority","status","assigneeIds","dependsOn","inputs","outputs","definitionOfDone","dueDate","effortMinutes"],"additionalProperties":false},"minItems":0,"maxItems":2000}},"required":["schemaVersion","project","periods","people","goals","milestones","tasks"],"additionalProperties":false}$tracking$::jsonb else $schema${"$schema":"https://json-schema.org/draft/2020-12/schema","$id":"urn:progress-tracker:project-plan:1.0","title":"Project plan 1.0","type":"object","properties":{"schemaVersion":{"const":"1.0"},"project":{"type":"object","properties":{"name":{"type":"string","minLength":1,"maxLength":160},"objective":{"type":"string","minLength":1,"maxLength":4000},"successCriteria":{"type":"array","items":{"type":"string","minLength":1,"maxLength":1000},"minItems":1,"maxItems":100},"language":{"type":"string","enum":["vi","en"]},"timeZone":{"type":"string","minLength":1,"maxLength":100},"startDate":{"type":"string","pattern":"^[0-9]{4}-[0-9]{2}-[0-9]{2}$","format":"date"},"endDate":{"type":"string","pattern":"^[0-9]{4}-[0-9]{2}-[0-9]{2}$","format":"date"},"cadence":{"type":"string","enum":["week","sprint","month","phase","custom"]}},"required":["name","objective","successCriteria","language","timeZone","startDate","endDate","cadence"],"additionalProperties":false},"periods":{"type":"array","items":{"type":"object","properties":{"id":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"label":{"type":"string","minLength":1,"maxLength":160},"startDate":{"type":"string","pattern":"^[0-9]{4}-[0-9]{2}-[0-9]{2}$","format":"date"},"endDate":{"type":"string","pattern":"^[0-9]{4}-[0-9]{2}-[0-9]{2}$","format":"date"}},"required":["id","label","startDate","endDate"],"additionalProperties":false},"minItems":1,"maxItems":200},"people":{"type":"array","items":{"type":"object","properties":{"id":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"name":{"type":"string","minLength":1,"maxLength":160},"role":{"type":"string","minLength":1,"maxLength":160},"capacityMinutesPerWeek":{"anyOf":[{"type":"integer","minimum":0,"maximum":1000000},{"type":"null"}]}},"required":["id","name","role","capacityMinutesPerWeek"],"additionalProperties":false},"minItems":0,"maxItems":200},"goals":{"type":"array","items":{"type":"object","properties":{"id":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"name":{"type":"string","minLength":1,"maxLength":160},"successCriteria":{"type":"string","minLength":1,"maxLength":1000}},"required":["id","name","successCriteria"],"additionalProperties":false},"minItems":1,"maxItems":100},"milestones":{"type":"array","items":{"type":"object","properties":{"id":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"periodId":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"name":{"type":"string","minLength":1,"maxLength":160},"criteria":{"type":"string","minLength":1,"maxLength":2000},"dueDate":{"anyOf":[{"type":"string","pattern":"^[0-9]{4}-[0-9]{2}-[0-9]{2}$","format":"date"},{"type":"null"}]},"taskIds":{"type":"array","items":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"minItems":0,"maxItems":2000,"uniqueItems":true}},"required":["id","periodId","name","criteria","dueDate","taskIds"],"additionalProperties":false},"minItems":0,"maxItems":500},"tasks":{"type":"array","items":{"type":"object","properties":{"id":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"title":{"type":"string","minLength":1,"maxLength":200},"description":{"type":"string","minLength":1,"maxLength":4000},"periodId":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"goalId":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"priority":{"type":"string","enum":["P0","P1","P2"]},"status":{"type":"string","enum":["todo","in_progress","done"]},"assigneeIds":{"type":"array","items":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"minItems":0,"maxItems":200,"uniqueItems":true},"dependsOn":{"type":"array","items":{"type":"string","minLength":1,"maxLength":64,"pattern":"^[a-z][a-z0-9_-]*$"},"minItems":0,"maxItems":50,"uniqueItems":true},"inputs":{"type":"array","items":{"type":"object","properties":{"title":{"type":"string","minLength":1,"maxLength":160},"details":{"type":"string","minLength":1,"maxLength":3000}},"required":["title","details"],"additionalProperties":false},"minItems":0,"maxItems":100},"outputs":{"type":"array","items":{"type":"object","properties":{"title":{"type":"string","minLength":1,"maxLength":160},"details":{"type":"string","minLength":1,"maxLength":3000}},"required":["title","details"],"additionalProperties":false},"minItems":0,"maxItems":100},"definitionOfDone":{"type":"string","minLength":1,"maxLength":3000},"dueDate":{"anyOf":[{"type":"string","pattern":"^[0-9]{4}-[0-9]{2}-[0-9]{2}$","format":"date"},{"type":"null"}]},"effortMinutes":{"anyOf":[{"type":"integer","minimum":0,"maximum":1000000},{"type":"null"}]}},"required":["id","title","description","periodId","goalId","priority","status","assigneeIds","dependsOn","inputs","outputs","definitionOfDone","dueDate","effortMinutes"],"additionalProperties":false},"minItems":0,"maxItems":2000}},"required":["schemaVersion","project","periods","people","goals","milestones","tasks"],"additionalProperties":false}$schema$::jsonb end;
  zones constant jsonb := $zones$["Africa/Abidjan","Africa/Accra","Africa/Addis_Ababa","Africa/Algiers","Africa/Asmara","Africa/Asmera","Africa/Bamako","Africa/Bangui","Africa/Banjul","Africa/Bissau","Africa/Blantyre","Africa/Brazzaville","Africa/Bujumbura","Africa/Cairo","Africa/Casablanca","Africa/Ceuta","Africa/Conakry","Africa/Dakar","Africa/Dar_es_Salaam","Africa/Djibouti","Africa/Douala","Africa/El_Aaiun","Africa/Freetown","Africa/Gaborone","Africa/Harare","Africa/Johannesburg","Africa/Juba","Africa/Kampala","Africa/Khartoum","Africa/Kigali","Africa/Kinshasa","Africa/Lagos","Africa/Libreville","Africa/Lome","Africa/Luanda","Africa/Lubumbashi","Africa/Lusaka","Africa/Malabo","Africa/Maputo","Africa/Maseru","Africa/Mbabane","Africa/Mogadishu","Africa/Monrovia","Africa/Nairobi","Africa/Ndjamena","Africa/Niamey","Africa/Nouakchott","Africa/Ouagadougou","Africa/Porto-Novo","Africa/Sao_Tome","Africa/Timbuktu","Africa/Tripoli","Africa/Tunis","Africa/Windhoek","America/Adak","America/Anchorage","America/Anguilla","America/Antigua","America/Araguaina","America/Argentina/Buenos_Aires","America/Argentina/Catamarca","America/Argentina/ComodRivadavia","America/Argentina/Cordoba","America/Argentina/Jujuy","America/Argentina/La_Rioja","America/Argentina/Mendoza","America/Argentina/Rio_Gallegos","America/Argentina/Salta","America/Argentina/San_Juan","America/Argentina/San_Luis","America/Argentina/Tucuman","America/Argentina/Ushuaia","America/Aruba","America/Asuncion","America/Atikokan","America/Atka","America/Bahia","America/Bahia_Banderas","America/Barbados","America/Belem","America/Belize","America/Blanc-Sablon","America/Boa_Vista","America/Bogota","America/Boise","America/Buenos_Aires","America/Cambridge_Bay","America/Campo_Grande","America/Cancun","America/Caracas","America/Catamarca","America/Cayenne","America/Cayman","America/Chicago","America/Chihuahua","America/Ciudad_Juarez","America/Coral_Harbour","America/Cordoba","America/Costa_Rica","America/Coyhaique","America/Creston","America/Cuiaba","America/Curacao","America/Danmarkshavn","America/Dawson","America/Dawson_Creek","America/Denver","America/Detroit","America/Dominica","America/Edmonton","America/Eirunepe","America/El_Salvador","America/Ensenada","America/Fort_Nelson","America/Fort_Wayne","America/Fortaleza","America/Glace_Bay","America/Godthab","America/Goose_Bay","America/Grand_Turk","America/Grenada","America/Guadeloupe","America/Guatemala","America/Guayaquil","America/Guyana","America/Halifax","America/Havana","America/Hermosillo","America/Indiana/Indianapolis","America/Indiana/Knox","America/Indiana/Marengo","America/Indiana/Petersburg","America/Indiana/Tell_City","America/Indiana/Vevay","America/Indiana/Vincennes","America/Indiana/Winamac","America/Indianapolis","America/Inuvik","America/Iqaluit","America/Jamaica","America/Jujuy","America/Juneau","America/Kentucky/Louisville","America/Kentucky/Monticello","America/Knox_IN","America/Kralendijk","America/La_Paz","America/Lima","America/Los_Angeles","America/Louisville","America/Lower_Princes","America/Maceio","America/Managua","America/Manaus","America/Marigot","America/Martinique","America/Matamoros","America/Mazatlan","America/Mendoza","America/Menominee","America/Merida","America/Metlakatla","America/Mexico_City","America/Miquelon","America/Moncton","America/Monterrey","America/Montevideo","America/Montreal","America/Montserrat","America/Nassau","America/New_York","America/Nipigon","America/Nome","America/Noronha","America/North_Dakota/Beulah","America/North_Dakota/Center","America/North_Dakota/New_Salem","America/Nuuk","America/Ojinaga","America/Panama","America/Pangnirtung","America/Paramaribo","America/Phoenix","America/Port-au-Prince","America/Port_of_Spain","America/Porto_Acre","America/Porto_Velho","America/Puerto_Rico","America/Punta_Arenas","America/Rainy_River","America/Rankin_Inlet","America/Recife","America/Regina","America/Resolute","America/Rio_Branco","America/Rosario","America/Santa_Isabel","America/Santarem","America/Santiago","America/Santo_Domingo","America/Sao_Paulo","America/Scoresbysund","America/Shiprock","America/Sitka","America/St_Barthelemy","America/St_Johns","America/St_Kitts","America/St_Lucia","America/St_Thomas","America/St_Vincent","America/Swift_Current","America/Tegucigalpa","America/Thule","America/Thunder_Bay","America/Tijuana","America/Toronto","America/Tortola","America/Vancouver","America/Virgin","America/Whitehorse","America/Winnipeg","America/Yakutat","America/Yellowknife","Antarctica/Casey","Antarctica/Davis","Antarctica/DumontDUrville","Antarctica/Macquarie","Antarctica/Mawson","Antarctica/McMurdo","Antarctica/Palmer","Antarctica/Rothera","Antarctica/South_Pole","Antarctica/Syowa","Antarctica/Troll","Antarctica/Vostok","Arctic/Longyearbyen","Asia/Aden","Asia/Almaty","Asia/Amman","Asia/Anadyr","Asia/Aqtau","Asia/Aqtobe","Asia/Ashgabat","Asia/Ashkhabad","Asia/Atyrau","Asia/Baghdad","Asia/Bahrain","Asia/Baku","Asia/Bangkok","Asia/Barnaul","Asia/Beirut","Asia/Bishkek","Asia/Brunei","Asia/Calcutta","Asia/Chita","Asia/Choibalsan","Asia/Chongqing","Asia/Chungking","Asia/Colombo","Asia/Dacca","Asia/Damascus","Asia/Dhaka","Asia/Dili","Asia/Dubai","Asia/Dushanbe","Asia/Famagusta","Asia/Gaza","Asia/Harbin","Asia/Hebron","Asia/Ho_Chi_Minh","Asia/Hong_Kong","Asia/Hovd","Asia/Irkutsk","Asia/Istanbul","Asia/Jakarta","Asia/Jayapura","Asia/Jerusalem","Asia/Kabul","Asia/Kamchatka","Asia/Karachi","Asia/Kashgar","Asia/Kathmandu","Asia/Katmandu","Asia/Khandyga","Asia/Kolkata","Asia/Krasnoyarsk","Asia/Kuala_Lumpur","Asia/Kuching","Asia/Kuwait","Asia/Macao","Asia/Macau","Asia/Magadan","Asia/Makassar","Asia/Manila","Asia/Muscat","Asia/Nicosia","Asia/Novokuznetsk","Asia/Novosibirsk","Asia/Omsk","Asia/Oral","Asia/Phnom_Penh","Asia/Pontianak","Asia/Pyongyang","Asia/Qatar","Asia/Qostanay","Asia/Qyzylorda","Asia/Rangoon","Asia/Riyadh","Asia/Saigon","Asia/Sakhalin","Asia/Samarkand","Asia/Seoul","Asia/Shanghai","Asia/Singapore","Asia/Srednekolymsk","Asia/Taipei","Asia/Tashkent","Asia/Tbilisi","Asia/Tehran","Asia/Tel_Aviv","Asia/Thimbu","Asia/Thimphu","Asia/Tokyo","Asia/Tomsk","Asia/Ujung_Pandang","Asia/Ulaanbaatar","Asia/Ulan_Bator","Asia/Urumqi","Asia/Ust-Nera","Asia/Vientiane","Asia/Vladivostok","Asia/Yakutsk","Asia/Yangon","Asia/Yekaterinburg","Asia/Yerevan","Atlantic/Azores","Atlantic/Bermuda","Atlantic/Canary","Atlantic/Cape_Verde","Atlantic/Faeroe","Atlantic/Faroe","Atlantic/Jan_Mayen","Atlantic/Madeira","Atlantic/Reykjavik","Atlantic/South_Georgia","Atlantic/St_Helena","Atlantic/Stanley","Australia/ACT","Australia/Adelaide","Australia/Brisbane","Australia/Broken_Hill","Australia/Canberra","Australia/Currie","Australia/Darwin","Australia/Eucla","Australia/Hobart","Australia/LHI","Australia/Lindeman","Australia/Lord_Howe","Australia/Melbourne","Australia/NSW","Australia/North","Australia/Perth","Australia/Queensland","Australia/South","Australia/Sydney","Australia/Tasmania","Australia/Victoria","Australia/West","Australia/Yancowinna","Brazil/Acre","Brazil/DeNoronha","Brazil/East","Brazil/West","CET","CST6CDT","Canada/Atlantic","Canada/Central","Canada/Eastern","Canada/Mountain","Canada/Newfoundland","Canada/Pacific","Canada/Saskatchewan","Canada/Yukon","Chile/Continental","Chile/EasterIsland","Cuba","EET","EST","EST5EDT","Egypt","Eire","Etc/GMT","Etc/GMT+0","Etc/GMT+1","Etc/GMT+10","Etc/GMT+11","Etc/GMT+12","Etc/GMT+2","Etc/GMT+3","Etc/GMT+4","Etc/GMT+5","Etc/GMT+6","Etc/GMT+7","Etc/GMT+8","Etc/GMT+9","Etc/GMT-0","Etc/GMT-1","Etc/GMT-10","Etc/GMT-11","Etc/GMT-12","Etc/GMT-13","Etc/GMT-14","Etc/GMT-2","Etc/GMT-3","Etc/GMT-4","Etc/GMT-5","Etc/GMT-6","Etc/GMT-7","Etc/GMT-8","Etc/GMT-9","Etc/GMT0","Etc/Greenwich","Etc/UCT","Etc/UTC","Etc/Universal","Etc/Zulu","Europe/Amsterdam","Europe/Andorra","Europe/Astrakhan","Europe/Athens","Europe/Belfast","Europe/Belgrade","Europe/Berlin","Europe/Bratislava","Europe/Brussels","Europe/Bucharest","Europe/Budapest","Europe/Busingen","Europe/Chisinau","Europe/Copenhagen","Europe/Dublin","Europe/Gibraltar","Europe/Guernsey","Europe/Helsinki","Europe/Isle_of_Man","Europe/Istanbul","Europe/Jersey","Europe/Kaliningrad","Europe/Kiev","Europe/Kirov","Europe/Kyiv","Europe/Lisbon","Europe/Ljubljana","Europe/London","Europe/Luxembourg","Europe/Madrid","Europe/Malta","Europe/Mariehamn","Europe/Minsk","Europe/Monaco","Europe/Moscow","Europe/Nicosia","Europe/Oslo","Europe/Paris","Europe/Podgorica","Europe/Prague","Europe/Riga","Europe/Rome","Europe/Samara","Europe/San_Marino","Europe/Sarajevo","Europe/Saratov","Europe/Simferopol","Europe/Skopje","Europe/Sofia","Europe/Stockholm","Europe/Tallinn","Europe/Tirane","Europe/Tiraspol","Europe/Ulyanovsk","Europe/Uzhgorod","Europe/Vaduz","Europe/Vatican","Europe/Vienna","Europe/Vilnius","Europe/Volgograd","Europe/Warsaw","Europe/Zagreb","Europe/Zaporozhye","Europe/Zurich","GB","GB-Eire","GMT","GMT+0","GMT-0","GMT0","Greenwich","HST","Hongkong","Iceland","Indian/Antananarivo","Indian/Chagos","Indian/Christmas","Indian/Cocos","Indian/Comoro","Indian/Kerguelen","Indian/Mahe","Indian/Maldives","Indian/Mauritius","Indian/Mayotte","Indian/Reunion","Iran","Israel","Jamaica","Japan","Kwajalein","Libya","MET","MST","MST7MDT","Mexico/BajaNorte","Mexico/BajaSur","Mexico/General","NZ","NZ-CHAT","Navajo","PRC","PST8PDT","Pacific/Apia","Pacific/Auckland","Pacific/Bougainville","Pacific/Chatham","Pacific/Chuuk","Pacific/Easter","Pacific/Efate","Pacific/Enderbury","Pacific/Fakaofo","Pacific/Fiji","Pacific/Funafuti","Pacific/Galapagos","Pacific/Gambier","Pacific/Guadalcanal","Pacific/Guam","Pacific/Honolulu","Pacific/Johnston","Pacific/Kanton","Pacific/Kiritimati","Pacific/Kosrae","Pacific/Kwajalein","Pacific/Majuro","Pacific/Marquesas","Pacific/Midway","Pacific/Nauru","Pacific/Niue","Pacific/Norfolk","Pacific/Noumea","Pacific/Pago_Pago","Pacific/Palau","Pacific/Pitcairn","Pacific/Pohnpei","Pacific/Ponape","Pacific/Port_Moresby","Pacific/Rarotonga","Pacific/Saipan","Pacific/Samoa","Pacific/Tahiti","Pacific/Tarawa","Pacific/Tongatapu","Pacific/Truk","Pacific/Wake","Pacific/Wallis","Pacific/Yap","Poland","Portugal","ROC","ROK","Singapore","Turkey","UCT","US/Alaska","US/Aleutian","US/Arizona","US/Central","US/East-Indiana","US/Eastern","US/Hawaii","US/Indiana-Starke","US/Michigan","US/Mountain","US/Pacific","US/Samoa","UTC","Universal","W-SU","WET","Zulu"]$zones$;
  part text; item jsonb; task jsonb; prev jsonb; pred text; pnum int; slot int; prev_end date;
  first_day date; last_day date; ids jsonb; periods jsonb; people jsonb; goals jsonb; successors jsonb;
  work jsonb; task_count int; degree int[]; queue int[]:='{}'; cursor_at int:=1; idx int; child int; num int:=0;
begin
  if jsonb_typeof(doc) is distinct from 'object' or octet_length(doc::text)>2621440
    or tracker_internal.shape(doc,spec) is not true then raise exception 'invalid_shape'; end if;
  first_day:=(doc#>>'{project,startDate}')::date;
  last_day:=(doc#>>'{project,endDate}')::date;
  if first_day>last_day or not (zones ? (doc#>>'{project,timeZone}')) then raise exception 'invalid_calendar'; end if;
  foreach part in array array['periods','goals','people','tasks','milestones'] loop
    select coalesce(jsonb_object_agg(value->>'id',ord),'{}') into ids
      from jsonb_array_elements(doc->part) with ordinality as a(value,ord);
    if (select count(*) from jsonb_object_keys(ids))<>jsonb_array_length(doc->part) then raise exception 'duplicate_id'; end if;
    case part when 'periods' then periods:=ids; when 'people' then people:=ids; when 'goals' then goals:=ids; when 'tasks' then work:=ids; else null; end case;
  end loop;
  for item in select value from jsonb_array_elements(doc->'periods') loop
    if (item->>'startDate')::date not between first_day and last_day or (item->>'endDate')::date not between (item->>'startDate')::date and last_day
      or (item->>'startDate')::date<=prev_end then raise exception 'invalid_period'; end if;
    prev_end:=(item->>'endDate')::date;
  end loop;
  task_count:=jsonb_array_length(doc->'tasks');
  degree:=array_fill(0,array[task_count]);
  for task in select value from jsonb_array_elements(doc->'tasks') loop
    if task ? 'subtasks' then
      if (select count(distinct piece->>'id') from jsonb_array_elements(task->'subtasks') piece)
           <>jsonb_array_length(task->'subtasks') then raise exception 'duplicate_id'; end if;
      if exists(select from jsonb_array_elements(task->'subtasks') piece where
          ((piece->>'kind'='check') is distinct from ((piece->'steps')::numeric=1)) or
          (piece->>'kind'='check' and piece ? 'unit') or
          (piece->'value')::numeric>(piece->'steps')::numeric)
          or task->>'status' is distinct from tracker_internal.rollup(task->'subtasks')
        then raise exception 'invalid_progress'; end if;
    end if;
    idx:=(work->>(task->>'id'))::int;
    pnum:=(periods->>(task->>'periodId'))::int;
    if pnum is null or not (goals ? (task->>'goalId')) or
       not (people ?& array(select jsonb_array_elements_text(task->'assigneeIds'))) then raise exception 'invalid_reference'; end if;
    if (task->>'dueDate')::date not between first_day and last_day then raise exception 'invalid_date'; end if;
    degree[idx]:=jsonb_array_length(task->'dependsOn');
    num:=num+degree[idx];
    if num>10000 then raise exception 'edge_limit'; end if;
    if degree[idx]=0 then queue:=array_append(queue,idx); end if;
    for pred in select jsonb_array_elements_text(task->'dependsOn') loop
      prev:=doc->'tasks'->((work->>pred)::int-1);
      if prev is null or (periods->>(prev->>'periodId'))::int>pnum then raise exception 'invalid_dependency'; end if;
      if task->>'status'<>'todo' and prev->>'status'<>'done' then raise exception 'blocked'; end if;
    end loop;
  end loop;
  -- Kahn's algorithm. No path enumeration or recursion through user task depth.
  select coalesce(jsonb_object_agg(parent,children),'{}') into successors from (
    select edge.parent,jsonb_agg(ord) children
    from jsonb_array_elements(doc->'tasks') with ordinality as a(j,ord)
    cross join lateral jsonb_array_elements_text(j->'dependsOn') as edge(parent)
    group by edge.parent
  ) as graph;
  while cursor_at<=cardinality(queue) loop
    pred:=doc->'tasks'->(queue[cursor_at]-1)->>'id';
    for child in select value::int from jsonb_array_elements_text(successors->pred) loop
      degree[child]:=degree[child]-1;
      if degree[child]=0 then queue:=array_append(queue,child); end if;
    end loop;
    cursor_at:=cursor_at+1;
  end loop;
  if cardinality(queue)<>task_count then raise exception 'cycle'; end if;
  for item in select value from jsonb_array_elements(doc->'milestones') loop
    slot:=(periods->>(item->>'periodId'))::int;
    if slot is null or (item->>'dueDate')::date not between first_day and last_day then raise exception 'invalid_milestone'; end if;
    for pred in select jsonb_array_elements_text(item->'taskIds') loop
      task:=doc->'tasks'->((work->>pred)::int-1);
      if task is null or (periods->>(task->>'periodId'))::int>slot then raise exception 'invalid_milestone'; end if;
    end loop;
  end loop;
end $$;

-- Expose only a small, versioned command surface. Private operators consume
-- auth.uid() directly and never trust an actor or role supplied by a browser.
create or replace function tracker_internal.access_for(pid uuid)
returns tracker_internal.project_memberships
language sql stable security definer set search_path='' as $$
  select pm from tracker_internal.project_memberships pm
  where pm.project_id=pid and pm.user_id=auth.uid()
$$;
create or replace function tracker_internal.limits(wid uuid)
returns tracker_internal.subscription_plans
language sql stable set search_path='' as $$
  select pl from tracker_internal.subscription_plans pl
  join tracker_internal.subscriptions s on s.workspace_id=wid
  where (pl.code,pl.revision)=
    (case when s.valid_until<=now() then 'free' else s.plan_code end,
     case when s.valid_until<=now() then 1 else s.plan_revision end)
$$;

create or replace function tracker_internal.ensure_account(actor uuid) returns uuid
language plpgsql set search_path='' as $$
declare wid uuid;
begin
  insert into tracker_internal.profiles(id,display_name) values(actor,'Member') on conflict do nothing;
  insert into tracker_internal.workspaces(name,created_by) values('Personal',actor)
    on conflict do nothing returning id into wid;
  if wid is not null then
    insert into tracker_internal.workspace_memberships(workspace_id,user_id,role) values(wid,actor,'owner');
    insert into tracker_internal.subscriptions(workspace_id) values(wid);
  else
    select id into wid from tracker_internal.workspaces where created_by=actor;
  end if;
  return wid;
end $$;

-- Return just the task a person can pick up. Do not ship every board or any
-- document text to render the library. This follows the order in board/view.ts.
create or replace function tracker_internal.pick_task(plan jsonb, person text) returns jsonb
language sql stable set search_path='' as $$
  with items as materialized (
    select t, pos from jsonb_array_elements(plan->'tasks') with ordinality as a(t,pos)
  ), completed as (
    select coalesce(jsonb_object_agg(t->>'id',true),'{}'::jsonb) ids
    from items where t->>'status'='done'
  ), choices as (
    select t,pos,c.ord,c.period->>'label' label,
      case when t->>'status'='in_progress' then 0
        when exists(select 1 from jsonb_array_elements_text(t->'dependsOn') as d(id)
          where not (completed.ids ? d.id)) then 2 else 1 end as priority_group
    from items cross join completed
      join lateral jsonb_array_elements(plan->'periods') with ordinality as c(period,ord) on true
    where t->>'periodId'=c.period->>'id' and t->>'status'<>'done'
      and (person is null or t->'assigneeIds' ? person)
  )
  select jsonb_build_object('id',t->>'id','title',t->>'title','period',label,
    'state',case priority_group when 0 then 'in_progress' when 1 then 'ready' else 'blocked' end)
  from choices order by priority_group,ord,t->>'dueDate' nulls last,t->>'priority',pos limit 1
$$;

create or replace function tracker_internal.overview(actor uuid) returns jsonb
language plpgsql set search_path='' as $$
declare personal uuid; memberships jsonb; boards jsonb;
begin
  personal:=tracker_internal.ensure_account(actor);
  select coalesce(jsonb_agg(jsonb_build_object('id',m.workspace_id,'name',w.name,'role',m.role,
    'tier',(tracker_internal.limits(m.workspace_id)).code,
    'canCreate',not m.via_invite) order by m.joined_at),'[]')
  into memberships from tracker_internal.workspace_memberships m
  join tracker_internal.workspaces w on w.id=m.workspace_id where m.user_id=actor;
  select coalesce(jsonb_agg(jsonb_build_object(
     'id',p.id,'workspaceId',p.workspace_id,'revision',p.revision,'role',m.role,'person',m.person_id,
     'name',p.plan#>>'{project,name}','updatedAt',p.updated_at,
     'archived',p.archived_at is not null,
     'startDate',p.plan#>>'{project,startDate}','endDate',p.plan#>>'{project,endDate}',
     'next',case when p.archived_at is null then tracker_internal.pick_task(p.plan,m.person_id) end,
     'total',jsonb_array_length(p.plan->'tasks'),
     'done',(select count(*) from jsonb_array_elements(p.plan->'tasks') t where t->>'status'='done')
    ) order by p.updated_at desc),'[]')
  into boards from tracker_internal.projects p
  join tracker_internal.project_memberships m on m.project_id=p.id and m.user_id=actor;
  -- A project invitation must never reveal another workspace's counters.
  return jsonb_build_object('personal',personal,'workspaces',memberships,'projects',boards,
    'displayName',(select nullif(display_name,'Member') from tracker_internal.profiles where id=actor),
    'usage',jsonb_build_object(
      'projects',(select count(*) from tracker_internal.projects where workspace_id=personal and archived_at is null),
      'seats',(select count(*) from tracker_internal.workspace_memberships where workspace_id=personal),
      'projectLimit',(tracker_internal.limits(personal)).project_limit,
      'seatLimit',(tracker_internal.limits(personal)).seat_limit,
      'monthlyAiLimit',coalesce((tracker_internal.limits(personal)).monthly_ai_limit,0),
      'aiUsed',(select count(*) from tracker_internal.ai_runs where workspace_id=personal
        and created_at>=date_trunc('month',now(),'UTC')
        and (state='succeeded' or (state='reserved' and created_at>now()-interval '4 minutes')))
    ));
end $$;

create or replace function tracker_internal.get_project(pid uuid) returns jsonb
language plpgsql set search_path='' as $$
declare payload jsonb;
begin
  select jsonb_build_object('id',p.id,'workspaceId',p.workspace_id,'revision',p.revision,'role',m.role,
    'person',m.person_id,'plan',p.plan,'archived',p.archived_at is not null,'updatedAt',p.updated_at)
  into payload from tracker_internal.projects p join tracker_internal.project_memberships m
    on m.project_id=p.id and m.user_id=auth.uid() where p.id=pid;
  if payload is null then raise exception 'forbidden'; end if;
  return payload;
end $$;

create or replace function tracker_internal.write_project(op text, body jsonb) returns jsonb
language plpgsql set search_path='' as $$
declare
  actor uuid:=auth.uid(); pid uuid; wid uuid; rid uuid:=(body->>'requestId')::uuid;
  target tracker_internal.projects; member tracker_internal.project_memberships;
  previous tracker_internal.mutation_requests;
  wanted bigint:=(body->>'revision')::bigint; payload jsonb; max_projects int;
  hash bytea:=sha256(convert_to(op||body::text,'UTF8')); idx int; current_task jsonb;
  part_idx int; new_value jsonb; pieces jsonb;
  new_status text:=body->>'status';
begin
  if actor is null or rid is null then raise exception 'invalid_request'; end if;
  -- Same actor and same key serialize even before the first project exists.
  perform pg_advisory_xact_lock(hashtextextended(actor::text||rid::text,0));
  select r.* into previous from tracker_internal.mutation_requests r where r.actor_id=actor and r.request_id=rid;
  if found then
    if previous.payload_hash is distinct from hash then raise exception 'idempotency_conflict'; end if;
    return tracker_internal.get_project(previous.project_id);
  end if;
  if op='create' then
    wid:=coalesce((body->>'workspaceId')::uuid,tracker_internal.ensure_account(actor));
    if not exists(select 1 from tracker_internal.workspace_memberships m
                  where m.workspace_id=wid and m.user_id=actor and not m.via_invite) then raise exception 'forbidden'; end if;
    perform 1 from tracker_internal.workspaces where id=wid for update;
    max_projects:=(tracker_internal.limits(wid)).project_limit;
    if max_projects is not null and (select count(*) from tracker_internal.projects p where p.workspace_id=wid and p.archived_at is null)>=max_projects then raise exception 'project_limit'; end if;
    payload:=body->'plan';
    perform tracker_internal.assert_plan(payload);
    insert into tracker_internal.projects(workspace_id,created_by,plan) values(wid,actor,payload) returning * into target;
    pid:=target.id;
    insert into tracker_internal.project_memberships(workspace_id,project_id,user_id,role) values(wid,pid,actor,'owner');
  else
    pid:=(body->>'id')::uuid;
    if (tracker_internal.access_for(pid)).role is null then raise exception 'forbidden'; end if;
    select * into target from tracker_internal.projects where id=pid for update;
    member:=tracker_internal.access_for(pid);
    if member.role is null or member.role='viewer' or (op='save' and member.role='contributor') then raise exception 'forbidden'; end if;
    if wanted is distinct from target.revision then raise exception 'stale'; end if;
    if op in ('archive','restore') then
      if member.role<>'owner' then raise exception 'forbidden'; end if;
      if (op='archive')=(target.archived_at is not null) then raise exception 'stale'; end if;
      wid:=target.workspace_id;
      perform 1 from tracker_internal.workspaces where id=wid for update;
      if op='restore' then
        max_projects:=(tracker_internal.limits(wid)).project_limit;
        if max_projects is not null and (select count(*) from tracker_internal.projects p
          where p.workspace_id=wid and p.archived_at is null)>=max_projects then raise exception 'project_limit'; end if;
        target.archived_at:=null;
      else
        target.archived_at:=clock_timestamp();
      end if;
      payload:=target.plan;
    elsif target.archived_at is not null then raise exception 'archived';
    elsif op='save' then
      payload:=body->'plan';
      perform tracker_internal.assert_plan(payload);
      if exists(select 1 from tracker_internal.project_memberships pm where pm.project_id=pid and pm.person_id is not null
        and not exists(select 1 from jsonb_array_elements(payload->'people') a where a->>'id'=pm.person_id)) then raise exception 'linked_person'; end if;
    elsif op in ('status','advance') then
      select (a.ord-1)::int,a.j into idx,current_task from jsonb_array_elements(target.plan->'tasks') with ordinality as a(j,ord)
         where a.j->>'id'=body->>'taskId';
      if current_task is null then raise exception 'invalid_request'; end if;
      if member.role='contributor' and not (current_task->'assigneeIds' ? member.person_id) then raise exception 'forbidden'; end if;
      if op='advance' then
        -- Contributors can only set a value on an assigned task. Never trust
        -- client titles, step limits, grouping, parent status or assignments.
        new_value:=body->'value';
        select (ord-1)::int into part_idx from jsonb_array_elements(current_task->'subtasks') with ordinality as s(part,ord)
          where part->>'id'=body->>'subtaskId';
        if part_idx is null or jsonb_typeof(new_value) is distinct from 'number' or new_value::numeric<>trunc(new_value::numeric)
          or new_value::numeric<0 or new_value::numeric>(current_task->'subtasks'->part_idx->'steps')::numeric
          then raise exception 'invalid_progress'; end if;
        pieces:=jsonb_set(current_task->'subtasks',array[part_idx::text,'value'],new_value,false);
        new_status:=tracker_internal.rollup(pieces);
        current_task:=jsonb_set(current_task,'{subtasks}',pieces,false);
      else
        if current_task ? 'subtasks' then raise exception 'invalid_progress'; end if;
        if new_status is null or new_status not in ('todo','done','in_progress') then raise exception 'invalid_request'; end if;
      end if;
      current_task:=jsonb_set(current_task,'{status}',to_jsonb(new_status),false);
      payload:=jsonb_set(target.plan,array['tasks',idx::text],current_task,false);
      perform tracker_internal.assert_plan(payload);
    else raise exception 'invalid_request';
    end if;
    update tracker_internal.projects set revision=revision+1,plan=payload,archived_at=target.archived_at,updated_at=clock_timestamp()
      where id=pid returning * into target;
  end if;
  insert into tracker_internal.mutation_requests(actor_id,request_id,project_id,revision,payload_hash)
    values(actor,rid,pid,target.revision,hash);
  insert into tracker_internal.audit_events(project_id,actor_id,action,revision) values(pid,actor,op,target.revision);
  return tracker_internal.get_project(pid);
end $$;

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
    where hash_email is not null and ((i.pair_user is null and i.email_hash=hash_email) or i.pair_user=current_actor)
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
  return jsonb_build_object('invitations',invites,'events',feed-lim,'more',jsonb_array_length(feed)>lim,
      'unread',unread,'through',watermark);
end $$;

-- Emit activity in the transaction that stores the new plan. A rollback or
-- idempotent retry cannot leave a phantom notification.
create or replace function tracker_internal.project_activity() returns trigger
language plpgsql set search_path='' as $$
declare
  project_owner uuid; member record; changed record; total int:=0; label text; event text;
  summary text; first_change jsonb; old_first jsonb; gates text[]; sender uuid:=auth.uid();
begin
  select user_id into project_owner from tracker_internal.project_memberships
    where project_id=new.id and role='owner';
  if old.archived_at is distinct from new.archived_at then
    for member in select user_id from tracker_internal.project_memberships where project_id=new.id and user_id<>sender loop
      perform tracker_internal.post_activity(new.id,member.user_id,case when new.archived_at is null then 'restored' else 'archived' end);
    end loop;
    return new;
  end if;
  if new.plan=old.plan then return new; end if;

  if old.plan->'people' is distinct from new.plan->'people' then
    -- A new name or role requires a fresh invitation. Never substitute a
    -- different identity behind the label the recipient agreed to.
    update tracker_internal.project_invitations i set revoked_at=clock_timestamp()
     where i.project_id=new.id and i.person_id is not null and i.accepted_at is null and i.revoked_at is null
       and not exists(select 1 from jsonb_array_elements(old.plan->'people') a
         join jsonb_array_elements(new.plan->'people') b on a->>'id'=b->>'id'
         where a->>'id'=i.person_id and a->>'role'=b->>'role' and a->>'name'=b->>'name');
  end if;

  if sender is distinct from project_owner then
    for changed in
      with prev as (select t->>'id' id,t from jsonb_array_elements(old.plan->'tasks') t),
        curr as (select t->>'id' id,t from jsonb_array_elements(new.plan->'tasks') t)
      select a.t before,b.t after from prev a full join curr b using(id) where a.t is distinct from b.t
    loop
      total:=total+1;
      if total=1 then first_change:=changed.after; old_first:=changed.before; end if;
    end loop;
    event:='updated';
    if total=1 and first_change is not null then
      label:=first_change->>'title';
      if first_change->>'status'='done' and old_first->>'status' is distinct from 'done' then event:='completed';
      elsif old_first->>'status'='done' and first_change->>'status'<>'done' then event:='reopened';
      elsif old_first->'status' is distinct from first_change->'status' or
        old_first->'subtasks' is distinct from first_change->'subtasks' then event:='progress'; end if;
      if first_change ? 'subtasks' then
        select count(*) filter(where j->'value'=j->'steps')||'/'||count(*)||' việc con' into summary
          from jsonb_array_elements(first_change->'subtasks') j;
        select b->>'title'||' · '||(b->>'value')||'/'||(b->>'steps')||coalesce(' '||(b->>'unit'),'')
          into label from jsonb_array_elements(first_change->'subtasks') b
          join jsonb_array_elements(old_first->'subtasks') a on a->>'id'=b->>'id'
          where a->'value'<>b->'value' and b->>'kind'='slider' limit 1;
        summary:=coalesce(label,summary);
      end if;
      perform tracker_internal.post_activity(new.id,project_owner,event,first_change->>'title',first_change->>'id',summary);
    else
      perform tracker_internal.post_activity(new.id,project_owner,event,
        case when total>0 then total||' công việc' else 'Thông tin dự án' end);
    end if;
  end if;

  if new.plan->'tasks' is distinct from old.plan->'tasks' then
    -- Group bulk assignments, producing one next action per recipient.
    for changed in
      with prev as materialized (select t->>'id' id,t from jsonb_array_elements(old.plan->'tasks') t),
        curr as materialized (select t->>'id' id,t from jsonb_array_elements(new.plan->'tasks') t),
        was as (select coalesce(jsonb_object_agg(id,true),'{}') ids from prev where t->>'status'='done'),
        now_done as (select coalesce(jsonb_object_agg(id,true),'{}') ids from curr where t->>'status'='done'),
        signals as (
          select m.user_id, b.id,b.t->>'title' title,
           case when a.t is null or not (a.t->'assigneeIds' ? m.person_id) then 'assigned'
             when not (now_done.ids ?& array(select jsonb_array_elements_text(b.t->'dependsOn'))) then null
             when not (was.ids ?& array(select jsonb_array_elements_text(a.t->'dependsOn'))) then 'ready'
           end kind
          from curr b left join prev a using(id)
           join lateral jsonb_array_elements_text(b.t->'assigneeIds') assignee(person) on true
           join tracker_internal.project_memberships m on m.project_id=new.id and m.person_id=assignee.person
           cross join was cross join now_done
          where m.user_id<>sender and b.t->>'status'<>'done'
        )
      select distinct on(user_id,kind) user_id,kind,id,title,count(*) over(partition by user_id,kind) n
        from signals where kind is not null order by user_id,kind,id
    loop
      perform tracker_internal.post_activity(new.id,changed.user_id,changed.kind,changed.title,changed.id,
        case when changed.n>1 then 'Và '||(changed.n-1)||' việc khác' end);
    end loop;
    if sender is distinct from project_owner then
      with prev as (select coalesce(jsonb_object_agg(t->>'id',true),'{}') ids from jsonb_array_elements(old.plan->'tasks') t where t->>'status'='done'),
        curr as (select coalesce(jsonb_object_agg(t->>'id',true),'{}') ids from jsonb_array_elements(new.plan->'tasks') t where t->>'status'='done')
      select array_agg(gate->>'name' order by pos) into gates
      from jsonb_array_elements(new.plan->'milestones') with ordinality gates_list(gate,pos) cross join prev cross join curr
      where jsonb_array_length(gate->'taskIds')>0 and (curr.ids ?& array(select jsonb_array_elements_text(gate->'taskIds')))
        and not (prev.ids ?& array(select jsonb_array_elements_text(gate->'taskIds')));
      if gates is not null then
        -- A single handoff can close several gates. Give the owner one alert
        -- with the count and the individual gate names in plan order.
        perform tracker_internal.post_activity(new.id,project_owner,'milestone',
          case when cardinality(gates)=1 then gates[1] else cardinality(gates)||' mốc đã đạt' end,null,
          case when cardinality(gates)>1 then array_to_string(gates,' · ') end);
      end if;
    end if;
  end if;
  return new;
end $$;
create trigger project_activity after update of plan,archived_at on tracker_internal.projects
  for each row execute function tracker_internal.project_activity();

create or replace function tracker_internal.handle(op text, body jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid();
begin
  if actor is null or not exists(select 1 from auth.users where id=actor) then raise exception 'unauthorized'; end if;
  if jsonb_typeof(body) is distinct from 'object' or octet_length(body::text)>2650000 then raise exception 'invalid_request'; end if;
  if op='overview' then return tracker_internal.overview(actor);
  elsif op='profile' then
    if (body-'displayName')<>'{}' or jsonb_typeof(body->'displayName') is distinct from 'string' or
       length(btrim(body->>'displayName'))>60 or body->>'displayName' ~ '[[:cntrl:]]' or
       body->>'displayName' ~ U&'[\202A-\202E\2066-\2069]' then raise exception 'invalid_profile'; end if;
    perform tracker_internal.ensure_account(actor);
    update tracker_internal.profiles set display_name=coalesce(nullif(btrim(body->>'displayName'),''),'Member') where id=actor;
    return jsonb_build_object('updated',true);
  elsif op in ('ai_info','ai_claim','ai_finish') then return tracker_internal.planner(op,body);
  elsif op='get' then return tracker_internal.get_project((body->>'id')::uuid);
  elsif op in ('inbox','read_activity') then return tracker_internal.inbox(op,body);
  elsif op in ('create','save','status','advance','archive','restore') then return tracker_internal.write_project(op,body);
  elsif op in ('members','invite','join','remove','revoke','accept','decline','pair','unpair') then return tracker_internal.sharing(op,body);
  else raise exception 'invalid_request';
  end if;
end $$;

-- The private schema is never added to Supabase's exposed schemas. The invoker
-- wrapper is the only endpoint. Clients have no table, view or sequence grants.
create or replace function public.tracker_v1(op text, body jsonb default '{}'::jsonb) returns jsonb
language sql security invoker set search_path='' as $$
 select tracker_internal.handle(op,body)
$$;
do $$
declare entry record;
begin
  for entry in select tablename from pg_tables where schemaname='tracker_internal' loop
    execute format('alter table tracker_internal.%I enable row level security',entry.tablename);
  end loop;
end $$;
revoke all on all tables in schema tracker_internal from public, anon, authenticated;
revoke all on all sequences in schema tracker_internal from public, anon, authenticated;
revoke all on all functions in schema tracker_internal from public, anon, authenticated;
revoke all on function public.tracker_v1(text,jsonb) from public,anon,authenticated;
grant usage on schema tracker_internal to authenticated;
grant execute on function tracker_internal.handle(text,jsonb) to authenticated;
grant execute on function public.tracker_v1(text,jsonb) to authenticated;
commit;

