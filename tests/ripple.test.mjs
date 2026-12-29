import { test } from 'node:test'
import assert from 'node:assert/strict'
import { applyDates, previewDates, reschedule, scheduleFloat } from '../lib/ripple.ts'
import { scheduleExample } from '../lib/sample-plan.ts'
import { keepSchedule } from '../lib/task-dates.ts'
import { counterForecasts, taskPace, pace, paceTrial, remainingSteps } from '../lib/pace.ts'
import { countHint, counter, withReview } from '../lib/task-presets.ts'
import { recordTasks } from '../lib/task-history.ts'
import { advance, metrics, replaceTask } from '../lib/subtasks.ts'
import { translator } from '../lib/i18n.ts'
import { quickPlan } from '../lib/quick-plan.ts'
import { validateProjectPlan } from '../lib/plan-validation.ts'
const d = (n) => '2028-02-' + String(n).padStart(2, '0')
function example() {
  const plan = quickPlan('en', 'Museum visit', 'Print\nDeliver\nInvite\nOpen').plan
  plan.project.startDate = plan.periods[0].startDate = d(1)
  plan.project.endDate = plan.periods[0].endDate = d(25)
  const [a, b, c, f] = plan.tasks
  Object.assign(a, { startDate: d(2), dueDate: d(8) })
  Object.assign(b, { startDate: d(9), dueDate: d(11), dependsOn: [a.id] })
  Object.assign(c, { startDate: d(10), dueDate: d(15), dependsOn: [a.id] })
  Object.assign(f, { startDate: d(15), dueDate: d(17), dependsOn: [b.id, c.id] })
  plan.schemaVersion = '1.2'
  plan.tasks.reverse()
  plan.milestones = [
    {
      id: 'first',
      name: 'Delivery',
      criteria: 'Venue opens',
      periodId: f.periodId,
      dueDate: d(18),
      taskIds: [f.id],
    },
  ]
  return { plan, a, b, c, f }
}
test('March 8 vs 9 compares the same policy, including the moved task and every late milestone', () => {
  const plan = scheduleExample()
  const before = structuredClone(plan)
  const permission = plan.tasks.find(t => t.id === 'xac-nhan')
  const date = day => ({ ...permission, dueDate: '2027-03-' + day })
  for (const move of [false, true]) {
    const baseline = previewDates(plan, date('05'), move)
    assert.equal(baseline.option.count, 0)
    assert.equal(baseline.option.late, 0)
    assert.equal(baseline.option.moveDependents, move)
    assert.equal(baseline.cascade, false)
  }
  const pin = previewDates(plan, date('08'), true).option
  assert.deepEqual(pin, {
    start: '2027-03-03', end: '2027-03-08', moveDependents: true,
    count: 4, late: 1, finish: '2027-03-28',
  })
  const slack = previewDates(plan, date('06'), pin.moveDependents)
  assert.equal(slack.cascade, false)
  assert.equal(slack.option.moveDependents, true)
  const next = previewDates(plan, date('09'), slack.option.moveDependents)
  assert.deepEqual(next.option, { ...pin, end: '2027-03-09', count: 5, late: 2 })
  assert.equal(next.milestones[1].name, 'Chốt bản dàn trang')
  const solo = previewDates(plan, date('09'), false)
  assert.deepEqual(solo.option, { ...next.option, count: 1, late: 1, moveDependents: false })
  for (const trial of [next, solo, slack, previewDates(plan, date('22'), true)]) {
    const after = applyDates(plan, { ...permission, dueDate: trial.option.end }, trial.cascade)
    const changed = after.tasks.filter((task, i) => task.dueDate !== plan.tasks[i].dueDate)
    assert.equal(trial.option.count, changed.length)
    assert.equal(trial.option.finish, after.project.endDate)
    assert.equal(trial.option.late, after.milestones.filter(m =>
      m.dueDate && changed.some(t => m.taskIds.includes(t.id) && t.dueDate > m.dueDate)).length)
  }
  assert.deepEqual(plan, before)
})

test('declining a longer project restores the due date rather than removing the dependencies', () => {
  const plan = scheduleExample()
  const task = plan.tasks.find(t => t.id === 'xac-nhan')
  const change = { ...task, dueDate: '2027-03-22' }
  const trial = previewDates(plan, change, true)
  assert.equal(trial.cascade, true)
  assert.ok(change.dueDate < plan.project.endDate)
  assert.ok(trial.range.end > plan.project.endDate)
  const restored = keepSchedule(plan, change, task, true)
  assert.equal(restored.dueDate, task.dueDate)
  assert.equal(restored.startDate, task.startDate)
  assert.equal(keepSchedule(plan, { ...change, startDate: '2027-03-16' }, task, true).dueDate, null)
  assert.equal(keepSchedule(plan, change, task).dueDate, change.dueDate)
})

