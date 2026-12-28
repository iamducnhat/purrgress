import test from 'node:test'
import assert from 'node:assert/strict'
import { indexPlan } from '../components/board/board-logic.ts'
import {
  activityData,
  activityColumns,
  activityLevel,
  activityLevels,
  activityLabels,
  calendarWindow,
  eventKey,
  historyLayout,
  historyPage,
  moveInCalendar,
} from '../components/board/activity-data.ts'
import { branches, nextActions, share } from '../components/board/overview-data.ts'
import { matches } from '../components/board/view.ts'
import { SAMPLE_PLAN } from '../lib/sample-plan.ts'
import { parseProjectPlanJson } from '../lib/plan-validation.ts'
import { assessWorkload } from '../lib/workload.ts'
import { affected, keepHistory, recordTasks } from '../lib/task-history.ts'
import { saveEntry, readLibrary } from '../lib/library.ts'
import { quickPlan, appendTasks } from '../lib/quick-plan.ts'
import { translator } from '../lib/i18n.ts'
import { example } from '../lib/hosted/usage.ts'
import { roadmapPlan } from '../web/tour/data.ts'
import { blankMember, blankMilestone, briefForEditing, revisePlan } from '../lib/intake.ts'

const today = '2027-03-06'
const photoBook = () => structuredClone(SAMPLE_PLAN)
const sum = (list, field) => list.reduce((total, item) => total + item[field], 0)
const task = (plan, id) => plan.tasks.find((t) => t.id === id)
const totals = (plan, tasks = plan.tasks) => branches(plan, tasks, indexPlan(plan), today)

test('history preserves the opened row across a save even at the fold, then pages from that row', () => {
  const old = Array.from({ length: 40 }, (_, i) => ({
    at: 100 - i,
    id: 'job',
    kind: 'progress',
    people: ['an'],
  }))
  const visible = historyPage(old, 8)
  const saved = [
    { at: 101, id: 'job', kind: 'done', people: ['nam'] },
    { at: 101, id: 'job', kind: 'moved', people: ['nam'], from: ['an'] },
    ...old,
  ]
  assert.equal(visible.length, 8)
  assert.notEqual(eventKey(saved[0]), eventKey(saved[1]))
  assert.equal(historyPage(saved, 8, eventKey(old[0])).length, 8)
  const kept = historyPage(saved, 8, eventKey(visible.at(-1)))
  assert.equal(kept.length, 10)
  assert.deepEqual(kept.slice(2).map(eventKey), visible.map(eventKey))
  assert.equal(historyPage(saved, kept.length + 24).length, 34)
  assert.equal(historyPage(saved, 8, 'removed').length, 8)
})

test('keyboard navigation uses populated days, keeps the same date when possible and stops at a boundary', () => {
  const rows = [[0, 2, 7, 8], [0, 4, 7], [0], [], [0, 3, 5]]
  assert.deepEqual(moveInCalendar(rows, 0, 2, 'ArrowRight'), [0, 7])
  assert.deepEqual(moveInCalendar(rows, 0, 2, 'ArrowLeft'), [0, 0])
  assert.deepEqual(moveInCalendar(rows, 0, 7, 'ArrowDown'), [1, 7])
  assert.deepEqual(moveInCalendar(rows, 0, 2, 'ArrowDown'), [1, 4])
  assert.deepEqual(moveInCalendar(rows, 1, 4, 'ArrowDown'), [2, 0])
  assert.deepEqual(moveInCalendar(rows, 4, 0, 'ArrowUp'), [2, 0])
  assert.deepEqual(moveInCalendar(rows, 4, 5, 'ArrowRight'), [4, 5])
  assert.deepEqual(moveInCalendar(rows, 1, 4, 'Home'), [1, 0])
  assert.deepEqual(moveInCalendar(rows, 1, 4, 'End'), [1, 7])
  assert.deepEqual(moveInCalendar(rows, 1, 7, 'Home', true), [0, 0])
  assert.deepEqual(moveInCalendar(rows, 1, 7, 'End', true), [4, 5])
  assert.deepEqual(moveInCalendar([[4, 5, 12]], 0, 4, 'ArrowLeft'), [0, 4])
  assert.equal(moveInCalendar(rows, 1, 7, 'Tab'), undefined)
  assert.equal(moveInCalendar(rows, 3, 0, 'ArrowLeft'), undefined)
})

