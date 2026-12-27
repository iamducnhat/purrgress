import test from 'node:test'
import assert from 'node:assert/strict'
import {
  arrange,
  important,
  placeIn,
  quadrant,
  quadrants,
  score,
  setUrgency,
  urgent,
  retarget,
} from '../lib/priority.ts'
import { matrixExample, SAMPLE_PLAN } from '../lib/sample-plan.ts'
import { quickPlan, appendTasks } from '../lib/quick-plan.ts'
import { parseProjectPlanJson, validateProjectPlan } from '../lib/plan-validation.ts'
import { replaceTask } from '../lib/subtasks.ts'
import { projectTemplate, instantiate, readTemplate } from '../lib/templates.ts'
import { fingerprint, reviewChanges } from '../lib/changes.ts'
import { indexPlan } from '../components/board/board-logic.ts'
import { orderTasks } from '../components/board/view.ts'

const today = '2027-03-04'
const school = () =>
  quickPlan(
    'vi',
    'Báo tường lớp 8',
    'Nộp bài cho cô\nSoạn lời mở đầu\nMượn kéo của bạn\nThử các màu nền',
  ).plan
const withPoint = (plan, priority, urgency) =>
  replaceTask(plan, { ...plan.tasks[0], priority, ...(urgency ? { urgency } : {}) })

test('numeric priority has 101 real positions and does not rewrite old projects', () => {
  const plan = school()
  const before = structuredClone(plan)
  assert.deepEqual(['P0', 'P1', 'P2'].map(score), [85, 50, 15])
  for (let n = 0; n <= 100; n++) {
    const after = withPoint(plan, n)
    assert.equal(after.schemaVersion, '1.3')
    assert.equal(score(after.tasks[0].priority), n)
    assert.equal(important(after.tasks[0]), n >= 50)
    assert.deepEqual(parseProjectPlanJson(JSON.stringify(after)).plan, after)
  }
  assert.deepEqual(plan, before)
  assert.equal(withPoint(plan, 'P1').schemaVersion, plan.schemaVersion)
  assert.equal(withPoint(plan, 'P1', 'urgent').schemaVersion, '1.3')
})

test('invalid ranks, urgency flags and old-version fields fail closed', () => {
  const plan = school()
  const valid = withPoint(plan, 0, 'later')
  for (const p of [-1, 101, 0.5, Infinity, null, '100', 'P3', true]) {
    assert.equal(!!validateProjectPlan(withPoint(valid, p)).plan, false, String(p))
  }
  for (const u of ['false', 'auto', 'yes', {}, 'Soon']) {
    assert.equal(!!validateProjectPlan(withPoint(plan, 50, u)).plan, false)
  }
  for (const schemaVersion of ['1.0', '1.1', '1.2']) {
    assert.equal(!!validateProjectPlan({ ...valid, schemaVersion }).plan, false)
  }
})

test('tomorrow means the next calendar date even across month, year and DST boundaries', () => {
  for (const [date, tomorrow, after] of [
    ['2028-02-28', '2028-02-29', '2028-03-01'],
    ['2026-12-31', '2027-01-01', '2027-01-02'],
    ['2027-03-13', '2027-03-14', '2027-03-15'],
    ['2027-11-06', '2027-11-07', '2027-11-08'],
  ]) {
    for (const dueDate of ['2025-01-01', date, tomorrow])
      assert.equal(urgent({ dueDate }, date), true)
    for (const dueDate of [after, null, undefined]) assert.equal(urgent({ dueDate }, date), false)
    const delayed = setUrgency({ dueDate: date }, 'later')
    assert.equal(urgent(delayed, date), false)
    const automatic = setUrgency(delayed, 'auto')
    assert.equal('urgency' in automatic, false)
    assert.equal(urgent(automatic, date), true)
    assert.equal(urgent(setUrgency({ dueDate: null }, 'urgent'), date), true)
  }
})

test('all sixteen quadrant transitions preserve precise scores within a half and never assign, reschedule or complete work', () => {
  const task = matrixExample().tasks.find((t) => t.subtasks)
  assert.ok(task)
  for (const priority of [0, 1, 40, 49, 50, 77, 99, 100, 'P0', 'P1', 'P2']) {
    for (const dueDate of [null, today, '2027-03-18']) {
      for (const urgency of ['urgent', 'later', 'auto']) {
        const source = setUrgency({ ...task, priority, dueDate }, urgency)
        for (const target of quadrants) {
          const next = placeIn(source, target, today)
          assert.equal(quadrant(next, today), target)
          if (quadrant(source, today) === target) assert.strictEqual(next, source)
          if (important(next) === important(source)) assert.equal(next.priority, priority)
          if (urgent(next, today) === urgent(source, today))
            assert.equal(next.urgency, source.urgency)
          assert.deepEqual(
            { ...next, priority: source.priority, urgency: source.urgency },
            { ...source, urgency: source.urgency },
          )
        }
      }
    }
  }
})

