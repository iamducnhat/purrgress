import test from 'node:test'
import assert from 'node:assert/strict'
import { libraryOriginals } from '../lib/originals.ts'
import { appendTemplate, composeBundle } from '../lib/compose.ts'
import { instantiate, readTemplate } from '../lib/templates.ts'
import { inspectFlow } from '../lib/workflow.ts'
import { extraCall } from '../scripts/mcp-tools.mjs'
const proof = libraryOriginals('en')['proof-pages']
const options = (values) => ({ values, start: '2027-04-01', today: '2027-04-01' })
const pair = [proof, proof]
const joins = [{ from: [0, 'compare'], to: [1, 'read'] }]
const title = 'Proof two sections'
const description = 'Each chapter needs a clean proof.'

test('combining the same procedure twice links identical inputs and keeps both sliders independent', () => {
  const original = structuredClone(proof)
  const combo = composeBundle(pair, joins, title, description)
  assert.equal(combo.fields.length, 1)
  assert.equal(new Set(combo.fields[0].targets).size, 2)
  assert.equal(new Set(combo.procedure.workflow.chains.map((c) => c.title)).size, 2)
  const { workflow, subtasks } = instantiate(combo, options({ pages: '9' }))
  const sliders = subtasks.filter((p) => p.kind === 'slider')
  assert.deepEqual(
    sliders.map((c) => c.steps),
    [9, 9],
  )
  sliders[0].value = 3
  assert.equal(sliders[1].value, 0)
  const gate = workflow.nodes[2]
  assert.deepEqual(
    inspectFlow(workflow, subtasks)
      .waiting(gate.id)
      .map((n) => n.id),
    [workflow.nodes[1].id],
  )
  assert.deepEqual(proof, original)
})

test('different defaults keep their own values, including references bound to copied slider IDs', () => {
  const more = structuredClone(proof)
  more.fields[0].default = '313'
  const { template, renamed } = appendTemplate(proof, more)
  assert.deepEqual(Object.fromEntries(renamed), { pages: 'pages_2' })
  assert.equal(template.fields.length, 2)
  const part = instantiate(readTemplate(template), options({ pages: '17', pages_2: '41' }))
  assert.deepEqual(
    part.subtasks.filter((p) => p.kind === 'slider').map((p) => p.steps),
    [17, 41],
  )
  assert.match(part.workflow.nodes[0].title, /17/)
  assert.match(part.workflow.nodes[2].title, /41/)
  assert.notEqual(template.fields[0].targets[0], template.fields[1].targets[0])
})
test('bundle joins reject unknown references, cycles, non-workflows and excess branches', () => {
  assert.throws(() =>
    composeBundle(pair, [{ from: [3, 'read'], to: [0, 'read'] }], title, description),
  )
  assert.throws(() =>
    composeBundle(pair, [...joins, { from: [1, 'compare'], to: [0, 'read'] }], title, description),
  )
  assert.throws(() =>
    composeBundle([proof, libraryOriginals('en')['photo-book']], [], title, description),
  )
  assert.throws(() => composeBundle(Array(17).fill(proof), [], title, description))
})
test('MCP proposes a composed draft without any write or review link by default', async () => {
  const bundleJSON = JSON.stringify({ parts: pair, joins, name: title, description })
  const result = await extraCall('propose_template', { bundleJSON })
  assert.ok(!result.isError)
  const reply = JSON.parse(result.content[0].text)
  assert.equal(reply.saved, false)
  assert.ok(!reply.reviewUrl)
  const value = readTemplate(JSON.parse(reply.templateJSON))
  assert.equal(value.kind, 'bundle')
  assert.equal(value.procedure.workflow.nodes[2].dependsOn[0], value.procedure.workflow.nodes[1].id)
  assert.ok((await extraCall('propose_template', { bundleJSON, taskId: 'x' })).isError)
})
