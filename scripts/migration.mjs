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

const next = JSON.parse(read('contracts/project-plan.v1.1.schema.json'))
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
