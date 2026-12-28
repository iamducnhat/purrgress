import assert from 'node:assert/strict'
import test from 'node:test'

import doc from '../docs/examples/ra-mat-ban-cap-nhat.vi.json' with { type: 'json' }
import {
  templateIssue,
  presetValues,
  previewTemplate,
  previewForUse,
  resolveFields,
  instantiate,
} from '../lib/templates.ts'
import { readEnvironments, saveEnvironment } from '../lib/hub.ts'
import { inspectFlow } from '../lib/workflow.ts'
import { advance } from '../lib/subtasks.ts'

const dates = { start: '2027-01-01', today: '2026-12-27' }
const values = { app: 'MeoMeoPlayer', devices: '8', channel: 'X', releaseDate: '' }
const memory = () => {
  const map = new Map()
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => map.set(key, value),
    removeItem: (key) => map.delete(key),
  }
}

test('a preview fills the valid parts of a bundle, while saving a run still requires all values', () => {
  assert.equal(templateIssue(doc), null)
  const { body, issue, result } = previewTemplate(doc, { ...dates, values })
  assert.equal(issue, 'missing')
  assert.equal(result, null)
  assert.equal(body.workflow.title, 'Cập nhật MeoMeoPlayer · {{releaseDate}}')
  assert.match(body.workflow.nodes.at(-1).title, /Đăng trên X/)
  assert.deepEqual(
    body.subtasks.filter((p) => p.kind === 'slider').map((p) => p.steps),
    [8, 8],
  )
  assert.throws(() => instantiate(doc, { ...dates, values }), /missing/)
  const wrong = previewTemplate(doc, { ...dates, values: { ...values, devices: '1' } })
  assert.equal(wrong.result, null)
  assert.match(wrong.body.workflow.nodes[1].title, /{{devices}}/)
  assert.deepEqual(
    wrong.body.subtasks.filter((p) => p.kind === 'slider').map((p) => p.steps),
    [3, 3],
  )
  const valid = { ...dates, values: { ...values, releaseDate: '2027-02-16' } }
  const complete = previewTemplate(doc, valid)
  assert.equal(complete.issue, '')
  assert.deepEqual(complete.result, instantiate(doc, valid))
  assert.match(complete.result.workflow.nodes[4].title, /MeoMeoPlayer ngày 2027-02-16/)
})

test('partial device sets preserve valid values and use run overrides without editing the template', () => {
  const before = structuredClone(doc)
  const storage = memory()
  const prepared = presetValues(doc.fields, { ...values, feature: '  ', unrelated: 'ignore' })
  assert.deepEqual(prepared, { app: 'MeoMeoPlayer', devices: '8', channel: 'X' })
  const key = 'device-2183a1f4-9ba7-4f26-bc64-4e8d75af0777'
  saveEnvironment(storage, key, 'Workspace', prepared, null)
  assert.deepEqual(readEnvironments(storage, 'release-check'), [])
  const environment = readEnvironments(storage, key)[0].values
  const resolved = resolveFields(doc.fields, environment)
  assert.deepEqual(resolved.invalid, ['releaseDate'])
  assert.equal(resolved.values.feature, doc.fields[1].default)
  const first = instantiate(doc, {
    ...dates,
    environment,
    values: { releaseDate: '2027-03-25', devices: '5' },
  })
  const second = instantiate(doc, { ...dates, environment, values: { releaseDate: '2027-04-15' } })
  assert.equal(first.subtasks[2].steps, 5)
  assert.equal(second.subtasks[2].steps, 8)
  assert.equal(second.workflow.title, 'Cập nhật MeoMeoPlayer · 2027-04-15')
  assert.equal('releaseDate' in readEnvironments(storage, key)[0].values, false)
  const updated = { ...environment, devices: '9' }
  saveEnvironment(storage, key, 'Workspace', updated, environment)
  assert.deepEqual(readEnvironments(storage, key), [{ name: 'Workspace', values: updated }])
  saveEnvironment(storage, key, 'Workspace', undefined, updated)
  assert.deepEqual(readEnvironments(storage, key), [])
  assert.deepEqual(before, doc)
})

test('empty or malformed sets are rejected without ever treating a missing field as a command to delete', () => {
  const empty = Object.fromEntries(doc.fields.map((f) => [f.key, '']))
  assert.equal(presetValues(doc.fields, empty), null)
  for (const bad of [
    { devices: '0' },
    { devices: '5.5' },
    { devices: '10001' },
    { releaseDate: '2027-02-29' },
    { channel: 'unknown' },
    { app: '{{start}}' },
  ]) {
    assert.equal(presetValues(doc.fields, { ...values, ...bad }), null)
  }
})

test('a stale tab cannot replace or delete a newer value set, unrelated updates still succeed', () => {
  const storage = memory(),
    key = 'proof-pages'
  saveEnvironment(storage, key, 'A', { pages: '8' }, null)
  const initial = readEnvironments(storage, key)[0].values
  saveEnvironment(storage, key, 'B', { pages: '2' }, null)
  saveEnvironment(storage, key, 'A', { pages: '10' }, initial)
  assert.throws(() => saveEnvironment(storage, key, 'A', { pages: '4' }, initial), /stale/)
  assert.throws(() => saveEnvironment(storage, key, 'A', undefined, initial), /stale/)
  assert.throws(() => saveEnvironment(storage, key, 'B', { pages: '2' }, null), /stale/)
  assert.deepEqual(readEnvironments(storage, key), [
    { name: 'A', values: { pages: '10' } },
    { name: 'B', values: { pages: '2' } },
  ])
})

test('the release waits for the recording and device tests, while the draft can start right away', () => {
  const bundle = instantiate(doc, { ...dates, values: { ...values, releaseDate: '2027-01-06' } })
  let task = { ...bundle, status: 'todo' }
  const check = (...ids) => {
    for (const id of ids) task = advance(task, id, 1)
  }
  const waiting = (key) =>
    inspectFlow(task.workflow, task.subtasks)
      .waiting(key)
      .map((n) => n.id)
      .sort()
  check('example', 'link')
  assert.deepEqual(waiting('record'), ['candidate'])
  assert.throws(() => check('clip'), /workflow_blocked/)
  check('version', 'steps', 'clip', 'privacy')
  assert.deepEqual(waiting('deploy'), ['verify'])
  task = advance(task, 'fresh-tests', 8)
  task = advance(task, 'upgrade-tests', 7)
  check('blocking')
  assert.throws(() => check('live'), /workflow_blocked/)
  task = advance(task, 'upgrade-tests', 8)
  assert.deepEqual(waiting('deploy'), [])
  assert.throws(() => check('posted'), /workflow_blocked/)
  check('rollback', 'live', 'public-check', 'posted', 'follow')
  assert.equal(task.status, 'done')
  assert.throws(() => advance(task, 'privacy', 0), /workflow_blocked/)
  assert.ok(bundle.subtasks.every((part) => !part.value))
})

test('the end-user preview labels missing fields without modifying or publishing a template', () => {
  const before = structuredClone(doc)
  const options = { ...dates, values: { ...values, devices: '1' } }
  const preview = previewForUse(doc, options)
  assert.equal(preview.result, null)
  assert.ok(preview.body.workflow.nodes[1].title.includes(doc.fields.find(f => f.key === 'devices').label))
  assert.ok(!JSON.stringify(preview.body).includes('{{devices}}'))
  assert.deepEqual(doc, before)
  const valid = { ...dates, values: { ...values, releaseDate: '2027-02-16' } }
  assert.deepEqual(previewForUse(doc, valid), previewTemplate(doc, valid))
})