test('an out-of-range dependent date does not silently offer to save just the root', () => {
  const plan = scheduleExample()
  const change = { ...plan.tasks.find(t => t.id === 'xac-nhan'), dueDate: '9999-12-31' }
  const preview = previewDates(plan, change, true)
  assert.equal(preview.blocked, true)
  assert.equal(preview.option, undefined)
  assert.throws(() => applyDates(plan, change, true), /invalid_date/)
  assert.equal(previewDates(plan, change, false).option.count, 1)
})

test('a diamond moves once at a join, consuming slack first and retaining the original snapshot', () => {
  const { plan, a, b, c, f } = example(),
    next = { ...a, dueDate: d(15) }
  const before = structuredClone(plan)
  const slack = scheduleFloat(plan)
  assert.equal(slack.get(a.id).days, 3)
  assert.equal(slack.get(a.id).next, c.id)
  assert.equal(slack.get(b.id).days, 5)
  assert.equal(slack.get(c.id).days, 1)
  const trial = reschedule(plan, next)
  assert.deepEqual(
    trial.changes.map((s) => [s.before.title, s.by, s.after.dueDate]),
    [
      ['Invite', 5, d(20)],
      ['Deliver', 6, d(17)],
      ['Open', 5, d(22)],
    ],
  )
  assert.deepEqual(trial.milestones, plan.milestones)
  const no = applyDates(plan, next, false)
  assert.equal(no.tasks.find((t) => t.id === f.id).dueDate, d(17))
  const accepted = applyDates(plan, next, true)
  assert.ok(
    validateProjectPlan(accepted).plan,
    JSON.stringify(validateProjectPlan(accepted).issues),
  )
  assert.equal(accepted.tasks.find((t) => t.id === f.id).startDate, d(20))
  assert.equal(scheduleFloat(accepted).get(f.id).days, -4)
  assert.deepEqual(plan, before)
})
test('deadline trials can move dependent work without fixing an inferred start', () => {
  const { plan, a, b } = example()
  const next = { ...a, dueDate: d(15) }
  delete next.startDate
  assert.throws(() => reschedule(plan, next), /invalid_date/)
  delete a.startDate
  assert.throws(() => reschedule(plan, { ...next, startDate: '' }), /invalid_date/)
  const preview = reschedule(plan, next)
  const applied = applyDates(plan, next, true)
  assert.equal(applied.tasks.find((t) => t.id === a.id).startDate, undefined)
  assert.equal(applied.tasks.find((t) => t.id === a.id).dueDate, d(15))
  assert.equal(applied.tasks.find((t) => t.id === b.id).startDate, d(15))
  assert.deepEqual(preview.changes.find((s) => s.before.id === b.id).after,
    applied.tasks.find((t) => t.id === b.id))
  assert.ok(validateProjectPlan(applied).plan)
  assert.equal(a.dueDate, d(8))
})
test('shorter or unchanged edits never shift unrelated tasks and missing intervals are marked', () => {
  const { plan, a, b, c, f } = example()
  delete b.startDate
  assert.equal(scheduleFloat(plan).get(a.id).partial, true)
  assert.equal(reschedule(plan, { ...a, dueDate: d(7) }).changes.length, 0)
  assert.equal(reschedule(plan, { ...a, dueDate: d(9) }).changes.length, 0)
  delete f.startDate
  delete f.dueDate
  c.status = 'in_progress'
  const next = { ...a, dueDate: d(21) }
  const trial = reschedule(plan, next)
  assert.deepEqual(
    trial.changes.map((s) => s.after.id),
    [b.id],
  )
  assert.equal(trial.changes[0].after.startDate, undefined)
  assert.deepEqual(
    trial.pinned.map((t) => t.id),
    [c.id, f.id],
  )
  assert.equal(
    applyDates(plan, next, true).tasks.find((t) => t.id === c.id),
    c,
  )
})
test('an approved cascade can extend a project across leap day, without moving its milestone', () => {
  const { plan, a, b } = example()
  const result = applyDates(plan, { ...a, dueDate: d(29) }, true)
  assert.equal(result.project.endDate, '2028-03-07')
  assert.equal(result.periods.at(-1).endDate, result.project.endDate)
  assert.deepEqual(result.milestones, plan.milestones)
  assert.equal(result.tasks.find((t) => t.id === b.id).dueDate, '2028-03-02')
  assert.throws(() => applyDates(plan, { ...a, dueDate: d(30) }, true), /invalid_date/)
  a.dependsOn = [b.id]
  assert.throws(() => scheduleFloat(plan), /invalid_dependencies/)
})
const time = (n) => Date.parse(d(n) + 'T20:00:00Z')
const event = (n, id, kind = 'done', range) => ({ at: time(n), id, people: [], kind, range })
test('forecasts use calendar days in the project zone, including rest and rework, and stop for stale or short history', () => {
  const { plan, a, b, c, f } = example()
  a.status = b.status = c.status = 'done'
  const log = [
    event(1, a.id),
    event(2, b.id),
    event(4, c.id),
    event(5, f.id),
    event(6, f.id, 'reopened'),
  ]
  assert.equal(pace(plan.tasks, log.slice(0, 2), 'UTC', d(6)), null)
  const result = pace(plan.tasks, log, 'Asia/Ho_Chi_Minh', d(7))
  assert.equal(result.finish, d(9))
  assert.deepEqual(result.daily, [1, 1, 0, 1, 1, -1])
  assert.equal(pace(plan.tasks, log, 'UTC', d(17)), null)
  assert.equal(pace([a, b, c], log, 'UTC', d(6)), null)
})
test('slider forecasts ignore unrelated tasks, require continuous values, and never reuse an old scale', () => {
  const { a } = example()
  const task = {
    ...a,
    status: 'in_progress',
    subtasks: [{ id: 's', unit: 'pages', steps: 36, value: 9, kind: 'slider', title: 'Pages' }],
  }
  const step = (day, before, after, steps = 36) =>
    event(day, a.id, 'progress', { partId: 's', before, after, steps })
  const log = [step(3, 6, 9), step(2, 3, 6), step(1, 0, 3)]
  const p = taskPace(task, log, 'UTC', d(3))
  assert.equal(p.unit, 'pages')
  assert.equal(p.finish, d(12))
  assert.equal(p.remaining, 27)
  const mixed = { ...task, id: 'mixed', subtasks: [...task.subtasks, {kind:'check', id:'other'}] }
  const all = [...log,...log.map(e=>({...e,id:'mixed'})),event(1,'another')]
  assert.deepEqual([...counterForecasts([task, mixed], all, 'UTC', d(3))], [[task.id,p]])
  assert.equal(counterForecasts([task], log.slice(1), 'UTC', d(3)).size, 0)
  assert.equal(counterForecasts([task], log, 'UTC', d(14)).size, 0)
  assert.equal(counterForecasts([{...task,status:'done'}], log, 'UTC', d(3)).size, 0)
  assert.equal(taskPace(task, [log[0], step(2, 3, 5), log[2]], 'UTC', d(3)), null)
  assert.equal(taskPace(task, [log[0], log[1], step(1, 0, 3, 40)], 'UTC', d(3)), null)
  assert.equal(
    taskPace(
      task,
      log.map((e) => ({ ...e, id: 'unknown' })),
      'UTC',
      d(3),
    ),
    null,
  )
})

