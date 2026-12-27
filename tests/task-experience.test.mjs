import test from 'node:test'
import assert from 'node:assert/strict'
import { quickPlan } from '../lib/quick-plan.ts'
import { parseProjectPlanJson } from '../lib/plan-validation.ts'
import { SAMPLE_PLAN } from '../lib/sample-plan.ts'
import { translator } from '../lib/i18n.ts'
import { LANGUAGES } from '../lib/languages.ts'
import { advance, metrics, replaceTask } from '../lib/subtasks.ts'
import { extendSchedule, keepSchedule, taskWindow } from '../lib/task-dates.ts'
import { recordTasks, keepHistory } from '../lib/task-history.ts'
import { partCount, progressLabel, remaining } from '../lib/progress-label.ts'
import { draftKey, readCapture, writeCapture, forgetSharedDrafts } from '../lib/capture-draft.ts'
import { activityData, activityLabels } from '../components/board/activity-data.ts'
import { indexPlan } from '../components/board/board-logic.ts'
import { readLibrary, saveEntry } from '../lib/library.ts'

function quick() {
  const { plan } = quickPlan('vi', 'Sổ ảnh của lớp', 'Sửa ảnh rồi gửi in\nDuyệt bìa\nGửi nhà in')
  const dates = { startDate: '2026-12-27', endDate: '2027-01-23' }
  Object.assign(plan.project, dates, { timeZone: 'Asia/Ho_Chi_Minh' })
  Object.assign(plan.periods[0], dates)
  const subtasks = [
    { id: 'ready', title: 'Đã gửi in', kind: 'check', steps: 1, value: 0 },
    { id: 'photo', title: 'Sửa ảnh', kind: 'slider', steps: 12, value: 0, unit: 'ảnh' },
  ]
  plan.tasks[2].dependsOn = [plan.tasks[1].id]
  return replaceTask(plan, { ...plan.tasks[0], subtasks })
}

const vi = translator('vi')
function slider(plan, value) {
  return replaceTask(plan, advance(plan.tasks[0], 'photo', value))
}
function fakeStore() {
  const values = new Map()
  return {
    get length() {
      return values.size
    },
    key: (i) => [...values.keys()][i] ?? null,
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
  }
}

test('extending the implicit 28-day schedule saves the date, dependencies and work together', () => {
  const before = slider(quick(), 7)
  const task = { ...before.tasks[2], startDate: '2027-01-19', dueDate: '2027-01-30' }
  const range = taskWindow(before, task)
  assert.deepEqual(range, {
    start: '2026-12-27',
    end: '2027-01-30',
    extended: true,
    reversed: false,
    invalid: false,
  })
  const plan = replaceTask(extendSchedule(before, task), task)
  assert.equal(plan.periods[0].endDate, task.dueDate)
  assert.equal(plan.project.endDate, task.dueDate)
  assert.equal(before.periods[0].endDate, '2027-01-23')
  assert.equal(plan.tasks[2].dependsOn[0], before.tasks[1].id)
  assert.equal(plan.tasks[0].subtasks[1].value, 7)
  const disk = fakeStore()
  saveEntry(disk, { id: crypto.randomUUID(), plan, revision: 0, sample: false, updated: 0 })
  assert.deepEqual(readLibrary(disk).entries[0].plan, plan)
})

test('both ends may grow, interior periods, milestones and the original plan stay intact', () => {
  const plan = structuredClone(SAMPLE_PLAN)
  const previous = structuredClone(plan)
  const dates = { startDate: '2023-12-01', dueDate: '2030-05-31' }
  const next = extendSchedule(plan, dates)
  assert.deepEqual(plan, previous)
  assert.deepEqual(next.periods.slice(1, -1), previous.periods.slice(1, -1))
  assert.equal(next.periods.at(-1).endDate, dates.dueDate)
  assert.equal(next.periods[0].startDate, dates.startDate)
  assert.equal(next.periods.at(-1).startDate, plan.periods.at(-1).startDate)
  assert.equal(next.periods[0].endDate, plan.periods[0].endDate)
  assert.equal(next.tasks, plan.tasks)
  assert.equal(next.milestones, plan.milestones)
  assert.ok(parseProjectPlanJson(JSON.stringify(next)).plan)
})

