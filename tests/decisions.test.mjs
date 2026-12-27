import assert from 'node:assert/strict'
import { test } from 'node:test'
import source from '../contracts/examples/decisions.json' with { type: 'json' }
import { metrics, advance, replaceTask } from '../lib/subtasks.ts'
import { flowIssue, copyProcedure, extractProcedure, inspectFlow } from '../lib/workflow.ts'
import { partCount } from '../lib/progress-label.ts'
import { validateProjectPlan } from '../lib/plan-validation.ts'
import { calculate, expression, formulaGraph } from '../lib/formula.ts'
import {
  projectTemplate,
  procedureTemplate,
  instantiate,
  templateIssue,
  resolveFields,
  presetValues,
  readTemplate,
} from '../lib/templates.ts'
import { appendTemplate } from '../lib/compose.ts'

const task = source.tasks[1]
test('progress weights, reviews and skips agree across shelf, task and project checks', () => {
  assert.deepEqual(validateProjectPlan(source).issues, [])
  assert.equal(validateProjectPlan({ ...source, schemaVersion: '1.3' }).plan, null)
  const half = advance(task, 'draw', 2)
  assert.deepEqual(metrics(half.subtasks, half.workflow), {
    done: 0,
    total: 4,
    fraction: 30 / 110,
    percent: 27,
  })
  const review = advance(half, 'draw', 4)
  const approved = advance(review, 'review', 1)
  assert.deepEqual(metrics(approved.subtasks, approved.workflow), {
    done: 2,
    total: 3,
    fraction: 75 / 80,
    percent: 94,
  })
  assert.equal(partCount(approved.subtasks, approved.workflow).total, 3)
  assert.throws(() => advance(approved, 'revise', 1), /blocked/)
  const ready = advance(approved, 'sign', 1)
  assert.equal(ready.status, 'done')
  assert.equal(validateProjectPlan(replaceTask(source, ready)).plan.tasks[1].subtasks[1].value, 1)
  assert.throws(() => advance(ready, 'review', 2), /blocked/)
  const rewrite = advance(review, 'review', 2)
  assert.throws(() => advance(rewrite, 'sign', 1), /blocked/)
  assert.equal(advance(advance(rewrite, 'revise', 1), 'sign', 1).status, 'done')
  const plan = projectTemplate(source, 'Review template')
  assert.equal(templateIssue(plan), null)
  assert.equal(plan.plan.schemaVersion, '1.4')
  assert.equal(plan.plan.tasks[1].subtasks[1].value, 0)
  assert.equal(
    metrics([
      { value: 1, steps: 1, weight: 10000 },
      { value: 0, steps: 2, weight: 1 },
    ]).percent,
    99,
  )
})
test('nested decisions, disjoint parallel lanes, joins, and copies preserve dependencies', () => {
  const recipe = copyProcedure(extractProcedure(task))
  const [draw, gate, skip, sign] = recipe.workflow.nodes
  assert.equal(skip.when.step, gate.id)
  assert.notEqual(skip.when.step, 'review')
  const [a, b, c, d] = recipe.subtasks
  a.value = 4
  b.value = 1
  Object.assign(c, { kind: 'choice', steps: 2, options: ['A', 'B'] })
  sign.when = { step: skip.id, answer: 1 }
  assert.equal(inspectFlow(recipe.workflow, recipe.subtasks).skipped.size, 2)
  assert.equal(flowIssue(recipe.workflow, recipe.subtasks), null)
  b.value = 2
  d.value = 1
  assert.equal(flowIssue(recipe.workflow, recipe.subtasks), 'workflow_blocked')
  c.value = 1
  assert.equal(flowIssue(recipe.workflow, recipe.subtasks), null)
  draw.when = { step: skip.id, answer: 2 }
  assert.equal(flowIssue(recipe.workflow, recipe.subtasks), 'workflow_cycle')
})
const doc = procedureTemplate(extractProcedure(task), 'en', 'Approvals')
doc.fields = [
  {
    key: 'screens',
    label: 'Screens',
    type: 'number',
    formula: 'max(2,ceil(total / days))',
    targets: ['draw'],
  },
  { key: 'total', label: 'All screens', type: 'number', formula: 'videos * {{screen-types}}' },
  { key: 'videos', type: 'number', label: 'Videos', default: '8' },
  { key: 'days', type: 'number', label: 'Days', default: '5' },
  { key: 'screen-types', type: 'number', label: 'Types', default: '3' },
]
test('numeric formulas use only declared inputs and cannot be overridden by a run or preset', () => {
  readTemplate(doc)
  const options = {
    start: '2027-01-01',
    today: '2027-01-01',
    values: { screens: '99', total: '500' },
  }
  assert.equal(instantiate(doc, options).subtasks[0].steps, 5)
  assert.equal(presetValues(doc.fields, options.values).total, undefined)
  assert.equal(instantiate(doc, { ...options, values: { days: '3' } }).subtasks[0].steps, 8)
  assert.throws(() => instantiate(doc, { ...options, values: { days: '0' } }))
  assert.throws(() => instantiate(doc, { ...options, values: { videos: '50000' } }))
  assert.equal(calculate(expression('ceil(0.1 * 3 * 10)').tree, {}), 3)
  assert.deepEqual(resolveFields(doc.fields, {}, { days: '0' }).invalid, ['screens'])
})
test('malformed or cyclic expressions cannot run, and substitutions never alias different inputs', () => {
  for (const f of [
    'days; 5',
    'total+alert(10)',
    '1/',
    'constructor()',
    'a[b]',
    '1000x',
    '5 ** 3',
    'min(2)',
    '1.1.1',
    '('.repeat(30) + '1' + ')'.repeat(30),
  ])
    assert.throws(() => expression(f), /formula/)
  for (const key of ['screens', 'total', 'missing'])
    assert.throws(() =>
      formulaGraph(doc.fields.map((f) => (f.key === 'total' ? { ...f, formula: key } : f))),
    )
  const other = structuredClone(doc)
  other.fields[2].default = '4'
  const merged = appendTemplate(doc, other).template
  readTemplate(merged)
  const body = instantiate(merged, { start: '2027-01-01', today: '2027-01-01' })
  assert.deepEqual(
    body.subtasks.filter((x) => x.kind === 'slider').map((s) => s.steps),
    [5, 3],
  )
})
