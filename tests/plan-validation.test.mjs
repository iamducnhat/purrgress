import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { parseProjectPlanJson, validateProjectPlan } from '../lib/plan-validation.ts'

const studio = JSON.parse(
  readFileSync(new URL('../contracts/examples/studio.json', import.meta.url), 'utf8'),
)
const solo = JSON.parse(
  readFileSync(new URL('../contracts/examples/solo.json', import.meta.url), 'utf8'),
)
const fresh = () => structuredClone(studio)
const parse = (value) => parseProjectPlanJson(JSON.stringify(value))
const has = (result, code, path) => {
  assert.equal(result.plan, null, JSON.stringify(result.issues))
  assert.ok(
    result.issues.some((i) => i.code === code && (path === undefined || i.path === path)),
    JSON.stringify(result.issues),
  )
}

test('portable examples and Unicode code point length', () => {
  assert.ok(parse(studio).plan)
  assert.ok(parse(solo).plan)
  const p = fresh()
  p.project.name = '📚'.repeat(160)
  assert.ok(parse(p).plan)
  p.project.name += '📚'
  has(parse(p), 'schema_maxLength', '/project/name')
})

test('invalid JSON, text, duplicate keys and unsafe fields', () => {
  has(parseProjectPlanJson('{'), 'invalid_json')
  has(
    parseProjectPlanJson(String.raw`{"project":{"name":"x","na\u006de":"y"}}`),
    'duplicate_key',
    '/project/name',
  )
  has(parseProjectPlanJson(String.raw`{"x":"\ud800"}`), 'invalid_unicode', '/x')
  has(parseProjectPlanJson(String.raw`{"x":"\u0000"}`), 'invalid_unicode', '/x')
  has(parseProjectPlanJson(String.raw`{"\udfff":1}`), 'invalid_unicode', '')
  const p = fresh()
  p.project.name = '  '
  has(parse(p), 'blank_string', '/project/name')
  const text = JSON.stringify(studio).replace(
    '"schemaVersion":',
    '"__proto__":{"admin":true},"schemaVersion":',
  )
  has(parseProjectPlanJson(text), 'schema_extra', '/__proto__')
  assert.equal({}.admin, undefined)
  assert.equal(parseProjectPlanJson(null).plan, null)
  const cyclic = {}
  cyclic.self = cyclic
  has(validateProjectPlan(cyclic), 'invalid_json', '/self')
  const throwing = Object.defineProperty({}, 'project', {
    enumerable: true,
    get() {
      throw Error('bad getter')
    },
  })
  assert.doesNotThrow(() => validateProjectPlan(throwing))
})

test('nesting and byte limits include escaped quotes and brackets', () => {
  has(parseProjectPlanJson('['.repeat(33) + '0' + ']'.repeat(33)), 'nesting_limit', '')
  assert.ok(
    !parseProjectPlanJson('['.repeat(32) + '0' + ']'.repeat(32)).issues.some(
      (i) => i.code === 'nesting_limit',
    ),
  )
  const p = fresh()
  p.project.objective = '[{'.repeat(50) + '"\\' + '}]'.repeat(50)
  assert.ok(parse(p).plan)
  const source = JSON.stringify(studio)
  const padded = source + ' '.repeat(2 * 1024 * 1024 - Buffer.byteLength(source))
  assert.ok(parseProjectPlanJson(padded).plan)
  has(parseProjectPlanJson(padded + ' '), 'size_limit', '')
})

test('calendar and time zone validation', () => {
  const p = fresh()
  p.project.startDate = '2027-13-01'
  assert.doesNotThrow(() => parse(p))
  has(parse(p), 'schema_format', '/project/startDate')
  p.project.startDate = '2027-02-29'
  has(parse(p), 'schema_format', '/project/startDate')
  p.project.startDate = '2028-02-29'
  assert.ok(!parse(p).issues.some((i) => i.code === 'schema_format'))
  const zone = fresh()
  zone.project.timeZone = '+01:00'
  has(parse(zone), 'invalid_timezone', '/project/timeZone')
})

test('references, ordering, warning and completion rules', () => {
  const p = fresh()
  p.periods[1].startDate = '2027-01-19'
  const gap = parse(p)
  assert.ok(gap.plan)
  assert.ok(
    gap.issues.some(
      (i) => i.code === 'period_gap' && i.path === '/periods/1/startDate' && i.severity === 'warning',
    ),
  )
  p.tasks[0].dependsOn = ['sketch']
  has(parse(p), 'dependency_cycle', '/tasks/1/dependsOn/0')
  const q = fresh()
  q.tasks[2].status = 'in_progress'
  has(parse(q), 'dependency_incomplete', '/tasks/2/dependsOn/0')
  q.tasks[2].status = 'todo'
  q.tasks[0].dueDate = '2026-12-31'
  has(parse(q), 'outside_project', '/tasks/0/dueDate')
  q.tasks[0].dueDate = null
  q.milestones[0].taskIds = ['test-booking']
  has(parse(q), 'future_milestone_task', '/milestones/0/taskIds/0')
  q.milestones[0].taskIds = ['unknown']
  has(parse(q), 'unknown_task', '/milestones/0/taskIds/0')
})

test('array and numeric limits, duplicate references', () => {
  const p = fresh()
  p.tasks[1].dependsOn = ['map-flow', 'map-flow']
  has(parse(p), 'schema_uniqueItems', '/tasks/1/dependsOn')
  p.tasks[1].dependsOn = Array.from({ length: 51 }, (_, i) => 'x' + i)
  has(parse(p), 'schema_maxItems', '/tasks/1/dependsOn')
  const q = fresh()
  q.people[0].capacityMinutesPerWeek = -1
  has(parse(q), 'schema_anyOf', '/people/0/capacityMinutesPerWeek')
  q.people[0].capacityMinutesPerWeek = 1.5
  has(parse(q), 'schema_anyOf', '/people/0/capacityMinutesPerWeek')
})

test('long dependency chains and edge cap', () => {
  const p = structuredClone(solo)
  const template = p.tasks[0]
  p.tasks = Array.from({ length: 1500 }, (_, i) => ({
    ...template,
    id: 't' + i,
    dependsOn: i ? ['t' + (i - 1)] : [],
  }))
  assert.ok(parse(p).plan)
  p.tasks = Array.from({ length: 230 }, (_, i) => ({
    ...template,
    id: 't' + i,
    dependsOn: Array.from({ length: Math.min(i, 50) }, (_, n) => 't' + (Math.max(0, i - 50) + n)),
  }))
  has(parse(p), 'edge_limit', '/tasks')
})
