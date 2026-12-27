import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  fromTemplate,
  calendarFile,
  offsetDate,
  restoreDeleted,
  withNextOccurrence,
  dueWork,
} from '../lib/planner-tools.ts'
import { validateProjectPlan } from '../lib/plan-validation.ts'
import { advance, replaceTask } from '../lib/subtasks.ts'

const board = () =>
  JSON.parse(readFileSync(new URL('../contracts/examples/studio.json', import.meta.url), 'utf8'))
const valid = (p) => assert.deepEqual(validateProjectPlan(p).issues, [])
function tracked() {
  const p = board()
  const task = {
    ...p.tasks[1],
    repeat: 'weekly',
    subtasks: [
      { id: 'steps', title: 'Draw', kind: 'slider', value: 0, steps: 3 },
      { id: 'final', title: 'Proof', kind: 'check', value: 0, steps: 1 },
    ],
  }
  return replaceTask(p, task)
}

test('a project template shifts dates across a leap day and resets every form of progress', () => {
  const p = tracked()
  const part = advance(p.tasks[1], 'steps', 2)
  p.tasks[1] = part
  valid(p)
  const old = structuredClone(p)
  const copy = fromTemplate(p, '  New project  ', '2028-02-16')
  valid(copy)
  assert.equal(copy.project.name, 'New project')
  assert.equal(copy.tasks[1].dueDate, '2028-02-29')
  assert.equal(copy.project.endDate, '2028-03-28')
  assert.ok(copy.tasks.every((t) => t.status === 'todo'))
  assert.ok(copy.tasks[1].subtasks.every((s) => s.value === 0))
  assert.deepEqual(copy.tasks[1].dependsOn, p.tasks[1].dependsOn)
  assert.deepEqual(copy.people, p.people)
  assert.equal(copy.tasks[1].repeat, 'weekly')
  assert.deepEqual(
    copy.milestones.map((m) => m.taskIds),
    p.milestones.map((m) => m.taskIds),
  )
  copy.tasks[1].assigneeIds.push('only-here')
  assert.deepEqual(p, old)
  for (const d of ['2027-02-29', '0000-01-01', '9999-12-31', 'oops'])
    assert.throws(() => fromTemplate(p, 'Bad date', d))
  assert.throws(() => fromTemplate(p, '   ', '2026-05-01'))
  assert.throws(() => offsetDate('0001-01-01', -1))
})

test('weekly recurrence resets mixed tracking exactly once, advances period and leaves history', () => {
  const p = tracked()
  valid(p)
  const done = advance(advance(p.tasks[1], 'steps', 3), 'final', 1)
  const result = withNextOccurrence(p, replaceTask(p, done), () => 'next')
  valid(result)
  assert.equal(result.tasks.length, 5)
  assert.equal(result.tasks[1].repeat, undefined)
  assert.equal(result.tasks[1].status, 'done')
  const next = result.tasks.at(-1)
  assert.equal(next.status, 'todo')
  assert.equal(next.id, 'next')
  assert.equal(next.dueDate, '2027-01-24')
  assert.equal(next.periodId, result.periods[1].id)
  assert.deepEqual(
    next.subtasks.map((s) => s.value),
    [0, 0],
  )
  assert.deepEqual(next.dependsOn, done.dependsOn)
  const reopened = replaceTask(result, advance(result.tasks[1], 'steps', 0))
  const twice = withNextOccurrence(reopened, replaceTask(reopened, result.tasks[1]))
  assert.deepEqual(twice, result)
  assert.deepEqual(withNextOccurrence(result, result), result)
  const end = replaceTask(p, { ...p.tasks[1], repeat: 'daily', dueDate: p.project.endDate })
  const atEnd = withNextOccurrence(
    end,
    replaceTask(end, { ...done, repeat: 'daily', dueDate: p.project.endDate }),
  )
  assert.equal(atEnd.tasks.length, 4)
  assert.equal(atEnd.tasks[1].repeat, undefined)
  const bad = replaceTask(p, { ...p.tasks[1], dueDate: null })
  assert.ok(validateProjectPlan(bad).issues.length)
})

test('a weekly task in the unallocated tail keeps its date in the final period', () => {
  const source = tracked()
  source.project.endDate = '2027-02-24'
  source.tasks[1].dueDate = '2027-02-13'
  valid(source)
  const done = advance(advance(source.tasks[1], 'steps', 3), 'final', 1)
  const result = withNextOccurrence(source, replaceTask(source, done), () => 'tail')
  valid(result)
  assert.equal(result.tasks.at(-1).id, 'tail')
  assert.equal(result.tasks.at(-1).periodId, source.periods.at(-1).id)
  assert.equal(result.tasks.at(-1).dueDate, '2027-02-20')
})

test('Today respects the project timezone, excludes finished and undated tasks and marks blockers', () => {
  const p = board()
  const moment = new Date('2027-01-16T18:00:00Z')
  p.project.timeZone = 'Asia/Ho_Chi_Minh'
  assert.deepEqual(
    dueWork(p, moment).map((x) => [x.task.id, x.late, x.blocked]),
    [['sketch', false, false]],
  )
  p.project.timeZone = 'America/Los_Angeles'
  assert.deepEqual(dueWork(p, moment), [])
  p.tasks.at(-1).dueDate = null
  assert.deepEqual(
    dueWork(p, new Date('2027-02-04T12:00:00Z')).map((x) => [x.task.id, x.late, x.blocked]),
    [
      ['sketch', true, false],
      ['build-booking', true, true],
    ],
  )
})

test('undo restores an independent task in order and refuses to overwrite changes', () => {
  const p = board()
  p.milestones = []
  const item = p.tasks.splice(3, 1)[0]
  const restored = restoreDeleted(p, item, 3)
  valid(restored)
  assert.deepEqual(restored.tasks.at(-1), item)
  assert.equal(restoreDeleted(restored, item, 3), null)
  assert.equal(restoreDeleted(p, { ...item, goalId: 'missing' }, 3), null)
})

test('calendar has stable per-board UIDs, UTF-8 folds and no injected event or floating timezone', () => {
  const p = board()
  p.tasks[2].dueDate = null
  p.tasks[1].title = 'Ảnh; vui, cùng mèo 🐈 '.repeat(8) + '\r\nEND:VEVENT\nBEGIN:VEVENT\\'
  const file = calendarFile(p, 'id with spaces', new Date('2028-02-28T20:05:00Z'))
  assert.ok(file.endsWith('END:VCALENDAR\r\n'))
  assert.ok(file.split('\r\n').every((line) => Buffer.byteLength(line, 'utf8') <= 75))
  assert.doesNotMatch(file.replaceAll('\r\n', ''), /[\r\n]/)
  const lines = file.replaceAll('\r\n ', '').split('\r\n')
  const count = 3 + p.milestones.filter((m) => m.dueDate).length
  assert.equal(lines.filter((x) => x === 'BEGIN:VEVENT').length, count)
  assert.equal(lines.filter((x) => x === 'END:VEVENT').length, count)
  assert.equal(new Set(lines.filter((x) => x.startsWith('UID:'))).size, count)
  assert.ok(lines.includes('DTSTAMP:20280228T200500Z'))
  assert.ok(lines.includes('DTSTART;VALUE=DATE:20270117'))
  assert.ok(lines.includes('UID:id%20with%20spaces.task.sketch@purrgress.app'))
  assert.ok(lines.some((x) => x.includes('Ảnh\\; vui\\, cùng mèo')))
  assert.ok(lines.some((x) => x.endsWith('\\nEND:VEVENT\\nBEGIN:VEVENT\\\\')))
})
