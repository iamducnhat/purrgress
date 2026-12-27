import { test } from 'node:test'
import assert from 'node:assert/strict'
import { LANGUAGES } from '../lib/languages.ts'
import { validateProjectPlan, parseProjectPlanJson } from '../lib/plan-validation.ts'
import { quickPlan, taskDefaults } from '../lib/quick-plan.ts'
import { permissionExample, progressExample, SAMPLE_PLAN } from '../lib/sample-plan.ts'
import { saveEntry, readLibrary } from '../lib/library.ts'
import { indexPlan } from '../components/board/board-logic.ts'
import { taskState } from '../components/board/view.ts'

test('a pasted list becomes a real board that can be reopened and exported in every language', () => {
  for (const lang of LANGUAGES) {
    const { plan } = quickPlan(
      lang,
      '  Birthday picnic ',
      '- Pick a date\r\n\r\n• Invite friends\n3. Buy juice',
    )
    assert.equal(plan.project.language, lang)
    assert.equal(plan.project.name, 'Birthday picnic')
    assert.equal(plan.periods.length, 1)
    assert.equal(
      Date.parse(plan.project.endDate) - Date.parse(plan.project.startDate),
      27 * 86400_000,
    )
    assert.deepEqual(
      plan.tasks.map((t) => t.title),
      ['Pick a date', 'Invite friends', 'Buy juice'],
    )
    assert.ok(plan.tasks.every((t) => t.status === 'todo' && !t.dueDate && !t.assigneeIds.length))
    plan.tasks[1].status = 'done'
    const disk = new Map()
    const storage = {
      getItem: (key) => disk.get(key) ?? null,
      setItem: (key, v) => disk.set(key, v),
      removeItem: (key) => disk.delete(key),
      get length() {
        return disk.size
      },
      key: (i) => [...disk.keys()][i] ?? null,
    }
    saveEntry(storage, { id: crypto.randomUUID(), plan, updated: 0, revision: 0, sample: false })
    const saved = readLibrary(storage).entries[0]
    assert.deepEqual(parseProjectPlanJson(JSON.stringify(saved.plan)).plan, plan)
  }
})

test('incomplete or overlong lists are rejected without silently truncating the user’s work', () => {
  assert.equal(quickPlan('vi', ' ', 'X').field, 'name')
  assert.equal(quickPlan('en', 'Board', '\n ').field, 'tasks')
  assert.match(quickPlan('en', 'Board', 'ok\n' + 'a'.repeat(201)).message, /Task 2/)
  assert.equal(quickPlan('en', 'Board', 'abc\n'.repeat(2001)).field, 'tasks')
  const { plan } = quickPlan('en', 'Board', '-3°C\n1.5 cups\nGo\nGo')
  assert.deepEqual(
    plan.tasks.map((t) => t.title),
    ['-3°C', '1.5 cups', 'Go', 'Go'],
  )
  assert.equal(new Set(plan.tasks.map((t) => t.id)).size, 4)
  const t = taskDefaults({
    ...plan.tasks[0],
    description: '',
    definitionOfDone: '',
    title: 'New task',
  })
  assert.equal(t.description, 'New task')
  assert.equal(t.definitionOfDone, 'New task')
  assert.equal(taskDefaults({ ...t, description: 'Custom' }).description, 'Custom')
})

test('checking permission unlocks the next task and preserves paper progress without modifying the sample', () => {
  const original = structuredClone(SAMPLE_PLAN)
  const { plan, taskId } = progressExample('2,1,0,1')
  const selection = (board) =>
    taskState(
      board.tasks.find((t) => t.id === 'chot-anh'),
      indexPlan(board),
    )
  assert.equal(selection(plan), 'blocked')
  const approved = permissionExample(plan, true)
  assert.equal(selection(approved), 'ready')
  assert.ok(validateProjectPlan(approved).plan)
  assert.deepEqual(
    approved.tasks.find((t) => t.id === taskId),
    plan.tasks.find((t) => t.id === taskId),
  )
  assert.equal(selection(permissionExample(plan, false)), 'blocked')
  assert.deepEqual(SAMPLE_PLAN, original)
})
