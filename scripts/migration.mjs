import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
const root = fileURLToPath(new URL('../', import.meta.url))
const read = (p) => readFileSync(join(root, p), 'utf8')
const schema = JSON.parse(read('contracts/project-plan.v1.schema.json'))
const timezones = JSON.parse(read('lib/timezones.v1.json'))
const keys = new Set([
  '$schema',
  '$id',
  'title',
  'type',
  'properties',
  'const',
  'minLength',
  'maxLength',
  'items',
  'minItems',
  'maxItems',
  'enum',
  'pattern',
  'format',
  'required',
  'additionalProperties',
  'anyOf',
  'minimum',
  'maximum',
  'uniqueItems',
])
function check(rule) {
  for (const k in rule) if (!keys.has(k)) throw Error('Unhandled database keyword ' + k)
  if (rule.properties) {
    if (rule.additionalProperties !== false) throw Error('Unexpected open object')
    Object.values(rule.properties).forEach(check)
  }
  if (rule.items) check(rule.items)
  if (rule.anyOf) rule.anyOf.forEach(check)
}
check(schema)
const folder = 'supabase/sql'
// 0.2 has already shipped as a local archive. Never rewrite its migration.
const initial = read('supabase/migrations/20261218000100_progress_tracker.sql')
if (
  createHash('sha256').update(initial).digest('hex') !==
  'bd89b409a21c440516082be6a527ca412243e23beff589431b4b1bbe84d8ec5a'
)
  throw Error('Initial migration changed. Append a migration instead.')

const sql = (name) => read(join(folder, name)).trim()
const previous = read('supabase/migrations/20261219000100_project_library.sql')
if (
  createHash('sha256').update(previous).digest('hex') !==
  'ad4a09bde9d844c6d18d60dbe27fde16206072783a0709050f1cbda0c2e71910'
)
  throw Error('The 0.3 migration must not be edited.')

const current = JSON.parse(read('contracts/project-plan.v1.1.schema.json'))
check(current)
const next = structuredClone(current)
delete next.properties.tasks.items.properties.repeat
check(next)
const validate = sql('02-validate.sql')
  .replace('__PLAN_SCHEMA__', () => JSON.stringify(schema))
  .replace('__TRACKING_SCHEMA__', () => JSON.stringify(next))
  .replace('__TIME_ZONES__', () => JSON.stringify(timezones))
if (
  !initial.includes(sql('05-planner.sql')) ||
  !initial.includes(sql('01-schema.sql').replace('  archived_at timestamptz,\n', ''))
)
  throw Error('Add schema changes in a new migration.')
const grants = sql('99-grants.sql')
// Keep the published validator byte-for-byte intact, including its original
// language list. The new migration only replaces the validation functions.
const previousSchema = (contract) => {
  const before = structuredClone(contract)
  before.properties.project.properties.language.enum = ['vi', 'en']
  return JSON.stringify(before)
}
const previousValidator = sql('02-validate.sql')
  .replace('__PLAN_SCHEMA__', () => previousSchema(schema))
  .replace('__TRACKING_SCHEMA__', () => previousSchema(next))
  .replace('__TIME_ZONES__', () => JSON.stringify(timezones))
const tracking = [
  '-- 0.4 • Generated from supabase/sql by scripts/migration.mjs. Apply once after 0.3.',
  'begin;',
  'set local search_path = pg_catalog;',
  sql('06-activity.sql'),
  previousValidator,
  sql('03-projects.sql'),
  sql('04-sharing.sql'),
  sql('07-inbox.sql'),
  grants,
  '',
]
  .join('\n\n')
  .replace(/^create function /gm, 'create or replace function ')
if (read('supabase/migrations/20261219000200_tracking_inbox.sql') !== tracking)
  throw Error('The 0.4 migration must not be edited. Add a new migration instead.')

