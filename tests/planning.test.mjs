import assert from 'node:assert/strict'
import test from 'node:test'
import studio from '../contracts/examples/studio.json' with { type: 'json' }
import photo from '../contracts/examples/photo-book.json' with { type: 'json' }
import solo from '../contracts/examples/solo.json' with { type: 'json' }
import { requestBody, plannerInput, proposedPlan, guardLocalFacts } from '../lib/planning/proposal.ts'
import { plannerLimits } from '../lib/planning/limits.ts'
import { isLocalRequest, boundedJson } from '../lib/planning/local-origin.ts'
import { briefForEditing, revisePlan, basicPlan, newBrief, promptForPlan } from '../lib/intake.ts'
import { extendCalendar } from '../lib/schedule.ts'
import { readLibrary, saveEntry, removeEntry } from '../lib/library.ts'
import { validateProjectPlan } from '../lib/plan-validation.ts'

const blank = (source = studio) => ({
  ...structuredClone(source),
  milestones: source.milestones.map((m) => ({ ...m, taskIds: [] })),
  tasks: [],
})
const sample = blank()
const request = (base = sample) => ({
  base,
  constraints: 'Đã có phác thảo.\nKhông dùng dữ liệu thật.',
  excerpts: '',
})
const idea = (title, period = 1, needs = [], more = {}) => ({
  title,
  output: 'Artifact ' + title,
  check: 'Proof ' + title,
  goal: 1,
  needs,
  period,
  person: 0,
  ...more,
})

test('planner input excludes member names, application IDs and private document text by default', () => {
  const body = request(blank())
  body.base.people[0].name = 'PRIVATE-NAME'
  body.base.people[1].id = 'test-id-123'
  const prompt = plannerInput(requestBody(body))
  assert.doesNotMatch(JSON.stringify(prompt), /PRIVATE-NAME|test-id-123/)
  assert.match(prompt.context, /Thiết kế trải nghiệm/)
  assert.match(prompt.prompt, /Đã có phác thảo/)
  const brief = {
    ...newBrief(),
    name: 'Phòng đọc',
    criteria: 'Có báo cáo',
    objective: 'Chốt lịch',
    documents: 'PRIVATE-DOC',
  }
  const plan = basicPlan(brief)
  assert.doesNotMatch(promptForPlan('guide', plan, brief, false), /PRIVATE-DOC/)
  assert.match(promptForPlan('guide', plan, brief, true), /PRIVATE-DOC/)
})

test('planner accepts only validated blank projects and explicit fields', () => {
  assert.throws(() => requestBody({ ...request(), grant: 'owner' }), /invalid/)
  assert.throws(() => requestBody({ ...request(), base: studio }), /invalid/)
  assert.throws(() => requestBody({ ...request(), excerpts: 'm'.repeat(5001) }), /too_long/)
  assert.throws(() => requestBody({ ...request(), excerpts: '-----BEGIN PRIVATE KEY-----' }), /private/)
  assert.throws(() => requestBody({ ...request(), excerpts: null }), /invalid/)
  const budget = { ...request(), constraints: 'a'.repeat(4999), excerpts: 'á' }
  assert.equal(requestBody(budget).excerpts, 'á')
  assert.equal(plannerLimits(null, budget.constraints, 'áá').textExcess, 1)
  assert.throws(() => requestBody({ ...budget, excerpts: 'áá' }), /too_long/)
  const many = blank()
  many.people = Array.from({ length: 13 }, (_, i) => ({
    ...many.people[0],
    id: 'person-' + i,
    name: 'Người ' + i,
  }))
  assert.deepEqual(plannerLimits(many, '', '').groups, [{ key: 'people', max: 12 }])
  assert.throws(() => requestBody(request(many)), /too_long/)
  const brief = plannerInput(requestBody(request(blank(solo))))
  assert.equal(brief.language, 'en')
  assert.match(brief.instructions, /natural English/)
  assert.equal(brief.people, 0)
})

test('fixed handoffs keep their IDs and dates even when entered out of order', () => {
  const data = blank()
  data.milestones.reverse()
  const requestData = plannerInput(requestBody(request(data)))
  assert.deepEqual(
    requestData.stages.map((m) => m.position),
    [3, 2, 1],
  )
  const output = proposedPlan(data, {
    tasks: [
      idea('Design', 1, [], { milestone: 3, person: 1 }),
      idea('Build', 2, [1], { milestone: 2, goal: 2, person: 2 }),
      idea('Verify', 3, [2], { milestone: 1, goal: 2, person: 2 }),
    ],
  })
  assert.equal(output.notes.length, 0)
  assert.deepEqual(output.plan.milestones[0], { ...data.milestones[0], taskIds: ['work-3'] })
  assert.equal(output.plan.tasks[2].priority, 'P0')
  assert.deepEqual(data.tasks, [])
  assert.deepEqual(data.milestones[0].taskIds, [])
  assert.throws(
    () => proposedPlan(data, { tasks: [idea('Missing', 1, [], { milestone: 1 })] }),
    /invalid_output/,
  )
})

