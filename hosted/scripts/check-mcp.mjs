// Smoke test a running MCP deployment with the official client. Only create
// a synthetic encrypted draft on loopback, never on a public service.
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import solo from '../../contracts/examples/solo.json' with { type: 'json' }
import tracking from '../../contracts/examples/tracking.json' with { type: 'json' }

const target = new URL(process.argv[2] ?? 'http://127.0.0.1:49952/mcp')
const local = target.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(target.hostname)
if (!local && target.href !== 'https://www.purrgress.app/mcp') throw Error('Unexpected server')
const client = new Client({ name: 'purrgress-verification', version: '1.0.0' })
const transport = new StreamableHTTPClientTransport(target)
const call = async (name, plan, invalid = false) => {
  const result = await client.callTool({
    name,
    arguments: plan ? { planJSON: JSON.stringify(plan) } : {},
  })
  assert.equal(Boolean(result.isError), invalid, name)
  return JSON.parse(result.content[0].text)
}
try {
  await client.connect(transport)
  const { tools } = await client.listTools()
  assert.deepEqual(
    tools.map((t) => t.name),
    ['get_plan_schema', 'validate_plan', 'propose_project'],
  )
  console.log('Connected ·', client.getServerVersion()?.name, '·', tools.map((t) => t.name).join(', '))
  // Discovery only on the live service. Keep synthetic calls out of operations reports.
  if (local) {
    const data = await call('get_plan_schema')
    assert.ok(data.schema && data.tracking.schema && data.instructions.length && data.tracking.rules.length)
    assert.equal((await call('validate_plan', solo)).valid, true)
    assert.equal((await call('validate_plan', tracking)).valid, true)
    assert.equal((await call('validate_plan', { schemaVersion: 'unknown' }, true)).valid, false)
    console.log('Both project versions validated, malformed plan rejected')
    const result = await call('propose_project', tracking)
    assert.equal(result.status, 'pending_review')
    assert.equal(result.saved, false)
    const url = new URL(result.reviewUrl)
    assert.equal(url.origin, target.origin)
    assert.match(url.hash, /^#review=[\w-]{43}$/)
    if (process.argv[3]) await writeFile(process.argv[3], url.href, { mode: 0o600 })
    console.log('Local review link returned · draft only')
  }
} finally {
  await client.close()
}
