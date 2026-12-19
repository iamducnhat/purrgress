import test from 'node:test'
import assert from 'node:assert/strict'
import studio from '../contracts/examples/studio.json' with { type: 'json' }
import solo from '../contracts/examples/solo.json' with { type: 'json' }
import { assessWorkload } from '../lib/workload.ts'

test('shared effort is split once and unknown minutes stay distinct', () => {
  const a = assessWorkload(studio)
  assert.equal(a.rows[0].assignments[0].minutes, 600)
  assert.equal(a.rows[0].assignments[0].available, 1800)
  assert.equal(a.rows[0].assignments[1].minutes, 450)
  assert.equal(a.rows[1].assignments[0].minutes, 450)
  assert.equal(a.rows[1].assignments[1].missing, 1)
  assert.equal(a.overloads.length, 0)
  assert.equal(assessWorkload(solo).unassigned, 2)
})
test('period length, zero capacity and people without known budgets', () => {
  const plan = structuredClone(studio)
  plan.periods[0].endDate = plan.periods[0].startDate
  plan.people[0].capacityMinutesPerWeek = 420
  plan.people[1].capacityMinutesPerWeek = null
  const a = assessWorkload(plan)
  assert.equal(a.rows[0].assignments[0].available, 60)
  assert.equal(a.rows[1].assignments[0].available, null)
  assert.deepEqual(
    a.overloads.map((a) => a.excess),
    [540],
  )
  plan.people[1].capacityMinutesPerWeek = 0
  const b = assessWorkload(plan)
  assert.deepEqual(
    b.overloads.map((a) => a.excess),
    [540, 450],
  )
})
