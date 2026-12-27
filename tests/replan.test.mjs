import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { scanDeadlines } from '../lib/deadlines.ts'
import {
  timeline,
  tickStride,
  dayStamp,
  dayNumber,
  shiftRange,
  dateConflicts,
} from '../lib/timeline.ts'
import { SAMPLE_PLAN, scheduleExample } from '../lib/sample-plan.ts'
import { validateProjectPlan } from '../lib/plan-validation.ts'
import { extraCall } from '../scripts/mcp-tools.mjs'
import { instantiate, shareDraft } from '../lib/templates.ts'
import {
  fingerprint,
  selection,
  readSelection,
  parseChanges,
  reviewChanges,
  workloadShift,
  assignmentEdits,
} from '../lib/changes.ts'
const board = () => structuredClone(SAMPLE_PLAN)
const request = (edits, scope = ['giay', 'xac-nhan']) => ({
  format: 'purrgress.changes/1',
  reason: 'Review planned work',
  base: '0'.repeat(64),
  scope,
  edits,
})
function preview(ops, scope) {
  const doc = request(ops, scope)
  return reviewChanges(board(), doc, doc.base, doc.scope)
}
test('Gantt covers inclusive days, leap years, zoom limits, gaps and only visible dependency endpoints', () => {
  const plan = scheduleExample()
  assert.ok(validateProjectPlan(plan).plan)
  const span = { id: '', ...plan.project }
  const data = timeline(plan, plan.tasks, span)
  assert.equal(data.days, 28)
  assert.equal(
    data.edges.length,
    plan.tasks.reduce((s, t) => s + t.dependsOn.length, 0),
  )
  assert.equal(data.markers.length, 4)
  assert.ok(!data.rows.some((row) => row.late))
  assert.equal(data.rows[0].progress, 100)
  assert.equal(dayStamp(dayNumber('2028-02-28') + 1), '2028-02-29')
  assert.equal(dayNumber('2027-03-15') - dayNumber('2027-03-13'), 2)
  assert.ok(3652059 / tickStride(3652059, 48000) < 700)
  assert.equal(timeline(plan, [plan.tasks[1]], plan.periods[0]).edges.length, 0)
  const delayed = board()
  delayed.tasks[0].dueDate = '2027-03-06'
  const late = timeline(delayed, delayed.tasks, span)
  assert.ok(late.rows.find((r) => r.task.id === 'xac-nhan').late)
  assert.ok(late.rows.every((r) => r.start <= r.end))
})
test('conflicting dates preserve excerpts, language, period at sentence end and ambiguity', () => {
  const sources = [
    { name: 'a', text: 'Minutes\nBản in ngày 04/03/2027.' },
    { name: 'b', text: 'Gửi giấy đồng ý hạn 06/03/2027.' },
  ]
  const result = scanDeadlines(sources, 'dmy')
  assert.deepEqual(result.dates, ['2027-03-04', '2027-03-06'])
  assert.equal(result.matches[0].line, 2)
  assert.equal(result.conflict, true)
  assert.equal(result.matches[0].ambiguous, true)
  assert.equal(result.matches[1].quote, sources[1].text)
  assert.equal(scanDeadlines(sources, 'mdy').matches[0].date, '2027-04-03')
  const names = [
    'March 4, 2027',
    '4 de marzo de 2027',
    '4 mars 2027',
    '4 de março de 2027',
    '2027年3月4日',
    '2027년 3월 4일',
    'ngày 4 tháng 3 năm 2027',
    '2027-03-04',
  ]
  for (const line of names)
    assert.deepEqual(scanDeadlines([{ name: 'a', text: line }], 'dmy').dates, ['2027-03-04'], line)
  const partial = [{ name: 'a', text: 'Due 29/02.' }]
  assert.ok(scanDeadlines(partial, 'dmy').needsYear)
  assert.deepEqual(scanDeadlines(partial, 'dmy', 2028).dates, ['2028-02-29'])
  assert.deepEqual(scanDeadlines(partial, 'dmy', 2027).dates, [])
  assert.throws(() =>
    scanDeadlines([...sources, ...sources, ...sources, ...sources, ...sources], 'dmy'),
  )
  assert.ok(scanDeadlines([{ name: 'many', text: '2027-10-05\n'.repeat(200) }], 'dmy').truncated)
})
test('the shared selection hides names, unselected notes, attachments and milestones and binds to the full board', async () => {
  const plan = board()
  const base = await fingerprint(plan)
  const payload = selection(plan, base, ['giay'])
  assert.equal(payload.snapshot.tasks.find((t) => t.id === 'giay').title, plan.tasks[2].title)
  assert.equal(payload.snapshot.milestones.length, 0)
  assert.ok(!JSON.stringify(payload).includes(plan.tasks.at(-1).title))
  assert.equal(payload.snapshot.people[0].name, 'Member 1')
  assert.equal(base, await fingerprint(Object.fromEntries(Object.entries(plan).reverse())))
  plan.tasks.at(-1).title += '!'
  assert.notEqual(base, await fingerprint(plan))
  assert.throws(() => readSelection({ ...payload, credentials: 'bad' }))
  assert.throws(() => readSelection({ ...payload, scope: ['missing'] }))
})
test('proposal is atomic, scoped, does not rewrite progress, validates references and rejects stale boards', () => {
  const edit = {
    taskId: 'giay',
    set: { dueDate: '2027-03-06', startDate: '2027-03-02', effortMinutes: 120 },
  }
  const p = preview([edit])
  assert.equal(p.plan.tasks[2].dueDate, '2027-03-06')
  assert.deepEqual(p.plan.tasks[2].subtasks, board().tasks[2].subtasks)
  assert.equal(p.plan.schemaVersion, '1.2')
  assert.equal(board().tasks[2].dueDate, '2027-03-05')
  const bad = [
    { ...edit, set: { dependsOn: ['mau-trang'] } },
    { ...edit, set: { assigneeIds: ['unknown'] } },
    { ...edit, set: { status: 'done' } },
    { ...edit, set: { effortMinutes: -1 } },
    { ...edit, set: { dueDate: '2026-01-01' } },
    { ...edit, taskId: 'pdf' },
  ]
  for (const item of bad) assert.throws(() => preview([edit, item]), JSON.stringify(item))
  assert.throws(
    () => reviewChanges(board(), request([edit]), '1'.repeat(64), ['giay']),
    /stale_board/,
  )
  assert.throws(
    () => reviewChanges(board(), request([edit]), '0'.repeat(64), ['giay']),
    /outside_scope/,
  )
  assert.throws(
    () => preview([{ taskId: 'tuyen-anh', set: { title: 'changed' } }], ['tuyen-anh']),
    /finished/,
  )
  assert.throws(() => parseChanges('{"edits":[],"edits":[]}'))
  assert.throws(
    () => preview([{ taskId: 'giay', progress: { status: 'done' } }]),
    /workflow_invalid/,
  )
  assert.throws(
    () => preview([{ taskId: 'chot-anh', progress: { status: 'done' } }], ['chot-anh']),
    /blocked/,
  )
  assert.throws(
    () => preview([edit, { taskId: 'xac-nhan', progress: { status: 'done' } }]),
    /mixed_progress/,
  )
  const part = board().tasks[2].subtasks[0]
  const next = preview([{ taskId: 'giay', progress: { partId: part.id, value: 1 } }])
  assert.equal(next.plan.tasks[2].subtasks[0].value, 1)
  const added = {
    ...board().tasks[0],
    id: 'new-1',
    title: 'Follow up',
    dependsOn: ['giay'],
    status: 'todo',
  }
  assert.equal(preview([{ add: added }]).plan.tasks.length, 12)
})
test('assignment simulation preserves effort shares and makes overload visible', () => {
  const p = board(),
    ids = p.tasks
      .filter((t) => t.status !== 'done')
      .slice(0, 8)
      .map((t) => t.id)
  const person = p.people.find((p) => p.name === 'Nam')
  const changed = preview(assignmentEdits(ids, [person.id]), ids)
  const delta = workloadShift(p, changed.plan)
  assert.ok(delta.some((d) => d.person === person.id && d.excessAfter === 90))
  assert.equal(
    delta.reduce((s, c) => s + c.minutesBefore - c.minutesAfter, 0),
    0,
  )
})
test('the workload preview distinguishes missing estimates, explicit zero and no assignments', () => {
  const p = board()
  const person = p.people[0]
  const task = { ...p.tasks[0], assigneeIds: [], effortMinutes: null }
  const before = { ...p, tasks: [task] }
  const assigned = { ...p, tasks: [{ ...task, assigneeIds: [person.id] }] }
  const measured = { ...p, tasks: [{ ...assigned.tasks[0], effortMinutes: 0 }] }
  const changed = workloadShift(before, assigned)[0]
  assert.deepEqual(
    [changed.tasksBefore, changed.unknownBefore, changed.tasksAfter, changed.unknownAfter],
    [0, 0, 1, 1],
  )
  const estimated = workloadShift(assigned, measured)[0]
  assert.equal(estimated.minutesAfter, 0)
  assert.equal(estimated.tasksAfter, 1)
  assert.equal(estimated.unknownAfter, 0)
  assert.equal(workloadShift(assigned, before)[0].tasksAfter, 0)
})
test('members turn into independent variables without replacing substrings inside words', () => {
  const p = board()
  p.project.name = 'Analysis by An'
  const doc = shareDraft(p, (n) => 'Member ' + n)
  assert.equal(doc.plan.project.name, 'Analysis by {{person1}}')
  const q = instantiate(doc, {
    today: '2027-03-01',
    start: '2027-03-01',
    values: { person1: 'Ana', person2: 'B', person3: 'C' },
  })
  assert.equal(q.project.name, 'Analysis by Ana')
  assert.equal(q.people[0].name, 'Ana')
  assert.ok(q.tasks.every((t) => t.status === 'todo'))
})
test('MCP converts a workflow with no secrets to a reusable template, then attaches it to an independent task', async () => {
  const p = JSON.parse(readFileSync('contracts/examples/workflow.json'))
  const task = p.tasks.find((t) => t.workflow)
  const selectionJSON = JSON.stringify(selection(p, await fingerprint(p), [task.id]))
  const create = await extraCall('propose_template', { selectionJSON, taskId: task.id })
  assert.equal(create.isError, false)
  const { templateJSON } = JSON.parse(create.content[0].text)
  assert.ok(JSON.parse(templateJSON).procedure.subtasks.every((p) => p.value === 0))
  const other = board()
  const scoped = selection(other, await fingerprint(other), ['giay'])
  const result = await extraCall('instantiate_template', {
    selectionJSON: JSON.stringify(scoped),
    templateJSON,
    taskId: 'giay',
    valuesJSON: '{}',
    today: '2027-03-01',
    start: '2027-03-01',
  })
  assert.equal(result.isError, false, JSON.stringify(result))
  const patch = parseChanges(JSON.parse(result.content[0].text).changesJSON)
  assert.ok(reviewChanges(other, patch, scoped.base, scoped.scope).plan.tasks[2].workflow)
})

