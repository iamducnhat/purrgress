import { test } from 'node:test'
import assert from 'node:assert/strict'
import { indexPlan } from '../components/board/board-logic.ts'
import { nextOrder, orderTasks } from '../components/board/view.ts'
import { quickPlan } from '../lib/quick-plan.ts'
import { LANGUAGES } from '../lib/languages.ts'

const fields = ['title', 'status', 'priority', 'estimate', 'owner', 'due']
function project() {
  const { plan } = quickPlan('vi', 'Bài thuyết trình', 'Ảnh 10\nẢnh 2\nẢnh 7\nẢnh 1')
  plan.people = [
    { id: 'n', name: 'Nam' },
    { id: 'a', name: 'An' },
  ]
  const [a, b, c, d] = plan.tasks
  Object.assign(a, {
    status: 'in_progress',
    assigneeIds: ['n'],
    effortMinutes: 60,
    priority: 'P0',
    dueDate: '2027-01-01',
  })
  Object.assign(b, {
    status: 'todo',
    dependsOn: [a.id],
    assigneeIds: [],
    effortMinutes: null,
    priority: 'P2',
    dueDate: null,
  })
  Object.assign(c, {
    status: 'done',
    assigneeIds: ['a', 'n'],
    effortMinutes: 5,
    priority: 'P1',
    dueDate: '2026-12-31',
  })
  Object.assign(d, {
    status: 'todo',
    assigneeIds: [],
    effortMinutes: 60,
    priority: 'P0',
    dueDate: null,
  })
  return plan
}
test('all columns cycle through forward, reverse and the existing board order', () => {
  for (const field of fields) {
    const a = nextOrder(null, field),
      b = nextOrder(a, field)
    assert.deepEqual(a, { field, descending: false })
    assert.deepEqual(b, { field, descending: true })
    assert.equal(nextOrder(b, field), null)
    const other = field === 'title' ? 'owner' : 'title'
    assert.deepEqual(nextOrder(b, other), { field: other, descending: false })
  }
})
test('board order uses the displayed state, natural numeric names, stable ties and missing values last', () => {
  const plan = project()
  const original = structuredClone(plan)
  const lookup = indexPlan(plan)
  const positions = (field, descending = false) =>
    orderTasks(plan.tasks, lookup, { field, descending }, 'vi').map((t) => plan.tasks.indexOf(t))
  assert.deepEqual(positions('title'), [3, 1, 2, 0])
  assert.deepEqual(positions('title', true), [0, 2, 1, 3])
  assert.deepEqual(positions('status'), [0, 3, 1, 2])
  assert.deepEqual(positions('status', true), [2, 1, 3, 0])
  assert.deepEqual(positions('priority'), [0, 3, 2, 1])
  assert.deepEqual(positions('priority', true), [1, 2, 0, 3])
  assert.deepEqual(positions('estimate'), [2, 0, 3, 1])
  assert.deepEqual(positions('estimate', true), [0, 3, 2, 1])
  assert.deepEqual(positions('owner'), [2, 0, 1, 3])
  assert.deepEqual(positions('owner', true), [0, 2, 1, 3])
  assert.deepEqual(positions('due'), [2, 0, 1, 3])
  assert.deepEqual(positions('due', true), [0, 2, 1, 3])
  assert.equal(orderTasks(plan.tasks, lookup, null, 'vi'), plan.tasks)
  assert.deepEqual(plan, original)
})
test('ordering stays inside the filtered results and includes work past the first page', () => {
  const plan = project()
  const tasks = Array.from({ length: 130 }, (_, i) => ({
    ...plan.tasks[0],
    id: 'id' + i,
    title: 'Item ' + (130 - i),
  }))
  const lookup = indexPlan({ ...plan, tasks })
  const filtered = tasks.filter((t) => t.title !== 'Item 2')
  for (const lang of LANGUAGES) {
    const ordered = orderTasks(filtered, lookup, nextOrder(null, 'title'), lang)
    assert.deepEqual(
      ordered.slice(0, 3).map((t) => t.title),
      ['Item 1', 'Item 3', 'Item 4'],
    )
    assert.equal(ordered.length, 129)
    assert.equal(ordered[59].title, 'Item 61')
    assert.equal(ordered.at(-1).title, 'Item 130')
  }
})