test('adding approval keeps the March 8 reading forecast and allows independent delivery trials', () => {
  const stamp = (n) => '2027-03-' + String(n).padStart(2, '0')
  let plan = quickPlan('vi', 'In sách', 'Soát 24 trang\nDuyệt\nIn sách\nĐóng gói').plan
  plan.schemaVersion = '1.4'
  plan.project.startDate = plan.periods[0].startDate = stamp(1)
  plan.project.endDate = plan.periods[0].endDate = stamp(15)
  const zone = plan.project.timeZone
  const [proof, review, print, pack] = plan.tasks
  const part = counter(proof.title, countHint(proof.title))
  Object.assign(proof, { startDate: stamp(1), dueDate: stamp(6), subtasks: [part] })
  Object.assign(review, { startDate: stamp(7), dueDate: stamp(8), dependsOn: [proof.id] })
  Object.assign(print, { startDate: stamp(9), dueDate: stamp(10), dependsOn: [review.id] })
  Object.assign(pack, { startDate: stamp(10), dueDate: stamp(11), dependsOn: [print.id] })
  plan.milestones = [{
    id: 'ship', name: 'Bàn giao', periodId: pack.periodId, criteria: 'Đã gửi sách',
    dueDate: stamp(12), taskIds: [pack.id],
  }]
  let history = []
  function save(task, day) {
    const next = replaceTask(plan, task)
    history = recordTasks(plan, next, history, Date.parse(stamp(day) + 'T10:00:00Z'))
    plan = next
  }
  for (const [day, value] of [[1, 4], [2, 8], [4, 12]])
    save(advance(plan.tasks[0], part.id, value), day)
  const draft = plan.tasks[0]
  const initial = taskPace(draft, history, zone, stamp(4))
  assert.equal(metrics(draft.subtasks).percent, 50)
  assert.deepEqual(paceTrial(initial), { end: stamp(8) })
  const readings = structuredClone(history)
  save({ ...draft, ...withReview(draft, translator('vi')) }, 4)
  const task = plan.tasks[0]
  assert.ok(validateProjectPlan(plan).plan)
  assert.equal(metrics(task.subtasks, task.workflow).percent, 30)
  assert.deepEqual(history.filter((e) => e.range), readings)
  const forecast = taskPace(task, history, zone, stamp(4))
  assert.equal(forecast.done, 12)
  assert.equal(forecast.total, 24)
  assert.equal(forecast.finish, initial.finish)
  const trial = paceTrial(forecast)
  assert.deepEqual(trial, { end: stamp(6), step: { part: part.id, title: part.title, finish: stamp(8) } })
  assert.equal(counterForecasts(plan.tasks, history, zone, stamp(4)).size, 0)
  assert.deepEqual(remainingSteps(task, part.id), [
    { title: 'Duyệt kết quả', conditional: false },
    { title: 'Chỉnh sửa', conditional: true },
    { title: 'Bàn giao', conditional: false },
  ])
  const reviewed = advance(advance(task, part.id, part.steps), task.subtasks[1].id, 1)
  assert.deepEqual(remainingSteps(reviewed, part.id), [{ title: 'Bàn giao', conditional: false }])
  const snapshot = structuredClone(plan)
  for (const [end, moves, late] of [[8, 1, 0], [9, 3, 0], [10, 3, 1]]) {
    const scenario = reschedule(plan, { ...task, dueDate: stamp(end) })
    assert.equal(scenario.changes.length, moves)
    assert.equal(scenario.milestones.length, late)
    assert.deepEqual(plan, snapshot)
  }
  const mixed = { ...task, workflow: undefined, subtasks: [task.subtasks[0], task.subtasks[2]] }
  assert.deepEqual(paceTrial(taskPace(mixed, history, zone, stamp(4))), trial)
  assert.equal(paceTrial({ ...forecast, target: undefined }), undefined)
  assert.equal(paceTrial({ ...forecast, target: stamp(10) }), undefined)
  assert.equal(paceTrial({ ...forecast, target: stamp(8) }).step.finish, stamp(8))
  assert.equal(paceTrial(null), undefined)
  assert.equal(paceTrial({ ...initial, target: initial.finish }), undefined)
})