test('Gantt moves preserve duration, handles clamp at the opposite end and bounds are inclusive', () => {
  assert.deepEqual(shiftRange(2, 5, -12, 'move', 0, 16), { start: 0, end: 3 })
  assert.deepEqual(shiftRange(2, 5, 30, 'move', 0, 16), { start: 13, end: 16 })
  assert.deepEqual(shiftRange(2, 5, 8, 'start', 0, 16), { start: 5, end: 5 })
  assert.deepEqual(shiftRange(2, 5, -8, 'end', 0, 16), { start: 2, end: 2 })
  assert.deepEqual(shiftRange(2, 5, 3, 'end', 0, 16), { start: 2, end: 8 })
  assert.throws(() => shiftRange(2, 5, 1.1, 'move', 0, 16))
})
test('Gantt warns about later tasks and handoffs before a move without rewriting them', () => {
  const plan = scheduleExample()
  const before = structuredClone(plan)
  const source = plan.tasks.find((t) => t.id === 'xac-nhan')
  const risks = dateConflicts(plan, source.id, '2027-03-06', '2027-03-08')
  assert.ok(risks.blocking.some((t) => t.dependsOn.includes(source.id)))
  assert.equal(risks.milestones.length, 1)
  const original = dateConflicts(plan, source.id, source.startDate, source.dueDate)
  assert.equal(original.blocking.length, 0)
  assert.equal(original.milestones.length, 0)
  assert.deepEqual(plan, before)
})