test('parallel branches keep distinct direct inputs, stale ancestors are redundant', () => {
  const data = { ...blank(), milestones: [] }
  const result = proposedPlan(data, {
    tasks: [idea('Interview', 1), idea('Cover', 1), idea('Cut', 2, [1]), idea('Release', 1, [1, 2, 3])],
  })
  const tasks = result.plan.tasks
  assert.deepEqual(tasks[3].dependsOn, ['work-2', 'work-3'])
  assert.deepEqual(
    tasks[3].inputs.map((v) => v.title),
    ['Artifact Cover', 'Artifact Cut'],
  )
  assert.equal(tasks[3].periodId, 'p2')
  assert(result.notes.some((s) => s.includes('Release')))
  assert.deepEqual(result.plan.milestones[0].taskIds, ['work-4'])
  assert(!tasks.some((t) => t.status !== 'todo' || t.effortMinutes !== null || t.dueDate !== null))
  assert(validateProjectPlan(result.plan).plan)
})

test('invalid suggestions do not silently drop connections, create people or escalate privileges', () => {
  const data = blank(solo)
  for (const invalid of [
    idea('Self', 1, [1]),
    idea('Forward', 1, [2]),
    idea('Other team', 1, [], { person: 2 }),
    idea('Other goal', 1, [], { goal: 2 }),
    idea('Missing period', 3),
  ]) {
    assert.throws(() => proposedPlan(data, { tasks: [invalid] }))
  }
  assert.throws(() => proposedPlan(data, { tasks: [idea('One'), idea('one')] }), /duplicate/)
  const result = proposedPlan(data, {
    tasks: [idea('Review 99 drafts', 1, [], { role: 'owner', status: 'done' })],
  })
  assert.equal(result.plan.tasks[0].status, 'todo')
  assert(!('role' in result.plan.tasks[0]))
  assert.throws(
    () => guardLocalFacts(data, { tasks: [idea('Review 99 drafts', 1)] }, plannerInput(request(data))),
    /unexpected_number/,
  )
})

test('local planning rejects third-party submissions, forwarding, non-JSON and oversized bodies', async () => {
  const headers = {
    host: 'localhost:4783',
    origin: 'http://localhost:4783',
    'x-tracker-action': 'draft',
    'content-type': 'application/json',
  }
  assert(isLocalRequest(new Headers(headers), true))
  for (const override of [
    { origin: 'https://elsewhere.invalid' },
    { origin: '' },
    { host: 'server' },
    { 'content-type': 'text/plain' },
    { 'sec-fetch-site': 'cross-site' },
    { 'x-forwarded-for': '10.0.0.1' },
    { 'x-tracker-action': '' },
  ])
    assert(!isLocalRequest(new Headers({ ...headers, ...override }), true))
  const req = () => new Request('http://localhost/', { method: 'POST', body: '{"title":"Việt"}' })
  await assert.rejects(boundedJson(req(), 4), /too_long/)
  assert.deepEqual(await boundedJson(req(), 40), { title: 'Việt' })
})

test('custom split on leap day never overlaps and never changes previous objects', () => {
  const first = { id: 'a', label: 'Chọn', startDate: '2028-02-27', endDate: '2028-03-01' }
  const result = extendCalendar([first], first.endDate, 'b', 'vi')
  assert.equal(result[0].endDate, '2028-02-28')
  assert.equal(result[1].startDate, '2028-02-29')
  assert.equal(first.endDate, '2028-03-01')
  assert.equal(extendCalendar([{ ...first, startDate: first.endDate }], first.endDate, 'b', 'en'), null)
  assert.equal(extendCalendar([first], '2028-03-06', 'new', 'en').at(-1).startDate, '2028-03-02')
})