test('a single date before or after a project can extend it, a reversed or invalid interval cannot', () => {
  const plan = quick()
  assert.equal(extendSchedule(plan, { dueDate: '2026-12-09' }).project.startDate, '2026-12-09')
  assert.equal(extendSchedule(plan, { startDate: '2028-02-29' }).project.endDate, '2028-02-29')
  assert.equal(taskWindow(plan, { startDate: '2027-01-30', dueDate: '2027-01-27' }).reversed, true)
  for (const dates of [
    {},
    { dueDate: null },
    { dueDate: '2027-01-23' },
    { startDate: '2026-12-27' },
    { startDate: '2027-02-29' },
    { dueDate: '0000-01-01' },
    { startDate: '2027-01-30', dueDate: '2027-01-27' },
  ]) {
    assert.equal(extendSchedule(plan, dates), plan)
  }
})

test('declining an extension keeps the other edits and never puts the end before the start', () => {
  const plan = quick()
  const initial = { startDate: '2027-01-05', dueDate: '2027-01-20' }
  const cancel = (dates) => keepSchedule(plan, dates, initial)
  assert.deepEqual(cancel({ startDate: '2027-01-19', dueDate: '2027-02-01' }), {
    startDate: '2027-01-19',
    dueDate: '2027-01-20',
  })
  assert.deepEqual(cancel({ startDate: '2026-12-24', dueDate: '2027-01-11' }), {
    startDate: initial.startDate,
    dueDate: '2027-01-11',
  })
  assert.deepEqual(cancel({ startDate: '2027-01-23', dueDate: '2027-02-01' }), {
    startDate: '2027-01-23',
    dueDate: null,
  })
  assert.deepEqual(cancel({ startDate: '2026-12-22', dueDate: '2027-01-01' }), {
    startDate: undefined,
    dueDate: '2027-01-01',
  })
  assert.deepEqual(cancel({ startDate: '2026-12-22', dueDate: '2027-02-01' }), initial)
})

test('mixed work has a measurable step and a separate checkbox while totals still count complete tasks', () => {
  const task = slider(quick(), 7).tasks[0]
  assert.equal(metrics(task.subtasks).percent, 29)
  assert.equal(metrics(task.subtasks).done, 0)
  assert.deepEqual(progressLabel(task, vi), {
    text: '7/12 ảnh',
    pending: 'Đã gửi in',
    detail: 'Sửa ảnh',
  })
  const summary = partCount(task.subtasks)
  assert.deepEqual(summary, { done: 0, total: 2, slider: { value: 7, steps: 12, unit: 'ảnh' } })
  assert.equal(remaining(summary, vi), 'Còn 5 ảnh')
  assert.equal(remaining(null, vi), undefined)
  const after = advance(task, 'ready', 1)
  assert.equal(progressLabel(after, vi).pending, undefined)
  assert.equal(advance(after, 'photo', 12).status, 'done')
  assert.equal(progressLabel(quick().tasks[1], vi), undefined)
  for (const lang of LANGUAGES) {
    const tr = translator(lang)
    assert.match(remaining(summary, tr), /5.*ảnh|ảnh.*5/)
    assert.doesNotMatch(remaining(summary, tr), /\{\d\}/)
  }
})

test('several sliders show the one already in progress and respect workflow prerequisites', () => {
  const task = slider(quick(), 7).tasks[0]
  const extra = { ...task.subtasks[1], id: 'proof', value: 0, title: 'In thử', unit: 'tờ' }
  task.subtasks.unshift(extra)
  assert.deepEqual(progressLabel(task, vi), {
    text: '7/12 ảnh · Còn 2 phần khác',
    detail: 'Sửa ảnh',
  })
  assert.equal(partCount(task.subtasks).slider.unit, 'ảnh')
  const parts = task.subtasks.slice(1)
  const node = (id, partId, dependsOn = []) => ({
    id,
    chainId: 'main',
    title: id,
    instructions: id,
    partIds: [partId],
    dependsOn,
  })
  const gated = {
    ...task,
    subtasks: [parts[0], extra],
    workflow: {
      title: 'Proof',
      chains: [{ id: 'main', title: 'Main' }],
      nodes: [node('a', 'ready'), node('b', 'proof', ['a'])],
    },
  }
  assert.equal(progressLabel(gated, vi).text, vi('{0}/{1} việc con đã xong', 0, 2))
  gated.subtasks[0].value = 1
  assert.equal(progressLabel(gated, vi).text, '0/12 tờ')
})