const content = [
  '-- 0.5 • Accept localized Project Plan files. Existing rows and grants stay intact.',
  'begin;',
  'set local search_path = pg_catalog;',
  validate.replace(/^create function /gm, 'create or replace function '),
  'commit;',
].join('\n\n') + '\n'
const path = 'supabase/migrations/20261220000100_project_languages.sql'
if (process.argv.includes('--check')) {
  if (read(path) !== content) throw Error('Language migration differs from SQL sources')
} else writeFileSync(join(root, path), content)

// 0.6 adds an optional repeat rule without changing older migrations.
const recurring = [
  '-- 0.6 • Daily and weekly tasks.',
  'begin;', 'set local search_path = pg_catalog;',
  validate.replace(JSON.stringify(next), () => JSON.stringify(current))
    .replace("    if task ? 'subtasks' then", "    if task ? 'repeat' and task->>'dueDate' is null then raise exception 'invalid_date'; end if;\n    if task ? 'subtasks' then")
    .replace(/^create function /gm, 'create or replace function '),
  sql('08-recurrence.sql'),
  'commit;',
].join('\n\n')+'\n'
const recurringPath = 'supabase/migrations/20261226000100_repeat.sql'
if (process.argv.includes('--check')) {
  if (read(recurringPath) !== recurring) throw Error('Recurrence migration differs from SQL sources')
} else writeFileSync(join(root, recurringPath), recurring)

// Add private operators without changing the exposed function or its grants.
const handle = grants.split('-- The private schema')[0].trim()
  .replace('create function', 'create or replace function')
  .replace("  elsif op='profile'", `  elsif op='today' then return tracker_internal.today();
  elsif op in ('discussion','comment','delete_comment') then return tracker_internal.discussion(op,body);
  elsif op='profile'`)
const work = ['-- 0.7 • Cross-project agenda and task discussion.', 'begin;', 'set local search_path = pg_catalog;',
  sql('09-work.sql'),handle, 'commit;'].join('\n\n')+'\n'
const workPath = 'supabase/migrations/20261226000200_discussion.sql'
if (process.argv.includes('--check')) {
  if (read(workPath) !== work) throw Error('Discussion migration differs from SQL sources')
} else writeFileSync(join(root, workPath), work)

function generate(name, parts) {
  const target='supabase/migrations/'+name+'.sql'
  const title = name.endsWith('_priority')
    ? '-- 0.16 • Project Plan 1.3 with numeric priority and independent urgency.'
    : name.endsWith('_storage')
      ? '-- 0.15 • Move a personal project between a browser and an account.'
      : name.endsWith('_progress')
        ? '-- 0.14 • Subtask counts and consolidated slider changes.'
        : name.endsWith('_task_history')
          ? '-- 0.13 • Recent changes to shared tasks.'
          : name.endsWith('_connections')
            ? '-- 0.12 • Project links, contact cards and consent.'
            : name.endsWith('_workflows')
              ? '-- 0.10 • Scheduled work and workflow nodes.'
              : '-- 0.11 • Template Hub and community reviews.'
  const text=[title,'begin;','set local search_path = pg_catalog;',...parts,'commit;'].join('\n\n')+'\n'
  if (process.argv.includes('--check')) {
    if(read(target)!==text)throw Error('Check migration '+name)
  }else writeFileSync(join(root,target),text)
}

// 0.10 adds Project Plan 1.2. The original 1.0/1.1 shapes remain closed.
const workflowSchema=JSON.parse(read('contracts/project-plan.v1.2.schema.json'))
check(workflowSchema)
const flowValidator=validate.replace(JSON.stringify(next),()=>JSON.stringify(current))
  .replace("case when doc->>'schemaVersion'='1.1'",()=> "case when doc->>'schemaVersion'='1.2' then $flow$"+JSON.stringify(workflowSchema)+"$flow$::jsonb when doc->>'schemaVersion'='1.1'")
  .replace("    if task ? 'subtasks' then",`    if task ? 'repeat' and task->>'dueDate' is null then raise exception 'invalid_date'; end if;
    if task ? 'startDate' and ((task->>'startDate')::date not between first_day and last_day
      or (task->>'startDate')::date>(task->>'dueDate')::date) then raise exception 'invalid_date'; end if;
    if task ? 'workflow' then perform tracker_internal.assert_flow(task->'workflow',task->'subtasks'); end if;
    if task ? 'subtasks' then`)
  .replace(/^create function /gm,'create or replace function ')
