import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createWorker } from '../handler.mjs'
import { planReturn } from '../../lib/hosted/plan-return.ts'

const web = 'https://www.purrgress.app'

test('the provider returns to pricing even without #home and never takes over other links', () => {
  for (const path of ['/?billing=return', '/?lang=vi&billing=sandbox', '/?billing=return#home'])
    assert.equal(planReturn(new URL(path, web)), true)
  for (const path of [
    '/',
    '/?billing=live',
    '/?billing=sandbox&billing=return',
    '/?billing=return#review=example',
    '/?billing=sandbox#demo',
  ])
    assert.equal(planReturn(new URL(path, web)), false)
})

function call(worker, action, env = {}, method = 'POST', origin = web) {
  const request = new Request(web + '/api/billing/' + action, {
    method,
    headers: { Origin: origin, 'Content-Type': 'application/json' },
    body: method === 'POST' ? '{}' : undefined,
  })
  return worker.fetch(request, env)
}

test('a standalone installation never starts checkout or forwards a payment request', async () => {
  const worker = createWorker({})
  const env = { REQUESTS: { limit: () => assert.fail('no provider should run') } }
  for (const [action, method, status] of [
    ['availability', 'GET', 200],
    ['status', 'POST', 200],
    ['checkout', 'POST', 404],
    ['webhook', 'POST', 404],
    ['portal', 'POST', 404],
  ]) {
    const response = await call(worker, action, env, method)
    assert.equal(response.status, status)
    assert.deepEqual(await response.json(), { enabled: false })
    assert.match(response.headers.get('Cache-Control'), /no-store/)
  }
})

test('only an explicitly installed provider can advertise checkout and handle a request', async () => {
  const calls = []
  const billingProvider = {
    config: (env) => env.config,
    route: async (_request, _env, action, cfg) => {
      calls.push([action, cfg.mode])
      return Response.json({ ok: true })
    },
  }
  const worker = createWorker({}, { billingProvider })
  const env = {
    config: { mode: 'live' },
    REQUESTS: { limit: async () => ({ success: true }) },
  }
  for (const [mode, enabled] of [['sandbox', false], ['live', true]]) {
    env.config.mode = mode
    const response = await call(worker, 'availability', env, 'GET')
    assert.deepEqual(await response.json(), { enabled })
  }
  assert.equal((await call(worker, 'checkout', env, 'POST', 'https://example.invalid')).status, 403)
  assert.equal((await call(worker, 'checkout', env, 'GET')).status, 405)
  assert.equal((await call(worker, 'checkout?mode=test', env)).status, 404)
  assert.equal((await call(worker, 'redaction', env)).status, 404)
  assert.deepEqual(calls, [])
  assert.equal((await call(worker, 'status', env)).status, 200)
  assert.deepEqual(calls, [['status', 'live']])
  env.REQUESTS.limit = async () => ({ success: false })
  assert.equal((await call(worker, 'checkout', env)).status, 429)
  assert.equal(calls.length, 1)
})