test('a day preview and a history row describe the same handoff without naming an actor', () => {
  const index = indexPlan(photoBook())
  const transfer = { kind: 'moved', from: ['an'], people: ['linh'] }
  const labels = activityLabels(translator('vi'), index)
  assert.equal(labels(transfer), 'Đã đổi người phụ trách · An → Linh')
  assert.equal(labels(transfer, true), 'An → Linh')
  assert.equal(labels({ ...transfer, from: [] }, true), 'Chưa phân công → Linh')
  assert.equal(labels({ ...transfer, from: undefined }, true), 'Đã đổi người phụ trách')
  assert.equal(
    activityLabels(translator('en'), index)({ kind: 'done', people: ['an'] }, true),
    'Done',
  )
})

test('shared assignments show up for everyone but their hours add up to one project', () => {
  const plan = photoBook()
  const before = structuredClone(plan)
  const rows = totals(plan)
  assert.equal(rows.length, 3)
  assert.equal(sum(rows, 'minutes'), sum(plan.tasks, 'effortMinutes'))
  assert.deepEqual(
    rows.map((r) => r.tasks.length),
    [4, 5, 6],
  )
  assert.deepEqual(
    rows.map((r) => r.done),
    [1, 0, 0],
  )
  assert.deepEqual(
    rows.map((r) => r.blocked),
    [3, 4, 5],
  )
  assert.equal(sum(rows, 'finished'), 160)
  assert.deepEqual(
    rows.map((r) => r.late),
    [0, 1, 1],
  )
  const load = assessWorkload(plan)
  for (const [i, row] of rows.entries())
    assert.equal(row.minutes, sum(load.rows[i].assignments, 'minutes'))
  assert.deepEqual(plan, before)
})

test('a period view preserves people with no tasks and distinguishes unknown, unassigned and shared work', () => {
  const plan = photoBook()
  const original = task(plan, 'chot-anh')
  original.effortMinutes = 91
  task(plan, 'giay').assigneeIds = []
  task(plan, 'giay').effortMinutes = null
  plan.people[1].capacityMinutesPerWeek = 60
  const rows = totals(
    plan,
    plan.tasks.filter((t) => t.periodId === 'p1'),
  )
  assert.equal(share(original), 45.5)
  assert.equal(share(task(plan, 'giay')), null)
  assert.deepEqual(
    rows.map((r) => [r.id, r.tasks.length, r.minutes, r.missing]),
    [
      ['an', 2, 205.5, 0],
      ['linh', 2, 135.5, 0],
      ['nam', 0, 0, 0],
      ['', 1, 0, 1],
    ],
  )
  const workload = assessWorkload(plan)
  assert.equal(workload.unassigned, 1)
  assert.equal(
    workload.overloads.find((a) => a.person.id === 'linh' && a.period.id === 'p1').excess,
    76,
  )
})

test('a workload count opens exactly the matching tasks, including missing estimates and overdue work', () => {
  const plan = photoBook()
  task(plan, 'giay').effortMinutes = null
  task(plan, 'giay').assigneeIds = []
  task(plan, 'chot-anh').effortMinutes = null
  const index = indexPlan(plan)
  const rows = totals(plan)
  assert.ok(rows.some((row) => row.late && row.blocked))
  assert.equal(rows.find((row) => row.id === '').missing, 1)
  for (const row of rows) {
    for (const key of ['missing', 'late', 'blocked', 'done']) {
      const tasks = plan.tasks.filter(
        (t) =>
          (row.id ? t.assigneeIds.includes(row.id) : !t.assigneeIds.length) &&
          matches(t, index, key, today),
      )
      assert.equal(tasks.length, row[key], row.id + ' / ' + key)
    }
  }
})

