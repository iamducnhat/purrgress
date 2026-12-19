import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fromAnswer, parseProjectPlanJson, sourceRange } from '../lib/plan-validation.ts'
import studio from '../contracts/examples/studio.json' with { type: 'json' }

test('error jump selects the bad ID, including after emoji and escaped keys', () => {
  const plan = structuredClone(studio)
  plan.project.name = 'Nhóm 🐈'
  plan.tasks[1].dependsOn = ['missing']
  const raw = JSON.stringify(plan, null, 2).replaceAll('"dependsOn"', '"depends\\u004fn"')
  const issue = parseProjectPlanJson(raw).issues.find((i) => i.path === '/tasks/1/dependsOn/0')
  assert.ok(issue)
  const selected = sourceRange(raw, issue)
  assert.equal(raw.slice(selected.from, selected.to), '"missing"')
  assert.equal(raw.slice(0, raw.indexOf('"missing"')).split('\n').length, selected.line)
})
test('point to the second occurrence of the same key, even when encoded', () => {
  const raw = '{"name":"X","n\\u0061me":"Y"}'
  const issue = parseProjectPlanJson(raw).issues[0]
  const selected = sourceRange(raw, issue)
  assert.equal(raw.slice(selected.from, selected.to), '"n\\u0061me"')
})
test('missing keys select the surrounding object and a malformed JSON points to the bad token', () => {
  const raw = '{"project":{"name":"a"}}'
  const issue = parseProjectPlanJson(raw).issues.find((i) => i.path === '/project/objective')
  assert.equal(sourceRange(raw, issue).from, raw.lastIndexOf('{'))
  const bad = '{"project": [1,]}'
  const where = sourceRange(bad, parseProjectPlanJson(bad).issues[0])
  assert.equal(where.from, bad.indexOf(']'))
})
test('one optional markdown JSON block can be extracted without loosening the import contract', () => {
  const raw = JSON.stringify(studio),
    fence = String.fromCharCode(96).repeat(3)
  const answer =
    'Here is your project.\n' + fence + 'json\n' + raw + '\n' + fence + '\nCheck the milestones.'
  assert.equal(fromAnswer(answer), raw)
  assert.equal(fromAnswer(answer + '\n' + answer), null)
  assert.equal(fromAnswer(answer.replace('json', 'python')), null)
  assert.equal(parseProjectPlanJson(answer).plan, null)
  assert.ok(parseProjectPlanJson(fromAnswer(answer)).plan)
})
