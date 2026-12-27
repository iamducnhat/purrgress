import test from 'node:test'
import assert from 'node:assert/strict'
import { libraryOriginals } from '../lib/originals.ts'
import { appendToProject } from '../lib/compose.ts'
import { instantiate, readTemplate } from '../lib/templates.ts'
import { inspectFlow } from '../lib/workflow.ts'
import { advance } from '../lib/subtasks.ts'
import { extraCall } from '../scripts/mcp-tools.mjs'
import release from '../docs/examples/ra-mat-ban-cap-nhat.vi.json' with { type: 'json' }

const originals = libraryOriginals('vi')
const book = originals['photo-book']
const proof = originals['proof-pages']
const tasks = book.plan.tasks.filter((t) => t.periodId === 'p2').map((t) => t.id)
const start = '2027-03-01'
const run = (template, values) =>
  instantiate(readTemplate(template), { start, today: start, values })
const propose = async (attachments, doc = book) =>
  extraCall('propose_template', {
    templateJSON: JSON.stringify(doc),
    attachmentsJSON: JSON.stringify(attachments),
  })

test('a project recipe keeps one prompt and independent controls for every selected task', () => {
  const original = structuredClone(book)
  const { template } = appendToProject(book, proof, tasks)
  const binding = template.fields.find((f) => f.key === 'pages')
  assert.equal(binding.targets.length, 3)
  const plan = run(template, { pages: '19' })
  for (const id of tasks) {
    const task = plan.tasks.find((t) => t.id === id)
    const control = task.subtasks.at(-3)
    assert.ok(binding.targets.includes(id + '.' + control.id))
    assert.equal(control.steps, 19)
    assert.equal(task.workflow.nodes.at(-2).title, 'Đọc 19 trang')
    assert.equal(advance(task, control.id, 14).subtasks.at(-3).value, 14)
    assert.equal(task.subtasks.at(-3).value, 0)
  }
  assert.equal(new Set(binding.targets.map((target) => target.split('.')[1])).size, 3)
  assert.deepEqual(
    template.plan.tasks.filter((t) => !tasks.includes(t.id)),
    book.plan.tasks.filter((t) => !tasks.includes(t.id)),
  )
  assert.deepEqual(book, original)
})

test('appending a bundle preserves earlier steps, mixed controls and cross-branch dependencies in each task', () => {
  const base = appendToProject(book, proof, tasks).template
  const { template } = appendToProject(base, release, tasks)
  const first = run(template, { app: 'Demo', devices: '5', releaseDate: '2027-02-01', pages: '30' })
  assert.equal(template.fields.find((f) => f.key === 'devices').targets.length, 6)
  for (const id of tasks) {
    const task = first.tasks.find((t) => t.id === id)
    const state = inspectFlow(task.workflow, task.subtasks)
    const ship = task.workflow.nodes.find((n) => n.title === 'Phát hành Demo ngày 2027-02-01')
    assert.deepEqual(
      state.waiting(ship.id).map((x) => x.title),
      ['Thử trên 5 thiết bị', 'Quay lại thao tác trên bản đã chốt'],
    )
    assert.ok(task.workflow.nodes.some((n) => n.title === 'Đọc 30 trang'))
    const controls = task.subtasks.slice(-release.procedure.subtasks.length)
    assert.deepEqual(
      controls.filter((p) => p.kind === 'slider').map((p) => p.steps),
      [5, 5],
    )
    assert.throws(() => advance(task, ship.partIds[0], 1), /workflow_blocked/)
    assert.deepEqual(
      task.subtasks.slice(
        0,
        -(release.procedure.subtasks.length + proof.procedure.subtasks.length),
      ),
      book.plan.tasks.find((t) => t.id === id).subtasks ?? [],
    )
  }
})

test('matching definitions share the project field, while a different default keeps a separate key', () => {
  const original = appendToProject(book, proof, [tasks[0]])
  const { template, shared } = appendToProject(original.template, proof, [tasks[1]])
  assert.deepEqual(shared, ['pages'])
  const different = structuredClone(proof)
  different.fields[0].default = '14'
  const last = appendToProject(template, different, [tasks[2]])
  assert.deepEqual(Object.fromEntries(last.renamed), { pages: 'pages_2' })
  const result = run(last.template, { pages: '40', pages_2: '24' })
  assert.deepEqual(
    tasks.map((id) => result.tasks.find((t) => t.id === id).subtasks.at(-3).steps),
    [40, 40, 24],
  )
  assert.equal(original.template.fields.find((f) => f.key === 'pages').targets.length, 1)
  assert.equal(template.fields.find((f) => f.key === 'pages').targets.length, 2)
})

test('the authoring tool accepts entire periods and task lists and returns an editable draft without publishing', async () => {
  const res = await propose([
    { template: proof, periodId: 'p2' },
    { template: release, taskIds: tasks.slice(0, 2) },
  ])
  assert.equal(res.isError, false)
  const response = JSON.parse(res.content[0].text)
  assert.equal(response.saved, false)
  assert.equal(response.reviewUrl, undefined)
  assert.deepEqual(
    response.assignments.map((v) => v.tasks),
    [tasks, tasks.slice(0, 2)],
  )
  const combined = readTemplate(JSON.parse(response.templateJSON))
  const plan = run(combined, { releaseDate: '2027-02-14', pages: '45' })
  assert.equal(plan.tasks.find((t) => t.id === tasks[1]).workflow.chains.length, 4)
  assert.equal(plan.tasks.find((t) => t.id === tasks[2]).workflow.chains.length, 1)
  assert.equal(combined.fields.find((f) => f.key === 'devices').targets.length, 4)
})

test('broken assignments and oversized requests cannot apply a subset of the author’s draft', async () => {
  const one = { template: proof, periodId: 'p2' }
  for (const assignments of [
    [],
    [one, { template: book, taskIds: tasks }],
    [one, { template: proof, taskIds: [tasks[0], 'unknown'] }],
    [{ ...one, taskIds: tasks }],
    [{ ...one, periodId: 'absent' }],
    [{ template: proof, taskIds: [tasks[0], tasks[0]] }],
    Array(17).fill(one),
  ]) {
    const response = await propose(assignments)
    assert.ok(response.isError)
    const data = JSON.parse(response.content[0].text)
    assert.equal(data.saved, false)
    assert.equal(data.templateJSON, undefined)
  }
  assert.ok((await propose([one], release)).isError)
  assert.throws(() => appendToProject(book, proof, []))
  assert.throws(() => appendToProject(book, proof, Array(101).fill(tasks[0])))
  assert.throws(() => appendToProject(book, book, tasks))
})
