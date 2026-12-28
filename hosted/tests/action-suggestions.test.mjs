import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { createWorker } from '../handler.mjs'
import { actionQuestion, intents, rankIntents, suggestActions } from '../action-suggestions.mjs'
import { endpoint, model } from '../drex.mjs'
import { directActions } from '../../lib/action-suggestions.ts'
import { goalRoutes } from '../../lib/find-actions.ts'

const origin = 'https://www.purrgress.app'
const path = '/api/action-suggestions'
const query = 'If we move the photo shoot by two days, who has to wait?'
const project = '11111111-4444-4000-8888-123456789012'
const env = {
  SUPABASE_URL: 'https://' + 'q'.repeat(20) + '.supabase.co',
  SUPABASE_PUBLIC_KEY: 'sb_publishable_' + 'p'.repeat(36),
  REPORTS_PROOF: 'reserved-only-for-the-local-counter-fixture',
  DREX_REVIEW_KEY: 'fixture-vendor',
  REQUESTS: { limit: async () => ({ success: true }) },
}
const request = (data = { query }, headers = {}, url = origin + path, method = 'POST') =>
  new Request(url, {
    method,
    headers: {
      Origin: origin,
      'Content-Type': 'application/json',
      Authorization: 'Bearer fixture-client',
      ...headers,
    },
    body: method === 'POST' ? JSON.stringify(data) : undefined,
  })
function classified(overrides = { shift: 0.81, wait: 0.15, none: 0.04 }, choice = 'shift') {
  const probabilities = Object.fromEntries(Object.keys(intents).map((id) => [id, 0]))
  Object.assign(probabilities, overrides)
  return {
    model,
    answers: { intent: { type: 'choice', choice, probabilities } },
    usage: { input_tokens: 870 },
  }
}

test('the fixed model choices cover exactly the known routes, never free-form commands', () => {
  const expected = new Set([...directActions, ...Object.keys(goalRoutes), 'none'])
  assert.deepEqual(new Set(Object.keys(intents)), expected)
  assert.deepEqual(actionQuestion(query).state, { query })
  assert.equal(actionQuestion(query).questions.intent.type, 'choice')
  assert.deepEqual(rankIntents(classified()), ['shift', 'wait'])
  assert.deepEqual(rankIntents(classified({ shift: 0.97, wait: 0.03 })), ['shift'])
  assert.deepEqual(rankIntents(classified({ shift: 0.5, none: 0.5 })), [])
  assert.deepEqual(rankIntents(classified({ none: 1 }, 'none')), [])
  assert.deepEqual(rankIntents(classified({ shift: 0.35, wait: 0.34, gantt: 0.31 })), [])
})

test('malformed, forged or partial model outputs never reach the action list', () => {
  for (const change of [
    (r) => { r.model = 'other' },
    (r) => { r.usage.input_tokens = 0 },
    (r) => { r.answers.intent.choice = 'run' },
    (r) => { r.answers.intent.type = 'other' },
    (r) => { r.answers.intent.probabilities.wait = -0.5 },
    (r) => { r.answers.intent.probabilities.shift = '0.81' },
    (r) => { r.answers.intent.probabilities.wait = NaN },
    (r) => { delete r.answers.intent.probabilities.gantt },
    (r) => { delete r.answers.intent.probabilities.gantt; r.answers.intent.probabilities.constructor = 0 },
  ]) {
    const result = classified()
    change(result)
    assert.throws(() => rankIntents(result))
  }
})

test('Worker blocks unsafe requests before model access or any metering of search text', async () => {
  const worker = createWorker({})
  const known = JSON.parse(readFileSync(new URL('../wrangler.example.json', import.meta.url)))
  assert.ok(known.assets.run_worker_first.includes(path))
  for (const [r, status] of [
    [request({}, {}, origin + path, 'GET'), 405],
    [request({ query }, {}, origin + path + '?q=test'), 400],
    [request({ query }, { Origin: 'https://outside.invalid' }), 403],
    [request({ query }, {}, 'https://outside.invalid' + path), 404],
    [request({ query }, { 'Content-Type': 'text/plain' }), 415],
    [request({ query }, { Authorization: '' }), 401],
    [request({ query }, { Authorization: 'Basic abc' }), 401],
    [request({ query: 'x'.repeat(2000) }), 413],
    [request({ query, tier: 'pro' }), 400],
    [request({ query, project: 'fake' }), 400],
    [request({ query, titles: ['name'] }), 400],
    [request({ query: 'my@example.com' }), 400],
    [request({ query: 'key 0901234567' }), 400],
    [request({ query: 'go to example.com' }), 400],
    [request({ query: '  ' }), 400],
  ]) {
    const res = await worker.fetch(r, { ...env, DREX_REVIEW_KEY: undefined })
    assert.equal(res.status, status)
    assert.match(res.headers.get('Cache-Control'), /no-store/)
    assert.equal(await res.text(), '')
  }
  const res = await worker.fetch(request(), { ...env, REQUESTS: { limit: async () => ({ success: false }) } })
  assert.equal(res.status, 429)
})

test('only a positive entitlement and opt-in reservation can start inference', async () => {
  for (const [reply, expected] of [
    [Response.json('denied'), 403],
    [Response.json('limited'), 429],
    [Response.json({ allowed: true }), 403],
    [new Response('unknown', { status: 401 }), 401],
    [new Response('unknown', { status: 500 }), 503],
  ]) {
    const urls = []
    const res = await suggestActions(request(), env, { query }, {}, async (url) => {
      urls.push(url)
      return reply
    })
    assert.deepEqual(urls, [env.SUPABASE_URL + '/rest/v1/rpc/tracker_finder_v1'])
    assert.equal(res.status, expected)
    assert.equal(await res.text(), '')
  }
})

test('session, query and credentials never cross the wrong boundary', async () => {
  const calls = []
  const send = async (url, options) => {
    calls.push({ url, ...options, body: JSON.parse(options.body) })
    return Response.json(url === endpoint ? classified() : 'allowed')
  }
  const result = await suggestActions(request(), env, { query, project }, {}, send)
  assert.equal(result.status, 200)
  assert.deepEqual(await result.json(), { suggestions: ['shift', 'wait'] })
  assert.equal(calls.length, 2)
  assert.deepEqual(calls[0].body, { proof: env.REPORTS_PROOF, project })
  assert.equal(calls[0].headers.Authorization, 'Bearer fixture-client')
  assert.equal(calls[1].url, endpoint)
  assert.deepEqual(calls[1].body, actionQuestion(query))
  assert.deepEqual(calls[1].headers, {
    'Content-Type': 'application/json', Authorization: 'Bearer fixture-vendor',
  })
  for (const c of calls) {
    assert.equal(c.method, 'POST')
    assert.equal(c.redirect, 'manual')
    assert.ok(c.signal instanceof AbortSignal)
  }
})

test('a canceled request or a model outage cannot expose an error payload', async () => {
  for (const cancel of [true, false]) {
    const control = new AbortController()
    let sent = 0
    const result = await suggestActions(
      new Request(request(), { signal: control.signal }), env, { query }, {},
      async (url) => {
        if (url === endpoint) {
          sent++
          throw Error(query)
        }
        if (cancel) control.abort()
        return Response.json('allowed')
      },
    )
    assert.equal(sent, cancel ? 0 : 1)
    assert.equal(result.status, 503)
    assert.equal(await result.text(), '')
  }
})