test('personal work groups by goal and empty projects do not suggest nonexistent actions', () => {
  const { plan } = quickPlan('en', 'Small project', '')
  assert.equal(nextActions([], indexPlan(plan), today, null), undefined)
  const empty = totals(plan)
  assert.equal(empty[0].byGoal, true)
  assert.equal(empty[0].tasks.length, 0)
  const after = appendTasks(
    plan,
    'en',
    '[x] Call\nConfirm',
    { periodId: plan.periods[0].id, goalId: plan.goals[0].id },
    false,
  ).plan
  const [row] = totals(after)
  assert.equal(row.id, after.goals[0].id)
  assert.deepEqual([row.tasks.length, row.done, row.missing], [2, 1, 2])
  assert.equal(nextActions(after.tasks, indexPlan(after), today, null).title, 'Confirm')
})

test('the next action honors personal assignments and follows blockers outside the period', () => {
  const plan = photoBook()
  const index = indexPlan(plan)
  assert.equal(nextActions(plan.tasks, index, today, 'nam').id, 'giay')
  assert.equal(nextActions(plan.tasks, index, today, 'linh').id, 'xac-nhan')
  const last = plan.tasks.filter((t) => t.periodId === 'p4')
  assert.equal(nextActions(last, index, today, null).id, 'xac-nhan')
  assert.equal(
    nextActions(
      plan.tasks.filter((t) => t.status === 'done'),
      index,
      today,
      null,
    ),
    undefined,
  )
  task(plan, 'xac-nhan').status = 'done'
  assert.equal(nextActions(last, index, today, null).id, 'chot-anh')
})

test('adding a member or milestone while editing a project never mutates the board before saving', () => {
  const plan = photoBook()
  const before = structuredClone(plan)
  const draft = briefForEditing(plan)
  const owner = blankMember(),
    milestone = blankMilestone('p2')
  owner.name = 'Ava'
  owner.role = 'Production'
  milestone.name = 'Review'
  milestone.criteria = 'All pages signed off'
  const after = revisePlan(plan, {
    ...draft,
    people: [...draft.people, owner],
    milestones: [...draft.milestones, milestone],
  })
  assert.ok(parseProjectPlanJson(JSON.stringify(after)).plan)
  assert.equal(after.people.at(-1).id, owner.id)
  assert.equal(after.milestones.at(-1).periodId, 'p2')
  assert.deepEqual(after.tasks, plan.tasks)
  assert.deepEqual(plan, before)
})

test('task history tracks changes to assignments, including handoffs with a status change', () => {
  const before = photoBook()
  const after = photoBook()
  const permission = task(after, 'xac-nhan')
  permission.assigneeIds = ['nam']
  permission.status = 'done'
  const events = recordTasks(before, after, [], 17)
  assert.deepEqual(events, [
    { id: 'xac-nhan', at: 17, kind: 'moved', people: ['nam'], from: ['linh'] },
    { id: 'xac-nhan', at: 17, kind: 'done', people: ['nam'] },
  ])
  assert.deepEqual(recordTasks(after, structuredClone(after), events, 18), events)
  const next = photoBook()
  task(next, 'xac-nhan').assigneeIds = ['nam']
  assert.equal(recordTasks(after, next, events, 19)[0].kind, 'reopened')
  task(next, 'giay').subtasks[0].value += 1
  task(next, 'mau-trang').dueDate = '2027-03-13'
  const changed = recordTasks(before, next, [], 20)
  assert.deepEqual(
    changed.map((e) => e.kind),
    ['moved', 'progress', 'dates'],
  )
  assert.equal(JSON.stringify(events).includes(permission.title), false)
  const pruned = keepHistory(events, {
    ...after,
    people: after.people.filter((p) => p.id !== 'linh'),
  })
  assert.equal(pruned[0].from, undefined)
  assert.deepEqual(affected(events[0]), ['nam', 'linh'])
  assert.deepEqual(affected({ ...events[0], people: ['an', 'nam'], from: ['an', 'linh'] }), [
    'an',
    'nam',
    'linh',
  ])
  assert.deepEqual(affected({ ...events[0], people: [] }), ['', 'linh'])
  assert.deepEqual(affected({ ...events[0], from: [] }), ['nam', ''])
  assert.deepEqual(
    keepHistory(events, { ...after, tasks: after.tasks.filter((t) => t.id !== permission.id) }),
    [],
  )
})