const now = Date.parse('2026-12-27T08:00:00Z')
test('a keyboard run is saved seven times and reads as one change after reload', () => {
  const disk = fakeStore()
  let entry = saveEntry(disk, {
    id: crypto.randomUUID(),
    plan: quick(),
    revision: 0,
    sample: false,
    updated: 0,
  })
  for (let n = 1; n <= 7; n++) {
    entry = saveEntry(disk, { ...entry, plan: slider(entry.plan, n) })
    const stored = readLibrary(disk).entries[0]
    assert.equal(stored.plan.tasks[0].subtasks[1].value, n)
    assert.equal(stored.revision, n + 1)
    assert.equal(stored.history.length, 1)
  }
  const [event] = entry.history
  assert.equal(event.kind, 'started')
  assert.deepEqual(event.range, { partId: 'photo', before: 0, after: 7, steps: 12 })
  const data = activityData(entry.plan.tasks, entry.history, entry.plan.project.timeZone)
  assert.equal(data.changes.length, 1)
  const label = activityLabels(vi, indexPlan(entry.plan))
  assert.match(label(event), /Sửa ảnh · 0 → 7\/12 ảnh/)
  const later = slider(entry.plan, 9)
  const log = recordTasks(entry.plan, later, entry.history, event.at + 31000)
  assert.equal(log.length, 2)
  assert.match(label(log[0]), /7 → 9\/12/)
  assert.match(label(log[1]), /0 → 7\/12/)
})

test('coalescing respects local midnight, handoffs, task metadata and resets', () => {
  const before = quick(),
    step = slider(before, 1),
    more = slider(before, 2)
  const [first] = recordTasks(before, step, [], now)
  const midnight = Date.parse('2026-12-27T17:00:00Z')
  assert.equal(recordTasks(step, more, [{ ...first, at: midnight - 1 }], midnight).length, 2)
  assert.equal(recordTasks(step, more, [first], now - 1).length, 2)
  assert.equal(recordTasks(step, before, [first], now + 5).length, 2)
  const edited = structuredClone(more)
  edited.tasks[0].title = 'A new title'
  assert.equal(recordTasks(step, edited, [first], now + 6).length, 2)
  const assigned = structuredClone(step)
  assigned.people = [
    { id: 'an', name: 'An', role: 'Design' },
    { id: 'mai', name: 'Mai', role: 'Layout' },
  ]
  assigned.tasks[0].assigneeIds = ['an']
  const transfer = slider(assigned, 2)
  transfer.tasks[0].assigneeIds = ['mai']
  const log = recordTasks(assigned, transfer, [{ ...first, people: ['an'] }], now + 10)
  assert.equal(log[0].kind, 'moved')
  assert.deepEqual(log[0].from, ['an'])
  assert.deepEqual(log[0].people, ['mai'])
  assert.deepEqual(log.at(-1).range, first.range)
  const other = structuredClone(step)
  other.tasks[1].title = 'A different task'
  const edits = recordTasks(step, other, [first], now + 30)
  assert.equal(recordTasks(other, slider(other, 2), edits, now + 32).length, 3)
})

test('separate starts, completion, reopening and progress when using the same slider', () => {
  const before = quick()
  before.tasks[0].subtasks.shift()
  let events = [],
    plan = before
  for (const [i, n] of [5, 11, 12, 11, 9, 7].entries()) {
    const next = slider(plan, n)
    events = recordTasks(plan, next, events, now + i)
    plan = next
  }
  assert.deepEqual(
    events.map((e) => [e.kind, e.range.before, e.range.after]),
    [
      ['progress', 11, 7],
      ['reopened', 12, 11],
      ['done', 11, 12],
      ['started', 0, 11],
    ],
  )
})