test('changing a quadrant in preview preserves a typed score and restores automatic urgency', () => {
  const item = { ...school().tasks[0], priority: 88, dueDate: today }
  const edited = { ...item, priority: 99 }
  const next = retarget(item, edited, 'plan', today)
  assert.equal(next.priority, 99)
  assert.equal(next.urgency, 'later')
  assert.deepEqual(retarget(item, next, 'now', today), edited)
  assert.deepEqual(retarget(item, placeIn(item, 'later', today), 'now', today), item)
})

test('the example covers all quadrants, separates finished tasks and keeps optional manual sort order', () => {
  const snapshot = structuredClone(SAMPLE_PLAN)
  const demo = matrixExample()
  assert.ok(validateProjectPlan(demo).plan)
  const { groups, finished } = arrange(demo.tasks, today)
  assert.ok(quadrants.every((k) => groups[k].length > 0))
  assert.equal(finished.length, 1)
  assert.deepEqual(
    [...Object.values(groups).flat(), ...finished].map((t) => t.id).sort(),
    demo.tasks.map((t) => t.id).sort(),
  )
  assert.ok(
    Object.values(groups).every((row) =>
      row.every((t, i) => !i || score(row[i - 1].priority) >= score(t.priority)),
    ),
  )
  const reverse = [...demo.tasks].reverse()
  const custom = arrange(reverse, today, true)
  for (const k of quadrants)
    assert.deepEqual(
      custom.groups[k],
      reverse.filter((t) => t.status !== 'done' && quadrant(t, today) === k),
    )
  assert.deepEqual(SAMPLE_PLAN, snapshot)
  assert.deepEqual(arrange([], today), {
    groups: { now: [], plan: [], help: [], later: [] },
    finished: [],
  })
})

test('priority sorting uses numbers for legacy tasks too, including zero', () => {
  const plan = school()
  const mixed = plan.tasks.map((t, i) => ({ ...t, priority: [9, 100, 'P1', 0][i] }))
  const lookup = indexPlan(plan)
  for (const descending of [true, false]) {
    const sorted = orderTasks(mixed, lookup, { field: 'priority', descending }, 'vi')
    const high = [100, 'P1', 9, 0]
    assert.deepEqual(
      sorted.map((t) => t.priority),
      descending ? high.reverse() : high,
    )
  }
})

test('priority survives templates, a new date range, quick entry and a reset to due-date urgency', () => {
  const plan = withPoint(school(), 73, 'later')
  const template = readTemplate(projectTemplate(plan, 'Class work'))
  const copy = instantiate(template, { start: '2027-08-15', today: '2027-08-01' })
  assert.equal(copy.tasks[0].priority, 73)
  assert.equal(copy.tasks[0].urgency, 'later')
  assert.equal(copy.schemaVersion, '1.3')
  assert.ok(validateProjectPlan(copy).plan)
  const after = replaceTask(copy, setUrgency(copy.tasks[0], 'auto'))
  const added = appendTasks(after, 'vi', 'Tìm giấy màu', copy.tasks[0], false)
  assert.equal(added.plan.schemaVersion, '1.3')
  assert.equal(added.plan.tasks[0].priority, 73)
  assert.equal(Object.hasOwn(added.plan.tasks[0], 'urgency'), false)
  assert.ok(validateProjectPlan(added.plan).plan)
})

test('MCP priority patches are scoped, visible in review, reversible, and upgrade on write', async () => {
  const plan = school()
  const taskId = plan.tasks[0].id
  const scope = [taskId]
  async function review(p, set, allowed = scope) {
    const base = await fingerprint(p)
    const proposal = {
      format: 'purrgress.changes/1',
      base,
      scope,
      reason: 'Plan for class',
      edits: [{ taskId, set }],
    }
    return reviewChanges(p, proposal, base, allowed)
  }
  const next = await review(plan, { priority: 97, urgency: 'urgent' })
  assert.equal(next.plan.schemaVersion, '1.3')
  assert.deepEqual(next.changes[0].keys.sort(), ['priority', 'urgency'])
  const reset = await review(next.plan, { urgency: null })
  assert.deepEqual(reset.changes[0].keys, ['urgency'])
  assert.equal(Object.hasOwn(reset.plan.tasks[0], 'urgency'), false)
  assert.equal(reset.plan.tasks[0].priority, 97)
  assert.equal(plan.tasks[0].priority, 'P1')
  await assert.rejects(review(plan, { priority: -1 }), /invalid_patch/)
  await assert.rejects(review(plan, { urgency: 'asap' }), /invalid_patch/)
  await assert.rejects(review(plan, { priority: 88 }, []), /outside_scope/)
})