test('local history accepts older boards, ignores invalid events and keeps at most 120 changes', () => {
  const plan = photoBook()
  const valid = { id: 'giay', at: 10, people: ['nam'], kind: 'edited' }
  assert.deepEqual(
    keepHistory(
      [
        null,
        7,
        { ...valid, at: -30 },
        { ...valid, at: 8.64e15 },
        { ...valid, kind: 'refund' },
        { ...valid, id: 'removed' },
        { ...valid, people: ['nam', 'unknown', 'nam'], text: 'private note' },
      ],
      plan,
    ),
    [valid],
  )
  assert.deepEqual(keepHistory(undefined, plan), [])
  const all = Array.from({ length: 150 }, (_, i) => ({ ...valid, at: 150 - i }))
  const latest = keepHistory(all, plan)
  assert.equal(latest.length, 120)
  assert.equal(latest.at(-1).at, 31)
  assert.equal(latest[0].at, 150)
})

function memory() {
  const data = new Map()
  return {
    get length() {
      return data.size
    },
    key: (i) => [...data.keys()][i],
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => data.set(k, v),
  }
}
test('a fresh import never fabricates activity and a saved local change survives reopening outside the JSON', () => {
  const store = memory()
  const plan = photoBook()
  const first = saveEntry(store, { id: 'local', revision: 0, plan, sample: false, updated: 0 })
  assert.deepEqual(first.history, [])
  const after = photoBook()
  task(after, 'xac-nhan').status = 'done'
  const saved = saveEntry(store, { ...first, plan: after })
  const reopened = readLibrary(store).entries[0]
  assert.deepEqual(reopened.history, saved.history)
  assert.deepEqual(
    reopened.history.map((e) => e.kind),
    ['done'],
  )
  assert.equal('history' in reopened.plan, false)
  assert.throws(() => saveEntry(store, { ...first, plan }), /stale/)
  assert.equal(readLibrary(store).entries[0].history.length, 1)
  const next = structuredClone(after)
  next.tasks[0].title = 'Edited'
  const write = store.setItem
  store.setItem = (k, v) => {
    if (JSON.parse(v).history.length) throw new DOMException('Storage full', 'QuotaExceededError')
    write(k, v)
  }
  const kept = saveEntry(store, { ...saved, plan: next })
  assert.deepEqual(kept.history, [])
  assert.equal(readLibrary(store).entries[0].plan.tasks[0].title, 'Edited')
})

test('roadmap copies remain examples when imported, including older practice boards', () => {
  const plan = roadmapPlan('en')
  assert.equal(example(plan), true)
  assert.equal(
    example({ ...plan, tasks: ['replan', 'sources', 'capacity'].map((id) => ({ id })) }),
    true,
  )
  assert.equal(example(quickPlan('en', 'Mine', 'Real task').plan), false)
})

