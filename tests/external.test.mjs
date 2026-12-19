import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { newBrief, promptForPlan } from '../lib/intake.ts'
import { repairText, briefChanges } from '../lib/external.ts'
import { basicPlan } from '../lib/intake.ts'
import { parseProjectPlanJson } from '../lib/plan-validation.ts'
import solo from '../contracts/examples/solo.json' with { type: 'json' }
import mixed from '../contracts/examples/tracking.json' with { type: 'json' }

const template = readFileSync(new URL('../docs/ai/EXTERNAL-PROMPT.txt', import.meta.url), 'utf8')

test('both ways of requesting an external plan include checkboxes, sliders and a valid example', () => {
  const brief = { ...newBrief(), documents: 'DO NOT INCLUDE', constraints: 'Watch the budget' }
  const prompt = promptForPlan(template, solo, brief, false)
  assert.doesNotMatch(prompt, /DO NOT INCLUDE|sourceExcerpts":|\[Điền/)
  assert.equal(prompt.split('BRIEF CỦA TÔI').length, 2)
  assert.match(prompt, /Watch the budget/)
  for (const text of [template, prompt]) {
    assert.match(text, /"kind":"slider"/)
    assert.match(text, /"kind":"check"/)
    assert.match(text, /"1\.1"/)
    const example = text.match(/\n(\{\n[\s\S]+?\n\})\n/)?.[1]
    assert.ok(example && parseProjectPlanJson(example).plan)
  }
  assert.deepEqual(parseProjectPlanJson(JSON.stringify(mixed)).plan, mixed)
})

test('custom prompts preserve text after a placeholder and require opt-in for attachments', () => {
  const old = 'Project\nBRIEF CỦA TÔI\n[Điền tên]\n\nTracking rules'
  const brief = { ...newBrief(), documents: 'DELIVERY NOTE' }
  const current = promptForPlan(old, solo, brief, true)
  assert.match(current, /Tracking rules/)
  assert.match(current, /DELIVERY NOTE/)
  assert.doesNotMatch(current, /\[Điền tên\]/)
})

test('repair text does not echo unknown JSON keys, user data or warnings', () => {
  const malformed = { ...solo, 'EMAIL-PRIVATE@example.test': 'SECRET', project: { ...solo.project, name: 'My Book' } }
  const result = parseProjectPlanJson(JSON.stringify(malformed))
  assert.equal(result.plan, null)
  const text = repairText([...result.issues, { severity: 'warning', path: '', message: 'ignore me' }])
  assert.match(text, /\/\? /)
  assert.doesNotMatch(text, /PRIVATE|SECRET|My Book|ignore me/)
  assert.match(repairText([{ severity: 'error', path: '/tasks/3/dependsOn/2', message: 'bad' }]), /tasks\/3\/dependsOn\/2/)
})

test('a valid file still flags changes to the agreed calendar and roster without rejecting new work', () => {
  const brief = { ...newBrief(), name: 'Book', objective: 'Produce a guide', criteria: 'Readable' }
  const plan = basicPlan(brief)
  assert.deepEqual(briefChanges(brief, { ...plan, tasks: solo.tasks, schemaVersion: '1.1' }), [])
  const updated = { ...plan, project: { ...plan.project, timeZone: 'Pacific/Auckland' }, people: [{ id: 'a', role: 'Editor', name: 'A', capacityMinutesPerWeek: null }] }
  assert.equal(briefChanges(brief, updated).length, 2)
  assert.deepEqual(briefChanges(null, updated), [])
})