test('a failed save leaves the previous record and stale tabs cannot overwrite it', () => {
  const map = new Map()
  const storage = {
    get length() {
      return map.size
    },
    key: (i) => Array.from(map.keys())[i],
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, v) => map.set(key, v),
  }
  const base = { id: 'new', revision: 0, sample: false, updated: 0, plan: solo }
  const saved = saveEntry(storage, base)
  assert.throws(() => saveEntry(storage, base), /stale/)
  const write = storage.setItem
  storage.setItem = () => {
    throw new Error('Quota exceeded')
  }
  assert.throws(() => saveEntry(storage, { ...saved, plan: studio }), /Quota/)
  assert.deepEqual(readLibrary(storage).entries[0], saved)
  storage.setItem = write
  assert.equal(saveEntry(storage, { ...saved, plan: studio }).revision, 2)
})

test('a setup edit preserves imported period IDs, task links and milestones', () => {
  for (const p of [studio, solo, photo]) {
    const before = structuredClone(p)
    const updated = revisePlan(before, { ...briefForEditing(before), name: 'Updated' })
    assert.deepEqual(updated, { ...p, project: { ...p.project, name: 'Updated' } })
    assert.deepEqual(before, p)
  }
})
test('setup cannot orphan scheduled tasks or assignments', () => {
  assert.throws(() => revisePlan(studio, { ...briefForEditing(studio), people: [] }), /vẫn được giao/)
  assert.throws(
    () => revisePlan(studio, { ...briefForEditing(studio), endDate: studio.periods[0].endDate }),
    /kỳ vừa bỏ|lịch mới/,
  )
  assert.throws(() => revisePlan(studio, { ...briefForEditing(studio), goals: [] }), /mục tiêu vừa bỏ/)
})

test('a fixed target cannot become a different amount in the AI plan', () => {
  const base = blank(photo)
  const prompt = plannerInput(request(base))
  const output = {
    tasks: prompt.stages.flatMap((s, i) => [
      idea('Task ' + String.fromCharCode(i + 65), s.period, i ? [2 * i] : [], {
        milestone: s.position,
      }),
      idea('Invented 99 object', s.period, [i * 2 + 1], { milestone: s.position }),
    ]),
  }
  const { plan } = proposedPlan(base, guardLocalFacts(base, output, prompt))
  assert.equal(plan.tasks.length, 8)
  const delivery = plan.tasks[3]
  assert.equal(delivery.title, 'Chốt bản dàn trang')
  assert.equal(delivery.outputs[0].details, base.milestones[1].criteria)
  assert.equal(delivery.dueDate, base.milestones[1].dueDate)
  assert.equal(delivery.priority, 'P0')
  assert(!JSON.stringify(plan).includes('99 object'))
  assert.deepEqual(plan.tasks[3].dependsOn, ['work-3'])
  output.tasks[2].title = 'Xuất bản 26 trang'
  assert.throws(() => guardLocalFacts(base, output, prompt), /unexpected_number/)
  output.tasks[2].title = 'Xuất bản 24 trang'
  output.tasks[3].needs = []
  assert.throws(() => guardLocalFacts(base, output, prompt), /bad_links/)
})
test('deleting an outdated local revision cannot remove a newer one', () => {
  const map = new Map()
  const storage = {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, v) => map.set(key, v),
    removeItem: (key) => map.delete(key),
  }
  const first = saveEntry(storage, { id: 'p', revision: 0, sample: false, updated: 0, plan: solo })
  const second = saveEntry(storage, first)
  assert.throws(() => removeEntry(storage, first), /stale/)
  assert.equal(map.size, 1)
  removeEntry(storage, second)
  assert.equal(map.size, 0)
  assert.throws(() => removeEntry(storage, second), /stale/)
})

test('a cross-checkpoint input waits for approval and unrelated branches stay parallel', () => {
  const base = blank(studio)
  const prompt = plannerInput(request(base))
  const raw = {
    tasks: [
      idea('Draft', 1, [], { milestone: 1 }),
      idea('Approved', 1, [1], { milestone: 1 }),
      idea('Implement', 2, [1], { milestone: 2, goal: 2 }),
      idea('Ready', 2, [3], { milestone: 2, goal: 2 }),
      idea('Prepare independent examples', 3, [], { milestone: 3, goal: 2 }),
      idea('Test', 3, [3, 5], { milestone: 3, goal: 2 }),
    ],
  }
  const grounded = guardLocalFacts(base, raw, prompt)
  assert.deepEqual(grounded.tasks[2].needs, [2])
  assert.deepEqual(grounded.tasks[4].needs, [])
  assert.deepEqual(grounded.tasks[5].needs, [4, 5])
  assert.equal(grounded.gates.length, 2)
  assert.deepEqual(raw.tasks[2].needs, [1])
  const { plan } = proposedPlan(base, grounded)
  assert.equal(plan.tasks[2].inputs[0].title, base.milestones[0].name)
})