test('a handoff is a single change in both calendars, and a simultaneous completion rejoins after it', () => {
  const before = photoBook()
  const after = structuredClone(before)
  const job = task(after, 'xac-nhan')
  job.assigneeIds = ['nam']
  job.status = 'done'
  const at = Date.parse('2027-03-05T18:55:02Z')
  const actions = recordTasks(before, after, [], at)
  const { rows, changes } = activityData([job], actions, 'Asia/Ho_Chi_Minh')
  assert.deepEqual(
    changes.map((c) => c.kind),
    ['done', 'moved'],
  )
  assert.equal(changes[0].day, '2027-03-06')
  assert.equal(rows.get('nam').get(today).changes.length, 2)
  assert.equal(rows.get('nam').get(today).finished, 1)
  assert.equal(rows.get('linh').get(today).finished, 0)
  assert.equal(rows.get('linh').get(today).changes.length, 1)
  assert.equal(rows.get('nam').get(today).due.length, 0)
  assert.equal(activityData([job], actions, 'America/Los_Angeles').changes[0].day, '2027-03-05')
  assert.equal(activityData([], actions, 'UTC').changes.length, 0)
  const { marks, lines } = historyLayout(changes, ['linh', 'nam'])
  assert.equal(lines.length, 2)
  assert.deepEqual(
    lines.map((l) => l.type),
    ['transfer', 'join'],
  )
  assert.deepEqual(
    lines.map((l) => [l.start.lane, l.end.lane]),
    [
      [1, 2],
      [2, 0],
    ],
  )
  assert.equal(marks.at(-1).kind, 'done')
  assert.equal(marks.at(-1).lane, 0)
  const handoffs = historyLayout(
    changes.filter((item) => item.kind === 'moved'),
    ['linh', 'nam'],
  )
  assert.equal(handoffs.trunk, null)
  assert.equal(handoffs.firstLane, 1)
  assert.equal(handoffs.lines[0].taskId, job.id)
  assert.deepEqual(
    actions.map((c) => c.kind),
    ['moved', 'done'],
  )
})

test('a task graph never connects unrelated tasks by the assignee alone', () => {
  const jobs = photoBook().tasks.slice(0, 3)
  const actions = [
    { id: jobs[0].id, kind: 'done', at: 16, people: ['an'] },
    { id: jobs[2].id, kind: 'logged', at: 15, people: ['linh'] },
    { id: jobs[1].id, kind: 'started', at: 14, people: ['an'] },
    { id: jobs[0].id, kind: 'started', at: 13, people: ['an'] },
    { id: jobs[1].id, kind: 'added', at: 12, people: ['an'] },
    { id: jobs[0].id, kind: 'added', at: 11, people: ['an'] },
  ]
  const { changes } = activityData(jobs, actions, 'UTC')
  const { marks, lines } = historyLayout(changes, ['an', 'linh'])
  assert.deepEqual(
    lines.map((l) => [l.start.row, l.end.row]),
    [
      [5, 3],
      [4, 2],
      [3, 0],
    ],
  )
  assert.notEqual(marks.find((m) => m.row === 2).lane, marks.find((m) => m.row === 3).lane)
  assert.equal(marks.find((m) => m.row === 1).kind, 'logged')
  assert.equal(marks.find((m) => m.row === 1).lane, 0)
  const shortcut = historyLayout(
    changes.filter((c) => c.kind !== 'started'),
    ['an', 'linh'],
  )
  assert.deepEqual(
    shortcut.lines.map((l) => l.taskId),
    [jobs[0].id, jobs[0].id],
  )
  assert.deepEqual(shortcut.trunk, { from: 0, to: 3 })
})

