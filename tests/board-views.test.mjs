import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { monthIndex, calendarPage } from '../lib/month-view.ts'
import { indexPlan } from '../components/board/board-logic.ts'
import {
  byAction,
  filterNames,
  groupSummary,
  initials,
  matches,
  nextTask,
  pct,
  taskState,
  taskText,
  waitingFor,
} from '../components/board/view.ts'
const photo = () =>
  JSON.parse(readFileSync(new URL('../contracts/examples/photo-book.json', import.meta.url), 'utf8'))
const iso = (d) => monthIndex(d)
test('Monday-first calendar handles leap years, century years and boundary years', () => {
  for (const [date, n, offset] of [
    ['2024-02-01', 29, 3],
    ['2000-02-01', 29, 1],
    ['1900-02-01', 28, 3],
    ['0001-01-01', 31, 0],
    ['9999-12-01', 31, 2],
  ]) {
    const view = calendarPage([], iso(date), date, date)
    assert.equal(view.days.length, n)
    assert.equal(view.offset, offset)
    assert.equal(view.days.filter((d) => d.within).length, 1)
    assert.equal(view.days[0].date, date)
  }
})
test('December crosses into January with the same period and custom gaps stay unassigned', () => {
  const periods = [
    { startDate: '2026-12-31', endDate: '2027-01-03' },
    { startDate: '2027-01-05', endDate: '2027-01-06' },
  ]
  const view = (date) => calendarPage(periods, iso(date), '2026-12-30', '2027-01-07')
  assert.equal(view('2025-08').days[30].index, 0)
  assert.equal(view('2026-12').days[29].within, true)
  assert.equal(view('2026-12').days[29].index, -1)
  assert.deepEqual(
    view('2027-01')
      .days.slice(0, 8)
      .map((d) => d.index),
    [0, 0, 0, -1, 1, 1, -1, -1],
  )
  assert.equal(view('2029-01').days[7].within, false)
  assert.equal(view('2027-01').year, 2027)
})
test('shelf, cover and board agree on the action to resume and unblock its hand-off', () => {
  const p = photo(),
    lookup = indexPlan(p),
    prologue = p.tasks.map((t) => t.id)
  const active = nextTask(p, lookup)
  const after = lookup.next.get(active.id)[0]
  assert.equal(active.status, 'in_progress')
  assert.equal(byAction(p.tasks, lookup)[0].id, active.id)
  assert.equal(taskState(after, lookup), 'blocked')
  assert.deepEqual(waitingFor(after, lookup), [active.id])
  assert.ok(matches(after, lookup, 'blocked', '2027-01-01'))
  assert.equal(filterNames[taskState(after, lookup)], 'Đang chờ')
  active.status = 'done'
  assert.ok(matches(after, lookup, 'ready', '2027-01-01'))
  assert.ok(!matches(after, lookup, 'blocked', '2027-01-01'))
  assert.ok(matches(after, lookup, 'late', '2027-03-31'))
  assert.ok(!matches(active, lookup, 'late', '2027-03-31'))
  assert.deepEqual(
    p.tasks.map((t) => t.id),
    prologue,
  )
  for (const task of p.tasks) task.status = 'done'
  assert.equal(nextTask(p, lookup), undefined)
})
test('search is accent insensitive and includes inputs, assignees and dependencies', () => {
  const p = photo(),
    lookup = indexPlan(p)
  const after = lookup.next.get('xac-nhan')[0]
  const text = taskText(after, lookup)
  for (const needle of ['xin phep', 'linh', 'dang cho', 'danh sach anh duoc phep in'])
    assert.ok(text.includes(needle), needle)
  assert.equal(initials('  Nguyễn Đức    Nhật '), 'ĐN')
})
test('multi-owner tasks count once per assignee, unassigned remains a filter', () => {
  const p = photo()
  const tasks = [
    { ...p.tasks[0], assigneeIds: ['an', 'linh'] },
    { ...p.tasks[0], status: 'todo', assigneeIds: [] },
  ]
  const { people, goals } = groupSummary(tasks)
  assert.deepEqual(
    [...people],
    [
      ['an', 1],
      ['linh', 1],
      ['', 1],
    ],
  )
  assert.deepEqual(goals.get(tasks[0].goalId), { total: 2, done: 1 })
  assert.equal(pct(0, 0), 0)
  assert.equal(pct(1, 11), 9)
})
