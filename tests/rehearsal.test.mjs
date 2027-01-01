import { test } from 'node:test'
import assert from 'node:assert/strict'
import { trialBoard, trialFrame, screening, deposits, printRun, runTime } from '../lib/rehearsal.ts'
import { sampleDays, scheduleTrial } from '../lib/practice.ts'
import { copyTitle, localCopy } from '../lib/templates.ts'
import { translator } from '../lib/i18n.ts'
import { validateProjectPlan } from '../lib/plan-validation.ts'
const languages = ['vi', 'en', 'ja', 'ko', 'fr', 'es', 'pt', 'zh-Hans']

test('the film is exactly 24s and scrubbing never accumulates edits', () => {
  assert.equal(screening.length * runTime, 24)
  for (const scene of [...screening, 'read']) {
    const a = trialFrame(scene, 1.25)
    const b = trialFrame(scene, 6.875)
    assert.notDeepEqual(a, b)
    assert.deepEqual(a, trialFrame(scene, 1.25))
    assert.deepEqual(trialFrame(scene, -1), trialFrame(scene, 0))
    assert.deepEqual(trialFrame(scene, 15), trialFrame(scene, runTime))
  }
  assert.deepEqual(trialFrame('write', 6), { scene: 'write', count: 7, review: true })
  assert.deepEqual(trialFrame('move', 4.3), { scene: 'move', day: '08' })
  assert.deepEqual(trialFrame('move', 7), { scene: 'move', day: '09' })
  assert.deepEqual(trialFrame('print', 7), { scene: 'print', paid: 24 })
})

for (const lang of languages) {
  const tr = translator(lang)
  const open = (frame) => {
    const snapshot = structuredClone(frame)
    const board = trialBoard(tr, frame)
    assert.deepEqual(frame, snapshot)
    assert.ok(validateProjectPlan(board.plan).plan)
    return board
  }
  test(lang + ' · the suggested copy title and the saved title use the same neutral names', () => {
    const { plan } = open({ scene: 'read', count: 16 })
    const member = (i) => 'Member ' + i
    const name = 'Analysis · An'
    plan.project.name = name
    const clone = (title, keep = false) =>
      localCopy(plan, title, plan.project.startDate, member, keep)
    assert.equal(copyTitle(plan, member), 'Analysis · Member 2')
    assert.equal(copyTitle(plan, member, true), name)
    assert.equal(clone(name).project.name, 'Analysis · Member 2')
    assert.equal(clone(name, true).project.name, name)
    assert.equal(clone('My report').project.name, 'My report')
    assert.equal(plan.project.name, name)
  })
  test(lang + ' · every caption count and review choice opens at the selected point', () => {
    for (let count = 0; count <= 12; count++)
      for (const review of [true, false]) {
        const board = open({ scene: 'write', review, count })
        const task = board.plan.tasks.find((t) => t.id === board.task)
        assert.equal(task.subtasks[0].value, count)
        assert.equal(!!task.workflow, review)
        assert.equal(task.status === 'done', count === 12 && !review)
      }
  })
  test(lang + ' · page 20 hands the slides to An, page 19 still belongs to the reader', () => {
    for (let count = 0; count <= 20; count++) {
      const { plan, task } = open({ scene: 'read', count })
      const [choose, read, slides] = plan.tasks
      assert.deepEqual(read.dependsOn, [choose.id])
      assert.deepEqual(slides.dependsOn, [read.id])
      assert.equal(read.subtasks[0].value, count)
      assert.equal(read.status === 'done', count === 20)
      assert.equal(task, count === 20 ? slides.id : read.id)
      assert.deepEqual(slides.assigneeIds, ['an'])
      assert.equal(slides.status === 'done', false)
    }
  })
  test(
    lang + ' · each date opens a Gantt preview with dependencies on, no dates pre-applied',
    () => {
      const counts = []
      for (const day of sampleDays) {
        const { plan, shift, view } = open({ scene: 'move', day })
        assert.equal(view, 'gantt')
        assert.equal(shift, day)
        const { initial, total } = scheduleTrial(plan, shift)
        assert.equal(initial.moveDependents, true)
        assert.equal(initial.task.dueDate, '2027-03-05')
        counts.push(total)
      }
      assert.equal(counts[sampleDays.indexOf('08')], 4)
      assert.equal(counts[sampleDays.indexOf('09')], 5)
    },
  )
  test(lang + ' · a quote needs to come in before picking a print run', () => {
    for (const paid of deposits) {
      const { plan, task } = open({ scene: 'print', paid })
      const [quote, order] = plan.tasks
      const qty = paid === 24 ? 25 : 10
      assert.equal(plan.project.name, tr('{0} người đã đặt cọc', paid))
      assert.equal(quote.title, tr('Hỏi giá in {0} cuốn và {1} cuốn', qty, printRun))
      assert.equal(order.title, tr('In {0} hay {1} cuốn?', qty, printRun))
      assert.equal(task, quote.id)
      assert.equal(order.status, 'todo')
      assert.deepEqual(order.dependsOn, [task])
    }
  })
  test(lang + ' · copying the class project clears progress and makes names optional', () => {
    const { plan } = open({ scene: 'read', count: 16 })
    const before = structuredClone(plan)
    for (const keep of [false, true]) {
      const copy = localCopy(
        plan,
        plan.project.name,
        plan.project.startDate,
        (i) => 'Member ' + i,
        keep,
      )
      assert.equal(copy.tasks[1].subtasks[0].value, 0)
      assert.equal(copy.tasks[0].status, 'todo')
      assert.equal(copy.people[1].name, keep ? 'An' : 'Member 2')
      assert.deepEqual(copy.tasks[2].assigneeIds, [copy.people[1].id])
      assert.deepEqual(copy.tasks[2].dependsOn, [copy.tasks[1].id])
      assert.deepEqual(plan, before)
    }
  })
}
