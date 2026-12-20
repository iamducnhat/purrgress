// Explicit, opt-in on-device test only. Synthetic inputs. No cloud endpoint,
// no account, no proposal write, and no request to a paid service.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { examplePlan } from '../lib/example-language.ts'
import { LANGUAGES } from '../lib/languages.ts'
import { validateProjectPlan } from '../lib/plan-validation.ts'

const url = 'http://127.0.0.1:4783'
const route = url + '/api/plan'
const status = await (await fetch(route, { redirect: 'error' })).json()
if (!status.languages?.length)
  throw new Error('Local planner not enabled. Start npm run local on a supported Mac.')
const multilingual = process.argv.includes('--languages')
const cases = multilingual ? ['solo', 'studio'] : ['solo', 'photo-book', 'studio']
const supported = LANGUAGES.filter((language) => status.languages.includes(language))
assert(supported.length, 'No supported planning languages on this device')
if (multilingual) console.log('Testing on-device planning in ' + supported.join(', '))

for (const name of cases) {
  const original = JSON.parse(
    readFileSync(new URL('../contracts/examples/' + name + '.json', import.meta.url)),
  )
  for (const language of multilingual ? supported : [original.project.language]) {
    await check(name, structuredClone(examplePlan(original, language)))
  }
}

async function check(name, base) {
  assert(status.languages.includes(base.project.language))
  base.tasks = []
  for (const m of base.milestones) m.taskIds = []
  const constraints =
    name === 'photo-book'
      ? 'Đã có 160 ảnh gốc và danh sách người trong ảnh.\nChỉ dùng ảnh được phép in.'
      : ''
  const start = Date.now()
  const response = await fetch(route, {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(95000),
    headers: { Origin: url, 'Content-Type': 'application/json', 'X-Tracker-Action': 'draft' },
    body: JSON.stringify({ base, constraints, excerpts: '' }),
  })
  const { plan, error, notes, coverage } = await response.json()
  assert(response.ok, name + ' · ' + base.project.language + ' · ' + (error || response.status))
  assert.deepEqual(validateProjectPlan(plan).plan, plan)
  for (const field of ['project', 'people', 'periods', 'goals'])
    assert.deepEqual(plan[field], base[field])
  const byId = new Map(plan.tasks.map((t) => [t.id, t]))
  assert.equal(byId.size, plan.tasks.length)
  assert(plan.tasks.length > 1)
  assert(plan.tasks.every((t) => t.status === 'todo' && t.dependsOn.every((id) => byId.has(id))))
  assert(plan.tasks.some((t) => t.dependsOn.length > 0))
  assert(plan.goals.every((g) => plan.tasks.some((t) => t.goalId === g.id)))
  assert.deepEqual(
    coverage.map((r) => r.criterion),
    base.project.successCriteria,
  )
  for (const row of coverage) assert(row.tasks.every((id) => byId.has(id)))
  if (name === 'photo-book') {
    const proofs = coverage[0].tasks.map((id) => byId.get(id).definitionOfDone).join(' ')
    assert.match(proofs, /24 trang/)
    assert.match(proofs, /50 cuốn/)
  }
  for (const [i, m] of base.milestones.entries()) {
    const { taskIds, ...actual } = plan.milestones[i]
    assert.deepEqual({ ...actual, taskIds: [] }, m)
    const delivery = byId.get(taskIds.at(-1))
    assert.equal(delivery.periodId, m.periodId)
    assert.equal(delivery.definitionOfDone, m.criteria)
    assert.equal(delivery.outputs[0].title, m.name)
    assert.equal(delivery.dueDate, m.dueDate)
  }
  console.log(
    JSON.stringify({
      name,
      language: base.project.language,
      ms: Date.now() - start,
      goals: plan.goals.length,
      checks: notes.length,
      evidence: coverage.map((row) => row.tasks),
      tasks: plan.tasks.map((t) => ({
        title: t.title,
        after: t.dependsOn,
        period: t.periodId,
        people: t.assigneeIds,
      })),
    }),
  )
}