test('history does not invent measurements or relabel old measurements after a step edit', () => {
  const plan = quick(),
    next = slider(plan, 1)
  const [item] = recordTasks(plan, next, [], now)
  for (const props of [
    { before: -1 },
    { after: 13 },
    { after: 0.5 },
    { steps: 11 },
    { partId: 'ready' },
    { partId: 'removed' },
  ]) {
    const [retained] = keepHistory([{ ...item, range: { ...item.range, ...props } }], next)
    assert.equal(retained.range, undefined)
  }
  for (const changes of [{ unit: 'pages' }, { title: 'Reshoot' }, { steps: 20 }]) {
    const changed = structuredClone(next)
    Object.assign(changed.tasks[0].subtasks[1], changes)
    const log = recordTasks(next, changed, [item], now + 1)
    assert.equal(log.at(-1).range, undefined)
  }
  const oldStyle = { ...item }
  delete oldStyle.range
  assert.doesNotMatch(activityLabels(vi, indexPlan(next))(oldStyle), /→|12/)
  assert.deepEqual(keepHistory([oldStyle], next), [oldStyle])
})

function capture(plan) {
  return {
    text: '- [x] Đặt giấy\n- [ ] Duyệt bìa\n- [ ] Gửi nhà in',
    done: true,
    place: { periodId: plan.periods[0].id, goalId: plan.goals[0].id, memberId: null },
  }
}
test('an unsubmitted multiline note belongs to this tab, project and account only', () => {
  const disk = fakeStore(),
    plan = quick(),
    draft = capture(plan)
  const key = draftKey('photos')
  assert.equal(writeCapture(key, draft, disk), true)
  assert.deepEqual(readCapture(key, plan, disk), draft)
  assert.equal(readCapture(key, plan, fakeStore()), null)
  assert.equal(readCapture(draftKey('photos', 'a'), plan, disk), null)
  assert.equal(readCapture(draftKey('book'), plan, disk), null)
  assert.equal(readCapture(null, plan, disk), null)
  assert.equal(readLibrary(disk).entries.length, 0)
  assert.equal(writeCapture(key, null, disk), true)
  assert.equal(readCapture(key, plan, disk), null)
})

test('a stale person, goal or period cannot receive tasks restored after a reload', () => {
  const disk = fakeStore(),
    plan = quick(),
    draft = capture(plan)
  const key = draftKey('photos')
  writeCapture(key, { ...draft, place: { periodId: 'old', goalId: 'old', memberId: 'old' } }, disk)
  assert.deepEqual(readCapture(key, plan, disk), {
    ...draft,
    place: { periodId: '', goalId: '', memberId: null },
  })
  disk.setItem(key, '{')
  assert.equal(readCapture(key, plan, disk), null)
  disk.setItem(key, JSON.stringify({ text: ['one'], done: 0 }))
  assert.equal(readCapture(key, plan, disk), null)
  assert.equal(writeCapture(null, draft, disk), false)
  const blocked = {
    getItem() {
      throw Error('blocked')
    },
    setItem() {
      throw Error('quota')
    },
  }
  assert.equal(readCapture(key, plan, blocked), null)
  assert.equal(writeCapture(key, draft, blocked), false)
})

test('signing out clears only that account’s temporary entries', () => {
  const disk = fakeStore(),
    plan = quick(),
    draft = capture(plan)
  for (const account of ['a', 'ab', undefined])
    for (const id of ['photos', 'book']) writeCapture(draftKey(id, account), draft, disk)
  forgetSharedDrafts('a', disk)
  assert.equal(disk.length, 4)
  assert.equal(readCapture(draftKey('book', 'a'), plan, disk), null)
  assert.deepEqual(readCapture(draftKey('book', 'ab'), plan, disk), draft)
  assert.deepEqual(readCapture(draftKey('photos'), plan, disk), draft)
})
