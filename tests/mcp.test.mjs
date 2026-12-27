import assert from 'node:assert/strict'
import test from 'node:test'
import { spawnSync } from 'node:child_process'
import { mkdtemp, readFile, writeFile, rm, readdir, stat } from 'node:fs/promises'
import os from 'node:os'
import { join } from 'node:path'
import { propose, review } from '../lib/planning/inbox.ts'
import tracking from '../contracts/examples/tracking.json' with { type: 'json' }
import solo from '../contracts/examples/solo.json' with { type: 'json' }

test('stdio handshake and the three-tool allowlist do not grant app access', () => {
  const init = {
    protocolVersion: '2025-11-25',
    capabilities: {},
    clientInfo: { name: 'contract', version: '1' },
  }
  const call = (id, name, args) => ({ id, method: 'tools/call', params: { name, arguments: args } })
  const messages = [
    { id: 0, method: 'tools/list' },
    { id: 1, method: 'initialize', params: init },
    { method: 'notifications/initialized' },
    { id: 2, method: 'tools/list' },
    call(3, 'get_plan_schema', {}),
    call(4, 'validate_plan', { planJSON: JSON.stringify(solo) }),
    call(5, 'propose_project', { planJSON: '{"username":"A","username":"B"}' }),
    call(6, 'list_saved_projects', {}),
    call(7, 'validate_plan', { planJSON: JSON.stringify(solo), filePath: '/ignored' }),
    { id: 8, method: 'ping' },
    call(9, 'validate_plan', { planJSON: JSON.stringify(tracking) }),
    call(10, 'validate_plan', { planJSON: JSON.stringify({ ...tracking, schemaVersion: '1.0' }) }),
  ]
  const input = messages.map((msg) => JSON.stringify({ jsonrpc: '2.0', ...msg })).join('\n') + '\n'
  const proc = spawnSync(process.execPath, ['--experimental-strip-types', 'scripts/mcp.mjs'], {
    input,
    encoding: 'utf8',
  })
  assert.equal(proc.status, 0)
  const events = proc.stdout.trim().split('\n').map(JSON.parse)
  assert.deepEqual(
    events.map((v) => v.id),
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  )
  assert.equal(events[0].error.code, -32002)
  assert.equal(events[1].result.protocolVersion, init.protocolVersion)
  assert.deepEqual(
    events[2].result.tools.map((t) => t.name),
    [
      'get_plan_schema',
      'validate_plan',
      'propose_project',
      'get_template_schema',
      'list_templates',
      'get_template',
      'propose_template',
      'instantiate_template',
      'get_change_schema',
      'inspect_board',
      'simulate_assignment',
      'compare_deadlines',
      'propose_changes',
      'get_display_options',
      'suggest_display_settings',
    ],
  )
  const get = (i) => JSON.parse(events[i].result.content[0].text)
  assert.equal(get(3).example.project.name, solo.project.name)
  assert.equal(get(3).tracking.example.schemaVersion, '1.1')
  assert.equal(get(3).tracking.schema.properties.schemaVersion.const, '1.1')
  assert.match(get(3).tracking.rules, /slider/)
  assert.match(get(3).instructions, /1\.1 tracking schema/)
  assert.match(get(3).workflow, /tracking\.rules/)
  assert.equal(get(4).schemaVersion, '1.0')
  assert.equal(get(4).subtasks, 0)
  assert.equal(get(9).valid, true)
  assert.equal(get(9).schemaVersion, '1.1')
  assert.equal(get(9).subtasks, 9)
  assert.equal(get(10).valid, false)
  assert.equal(get(4).valid, true)
  assert.equal(get(5).valid, false)
  assert.equal(events[5].result.isError, true)
  assert.equal(events[6].error.code, -32602)
  assert.equal(events[7].result.isError, true)
})

test('preview links are local, temporary, opaque and tamper evident', async () => {
  const root = await mkdtemp(join(os.tmpdir(), 'pt-private-test-'))
  try {
    const now = Date.now()
    const { ticket, expiresAt } = await propose(root, solo, now)
    const items = await readdir(root)
    assert.equal(items.length, 1)
    const path = join(root, items[0])
    assert.equal((await stat(path)).mode & 0o777, 0o600)
    assert(!path.includes(ticket))
    const data = await readFile(path)
    assert(!data.toString().includes(solo.project.name))
    assert.deepEqual(await review(root, ticket, now), solo)
    assert.deepEqual(await review(root, ticket, Date.parse(expiresAt) - 1), solo)
    assert.equal(await review(root, ticket, Date.parse(expiresAt)), null)
    assert.equal(await review(root, '../' + ticket), null)
    data[29] ^= 1
    await writeFile(path, data)
    assert.equal(await review(root, ticket, now), null)
    await assert.rejects(propose(root, { ...solo, tasks: [solo.tasks[1]] }))
    await propose(root, solo, now + 3 * 3600 * 1000)
    assert.equal((await readdir(root)).length, 1)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