test('calendar includes an upcoming deadline, keeps selected days on resize and skips empty years', () => {
  const job = { ...photoBook().tasks[0], assigneeIds: [], status: 'todo', dueDate: '2027-01-07' }
  const at = Date.parse('2026-12-27T13:00Z')
  const { rows } = activityData([job], [{ id: job.id, kind: 'added', people: [], at }], 'UTC')
  assert.equal(rows.get('').get('2027-01-07').due[0], job)
  const wide = calendarWindow('2026-12-27', 28, undefined, rows)
  assert.ok(wide.first <= '2026-12-27')
  assert.ok(wide.last >= '2027-01-07')
  assert.equal(wide.next, undefined)
  const short = calendarWindow('2026-12-27', 7, undefined, rows, wide.first, '2027-01-07')
  assert.ok(short.first <= '2027-01-07' && short.last >= '2027-01-07')
  assert.ok(short.previous)
  const extreme = activityData(
    [
      { ...job, dueDate: '0001-01-01' },
      { ...job, id: 'other', dueDate: '9999-12-31' },
    ],
    [],
    'UTC',
  ).rows
  const begin = calendarWindow(today, 35, undefined, extreme)
  assert.equal(begin.first, '0001-01-01')
  assert.equal(begin.previous, undefined)
  const end = calendarWindow(today, 35, undefined, extreme, begin.next)
  assert.equal(end.last, '9999-12-31')
  assert.equal(end.next, undefined)
  assert.equal(end.previous, begin.first)
})

test('the window includes all known dates when they fit and respects deliberate paging', () => {
  const project = photoBook()
  const jobs = Array.from({ length: 28 }, (_, i) => ({
    ...project.tasks[0],
    id: 'copy' + i,
    status: 'todo',
    dueDate: '2027-03-' + String(i + 1).padStart(2, '0'),
  }))
  const { rows } = activityData(jobs, [], 'UTC')
  for (const now of [
    '2026-12-27',
    '2027-02-24',
    '2027-03-02',
    '2027-03-18',
    '2027-03-29',
    '2033-05-05',
  ]) {
    for (const size of [28, 35, 56]) {
      const win = calendarWindow(now, size, undefined, rows)
      assert.ok(win.first <= '2027-03-01' && win.last >= '2027-03-28')
      assert.equal(win.previous, undefined)
      assert.equal(win.next, undefined)
    }
  }
  const firstWeek = calendarWindow('2026-12-27', 7, undefined, rows)
  assert.deepEqual(
    [firstWeek.first, firstWeek.last, firstWeek.next],
    ['2027-03-01', '2027-03-07', '2027-03-08'],
  )
  const nextWeek = calendarWindow('2026-12-27', 7, undefined, rows, firstWeek.next)
  assert.deepEqual([nextWeek.first, nextWeek.last], ['2027-03-08', '2027-03-14'])
})

test('calendar honors the chosen period without inventing work on imported projects', () => {
  const plan = photoBook()
  const period = plan.periods[1]
  const jobs = plan.tasks.filter((t) => t.periodId === period.id)
  const { changes, rows } = activityData(jobs, [], plan.project.timeZone)
  assert.equal(changes.length, 0)
  const view = calendarWindow(today, 7, period, rows)
  assert.equal(view.first, period.startDate)
  assert.equal(view.last, period.endDate)
  for (const row of rows.values())
    for (const v of row.values()) {
      assert.equal(v.finished, 0)
      assert.equal(v.changes.length, 0)
      assert.ok(v.due.length > 0)
    }
})


test('the same number of changes maps to the same legend bucket, including a single completion', () => {
  assert.deepEqual(activityLevels, [1, 2, 3])
  assert.deepEqual([0, 1, 2, 3, 4, 200].map(activityLevel), [0, 1, 2, 3, 3, 3])
})

test('report and board share whole weeks and retain enough room for a day', () => {
  let previous = 0
  for (let width = 236; width <= 3600; width += 1) {
    const n = activityColumns(width)
    assert.equal(n % 7, 0)
    assert(n >= previous && n >= 7 && n <= 112, String(width))
    assert.ok((width - Math.min(180, Math.max(76, width * .17))) / n > 22, String(width))
    if (width >= 266) {
      // The report on a 320px phone has 266px left after page and panel insets.
      const names = width <= 500 ? Math.min(120, width * 0.28)
        : width <= 675 ? 104 : Math.min(180, Math.max(115, width * 0.17))
      const step = Math.floor((width - names) / n)
      assert.ok(step - (width <= 500 ? 3 : 4) >= 24, 'day target at ' + width)
    }
    previous = n
  }
})
