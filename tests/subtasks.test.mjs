import assert from 'node:assert/strict'
import test from 'node:test'
import v1 from '../contracts/examples/photo-book.json' with { type: 'json' }
import tracked from '../contracts/examples/tracking.json' with { type: 'json' }
import { advance, metrics, replaceTask, rollup, sections } from '../lib/subtasks.ts'
import { parseProjectPlanJson, validateProjectPlan } from '../lib/plan-validation.ts'
import { moveTask, cardAction, indexPlan, taskEditProblem } from '../components/board/board-logic.ts'
import { taskText } from '../components/board/view.ts'
import { saveEntry, readLibrary } from '../lib/library.ts'
import { encodeDraft, restoreDraft } from '../lib/draft.ts'

const paper = tracked.tasks.find((t) => t.id === 'giay')
const [first, second, check, other] = paper.subtasks
const valid = (plan) => validateProjectPlan(plan).plan
test('mix of two scales and two checks covers every state without rounding to a false finish', () => {
  for (let a = 0; a <= 2; a++)
    for (let b = 0; b <= 2; b++)
      for (let c = 0; c <= 1; c++)
        for (let d = 0; d <= 1; d++) {
          const values = [a, b, c, d]
          const active = paper.subtasks.reduce((t, p, i) => advance(t, p.id, values[i]), paper)
          const scores = [a / 2, b / 2, c, d]
          const done = scores.filter((x) => x === 1).length
          const fraction = (a / 2 + b / 2 + c + d) / 4
          const expected = done === 4 ? 'done' : scores.some((x) => x > 0) ? 'in_progress' : 'todo'
          assert.equal(active.status, expected)
          assert.deepEqual(metrics(active.subtasks), {
            done,
            total: 4,
            fraction,
            percent: Math.round(fraction * 100),
          })
          assert.ok(valid(replaceTask(tracked, active)))
        }
  assert.equal(metrics([{ ...first, steps: 10000, value: 9999 }]).percent, 99)
  assert.equal(
    metrics([
      { ...first, steps: 10000, value: 5000 },
      { ...check, value: 1 },
    ]).percent,
    75,
  )
  assert.equal(rollup([]), 'todo')
  assert.equal(rollup(paper.subtasks), 'todo')
  assert.equal(metrics([]).percent, 0)
})
test('edits stay within one child and accept only safe steps', () => {
  for (const value of [-1, 3, 1.5, NaN, Infinity, '1', null, true, {}, undefined])
    assert.throws(() => advance(paper, first.id, value))
  assert.throws(() => advance(paper, check.id, 2))
  assert.throws(() => advance(paper, 'missing', 0))
  assert.throws(() => advance(v1.tasks[0], first.id, 0))
  assert.equal(advance(paper, first.id, 0), paper)
  const next = advance(paper, second.id, 1)
  assert.notEqual(next, paper)
  assert.equal(next.subtasks[0], first)
  assert.equal(next.subtasks[1].value, 1)
  assert.equal(paper.subtasks[1].value, 0)
  assert.equal(next.subtasks[2], check)
})
test('a solo counter, grouped checks and arbitrary mixed work use the same strict wire format', () => {
  const cases = [
    [first],
    [first, second],
    [check, other],
    [check],
    [other, first, check, second],
    Array.from({ length: 100 }, (_, i) => ({ ...check, id: 'c' + i })),
  ]
  for (const subtasks of cases) {
    const next = moveTask(v1, { ...paper, subtasks }, [])
    assert.equal(next.schemaVersion, '1.1')
    assert.ok(valid(next))
    assert.deepEqual(parseProjectPlanJson(JSON.stringify(next)).plan, next)
    assert.equal(next.tasks.length, v1.tasks.length)
  }
  assert.equal(v1.schemaVersion, '1.0')
  assert.equal(moveTask(v1, v1.tasks[0], []).schemaVersion, '1.0')
  const grouped = sections([other, first, check, second])
  assert.deepEqual(
    grouped.map((g) => g.label),
    [check.group, first.group],
  )
  assert.deepEqual(
    grouped.map((g) => g.parts.length),
    [2, 2],
  )
  assert.equal(sections([{ ...first, group: '__proto__' }])[0].parts.length, 1)
  assert.match(taskText(paper, indexPlan(tracked)), /soi vung toi/)
  assert.match(taskText(paper, indexPlan(tracked)), /chot mau/)
})
test('unsupported versions and inconsistent or private fields fail at import', () => {
  assert.equal(valid({ ...tracked, schemaVersion: '1.0' }), null)
  assert.ok(valid({ ...tracked, schemaVersion: '1.2' }))
  assert.ok(valid({ ...tracked, schemaVersion: '1.3' }))
  assert.equal(valid({ ...tracked, schemaVersion: '9.9' }), null)
  for (const subtasks of [
    [],
    [first, first],
    [{ ...first, steps: 1 }],
    [{ ...first, value: 3 }],
    [{ ...first, value: 0.5 }],
    [{ ...first, steps: 10001 }],
    [{ ...check, steps: 2 }],
    [{ ...check, unit: 'chương' }],
    [{ ...first, group: ' ' }],
    [{ ...first, kind: 'percent' }],
    [{ ...first, title: '' }],
    [{ ...first, userId: 'secret' }],
    [{ ...check, assigneeIds: ['nam'] }],
    Array.from({ length: 101 }, (_, i) => ({ ...check, id: 'c' + i })),
  ])
    assert.equal(valid(replaceTask(tracked, { ...paper, subtasks })), null)
  assert.equal(valid(replaceTask(tracked, { ...paper, status: 'done' })), null)
  assert.ok(taskEditProblem(tracked, { ...paper, subtasks: [{ ...first, title: ' ' }] }))
})
test('blocked prerequisites guard individual child changes, and local draft/board saves round trip partial progress', () => {
  const blocked = tracked.tasks.find((x) => x.id === 'chuthich')
  const started = advance(blocked, blocked.subtasks[0].id, 1)
  assert.ok(cardAction(blocked, indexPlan(tracked)))
  assert.ok(taskEditProblem(tracked, started))
  assert.equal(valid(replaceTask(tracked, started)), null)
  const next = replaceTask(tracked, advance(paper, first.id, 1))
  const draft = {
    mode: 'review',
    origin: 'import',
    brief: null,
    step: 0,
    source: '',
    notes: [],
    coverage: [],
    plan: next,
  }
  assert.deepEqual(restoreDraft(encodeDraft(draft)).plan, next)
  const entries = new Map()
  const storage = {
    get length() {
      return entries.size
    },
    key: (i) => [...entries.keys()][i],
    getItem: (k) => entries.get(k) ?? null,
    setItem: (k, v) => entries.set(k, v),
  }
  const entry = saveEntry(storage, { id: 'new-project', revision: 0, sample: false, plan: v1 })
  const saved = saveEntry(storage, { ...entry, plan: next })
  assert.equal(saved.revision, 2)
  assert.deepEqual(readLibrary(storage).entries[0].plan, next)
  assert.throws(() => saveEntry(storage, entry), /stale/)
})