import { extraCall } from '../scripts/mcp-tools.mjs'
import { selection } from '../lib/changes.ts'
import source from '../contracts/examples/decisions.json' with { type: 'json' }

async function inspect(plan, scope, extra = {}) {
  const selected = selection(plan, 'd'.repeat(64), scope)
  const answer = await extraCall('inspect_board', {
    selectionJSON: JSON.stringify(selected),
    ...extra,
  })
  return JSON.parse(answer.content[0].text)
}
test('MCP uses the same next step as the board, excluding a skipped correction and a locked task', async () => {
  const initial = source.tasks[1]
  const reviewed = advance(advance(initial, 'draw', 4), 'review', 1)
  const chosen = replaceTask(source, reviewed)
  const result = await inspect(chosen, [reviewed.id])
  assert.deepEqual(result.tasks[0].readySteps, ['sign'])
  assert.deepEqual(result.tasks[0].skippedSteps, ['revise'])
  const first = source.tasks[0]
  const blocked = replaceTask(source, {
    ...first,
    status: 'todo',
    subtasks: undefined,
    workflow: undefined,
  })
  assert.deepEqual((await inspect(blocked, [initial.id])).tasks[0].readySteps, [])
})
test('MCP previews a shift without revealing out-of-scope dates or suggesting any hidden edits', async () => {
  const { plan, a, b, c, f } = example()
  c.title = 'Client A, private project'
  const input = { moveTaskId: a.id, moveStart: d(2), moveDue: d(15) }
  const reading = await inspect(plan, [a.id, b.id], input)
  assert.equal(reading.move.saved, false)
  assert.equal(reading.move.outsideScopeCount, 2)
  assert.deepEqual(
    reading.move.following.map((s) => s.after.taskId),
    [b.id],
  )
  assert.equal(reading.move.following[0].after.due, d(17))
  assert.ok(!JSON.stringify(reading.move).includes(c.title))
  assert.ok(!JSON.stringify(reading.move).includes(f.id))
  assert.equal((await inspect(plan, [b.id], input)).error, 'outside_scope')
  assert.equal(
    (await inspect(plan, [a.id], { ...input, moveDue: '2028-02-31' })).error,
    'invalid_arguments',
  )
  assert.equal((await inspect(plan, [a.id], { moveStart: d(2) })).error, 'invalid_arguments')
})