const schedule=sql('08-recurrence.sql').split('create trigger')[0].trim()
  .replace("    if slot is null", `    slot:=coalesce(slot,result#>>'{periods,-1,id}');
    if slot is null`)
  .replace("    if item ? 'subtasks'",`    if item ? 'startDate' then
      item:=jsonb_set(item,'{startDate}',to_jsonb(to_char((item->>'startDate')::date+(next_day-(item->>'dueDate')::date),'YYYY-MM-DD')));
    end if;
    if item ? 'subtasks'`)
  .replace(/^create function /gm,'create or replace function ')
generate('20261226000500_workflows',[sql('10-workflow.sql'),flowValidator,schedule])

const scoredHub = JSON.parse(read('contracts/template.v1.schema.json'))
const hubSpec = structuredClone(scoredHub)
hubSpec.properties.plan = scoredHub.properties.plan.anyOf[0]
check(hubSpec)
if(JSON.stringify(hubSpec.properties.plan.properties)!==JSON.stringify(workflowSchema.properties))throw Error('Update template plan schema too')
generate('20261226000600_template_hub',[sql('11-hub.sql').replace('__TEMPLATE_SCHEMA__',()=>JSON.stringify(hubSpec))])

const connections=handle
  .replace("  elsif op='today'", `  elsif op in ('my_contacts','contact_card','inspect_code','request_connection','respond_connection') then
    return tracker_internal.people(op,body);
  elsif op='today'`)
  .replace("'members','invite','join'", "'members','invite','invite_link','invite_contact','join'")
  .replace('    update tracker_internal.profiles set', `    perform pg_advisory_xact_lock(hashtextextended(actor::text,201));
    if btrim(body->>'displayName') in ('','Member') then
      delete from tracker_internal.contact_cards where owner_id=actor;
    end if;
    update tracker_internal.profiles set`)
generate('20261227000100_connections',[sql('12-contacts.sql'),sql('12-sharing.sql'),connections])
generate('20261227000200_task_history',[sql('13-task-history.sql')])
generate('20261227000300_progress',[sql('14-progress.sql')])

const transfers = connections.replace("  elsif op='today'", `  elsif op in ('move_check','move_from_browser','move_to_browser') then
    return tracker_internal.transfer_project(op,body);
  elsif op='today'`)
generate('20261227000400_storage',[sql('15-storage.sql'),transfers])

// 0.16 only changes validation and the shelf tie-breaker. Historical documents
// and their versioned validators stay intact until someone changes a priority.
const scoredSchema=JSON.parse(read('contracts/project-plan.v1.3.schema.json'))
check(scoredSchema)
check(scoredHub)
if (JSON.stringify(scoredHub.properties.plan.anyOf[1].properties)!==JSON.stringify(scoredSchema.properties))
  throw Error('Update template priority schema too')
const scoredValidator=flowValidator.slice(flowValidator.indexOf('create or replace function tracker_internal.assert_plan('))
  .replace("case when doc->>'schemaVersion'='1.2'",()=> "case when doc->>'schemaVersion'='1.3' then $priority$"+JSON.stringify(scoredSchema)+"$priority$::jsonb when doc->>'schemaVersion'='1.2'")
const scoredTemplates=sql('11-hub.sql').split('create function tracker_internal.hub_summary')[0]
  .split('create function tracker_internal.assert_template')[1].trimEnd()
  .replace('__TEMPLATE_SCHEMA__',()=>JSON.stringify(scoredHub))
const ranked=sql('14-progress.sql').split('-- Store numeric')[0].trim()
  .replace("t->>'priority',pos",`(case t->>'priority' when 'P0' then 85 when 'P1' then 50 when 'P2' then 15
    else (t->>'priority')::numeric end) desc,pos`)
generate('20261227000500_priority',[scoredValidator,
  'create or replace function tracker_internal.assert_template'+scoredTemplates,ranked])
