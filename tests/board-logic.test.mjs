import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  activeDependents,
  blockingTasks,
  taskEditProblem,
  toggleProblem,
} from '../components/board/board-logic.ts'

const plan = () =>
  JSON.parse(readFileSync(new URL('../contracts/examples/studio.json', import.meta.url), 'utf8'))
const task = (p, id) => p.tasks.find((t) => t.id === id)

test('valid original tasks pass local edit checks', () => {
  const p = plan()
  for (const t of p.tasks) assert.equal(taskEditProblem(p, t), null, t.id)
})
test('a blocked task remains readable while completion is blocked', () => {
  const p = plan(),
    t = task(p, 'build-booking')
  assert.equal(blockingTasks(p, t).length, 1)
  assert.match(toggleProblem(p, t), /tiền đề/)
  task(p, 'sketch').status = 'done'
  assert.equal(toggleProblem(p, t), null)
})
test('reopening a prerequisite with active dependents is blocked', () => {
  const p = plan()
  task(p, 'sketch').status = 'in_progress'
  assert.deepEqual(
    activeDependents(p, 'map-flow').map((t) => t.id),
    ['sketch'],
  )
  assert.match(toggleProblem(p, task(p, 'map-flow')), /tiếp theo/)
})
test('reopening finds active descendants through intermediate tasks', () => {
  const p = plan()
  task(p, 'sketch').status = 'done'
  task(p, 'build-booking').status = 'in_progress'
  assert.deepEqual(
    activeDependents(p, 'map-flow').map((t) => t.id),
    ['sketch', 'build-booking'],
  )
})
test('editing rejects a cycle, a missing dependency and a future period', () => {
  const p = plan(),
    first = task(p, 'map-flow')
  assert.match(taskEditProblem(p, { ...first, dependsOn: ['sketch'] }), /chu trình/)
  assert.match(taskEditProblem(p, { ...first, dependsOn: ['missing'] }), /không còn tồn tại/)
  assert.match(taskEditProblem(p, { ...first, dependsOn: ['test-booking'] }), /kỳ sau/)
})
test('moving a prerequisite to a later period cannot invalidate downstream work', () => {
  const p = plan(),
    first = task(p, 'map-flow')
  assert.match(taskEditProblem(p, { ...first, periodId: p.periods[2].id }), /kỳ sau/)
})
test('editing cannot start a blocked task or reopen its active ancestor', () => {
  const p = plan()
  assert.match(taskEditProblem(p, { ...task(p, 'build-booking'), status: 'in_progress' }), /tiền đề/)
  task(p, 'sketch').status = 'in_progress'
  assert.match(taskEditProblem(p, { ...task(p, 'map-flow'), status: 'todo' }), /tiếp theo/)
})
test('invalid or missing references are rejected', () => {
  const p = plan(),
    first = task(p, 'map-flow')
  assert.match(taskEditProblem(p, { ...first, goalId: 'missing' }), /Kỳ hoặc mục tiêu/)
  assert.match(taskEditProblem(p, { ...first, assigneeIds: ['missing'] }), /người phụ trách/)
  assert.match(taskEditProblem(p, { ...first, description: '  ' }), /mô tả/)
})
