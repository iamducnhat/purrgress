import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { parseProjectPlanJson, validateProjectPlan } from '../lib/plan-validation.ts'

const studio = JSON.parse(
  readFileSync(new URL('../contracts/examples/studio.json', import.meta.url), 'utf8'),
) as Record<string, unknown>

test('accepts the supplied studio contract', () => {
  const result = validateProjectPlan(studio)
  assert.ok(result.plan)
  assert.equal(result.issues.filter((issue) => issue.severity === 'error').length, 0)
})

test('rejects a missing task reference and a cycle', () => {
  const plan = structuredClone(studio) as { tasks: Array<Record<string, unknown>> }
  plan.tasks[1].dependsOn = ['missing-task']
  plan.tasks[2].dependsOn = ['test-booking']
  plan.tasks[3].dependsOn = ['build-booking']
  const result = validateProjectPlan(plan)
  assert.equal(result.plan, null)
  assert.ok(result.issues.some((issue) => issue.code === 'unknown_task'))
  assert.ok(result.issues.some((issue) => issue.code === 'dependency_cycle'))
})

test('rejects duplicate JSON object keys before preview', () => {
  const result = parseProjectPlanJson('{"schemaVersion":"1.0","schemaVersion":"1.0"}')
  assert.equal(result.plan, null)
  assert.ok(result.issues.some((issue) => issue.code === 'duplicate_key'))
})
