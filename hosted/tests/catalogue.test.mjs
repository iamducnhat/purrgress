import { test } from 'node:test'
import assert from 'node:assert/strict'
import { catalogue } from '../selection.mjs'
import { extraCall } from '../../scripts/mcp-tools.mjs'
const env = {
  SUPABASE_URL: 'https://localfixture.supabase.co',
  SUPABASE_PUBLIC_KEY: 'public-test-fixture',
}
const body = { scope: 'public', language: 'vi' }
test('hosted MCP reaches an empty catalogue in workerd without following redirects', async () => {
  const seen = []
  const transport = async (url, init) => {
    seen.push(url)
    assert.equal(init.redirect, 'manual')
    assert.equal(init.method, 'POST')
    assert.equal(new Headers(init.headers).has('Authorization'), false)
    assert.deepEqual(JSON.parse(init.body), { op: 'list', body })
    return new Response(JSON.stringify({ items: [], more: false }))
  }
  const listing = await extraCall(
    'list_templates',
    { language: 'vi' },
    { catalogue: (op, data) => catalogue(env, op, data, transport) },
  )
  const page = JSON.parse(listing.content[0].text)
  assert.equal(page.community, 'online')
  assert.equal(page.starters.length, 6)
  assert.deepEqual(page.items, [])
  assert.deepEqual(seen, [env.SUPABASE_URL + '/rest/v1/rpc/purrgress_templates'])
  assert.equal(listing.unavailable, undefined)
})
test('the community fallback still returns built-ins and reports the outage separately', async () => {
  let redirects = 0
  const failing = async (url, init) => {
    redirects++
    assert.equal(init.redirect, 'manual')
    return Response.redirect('https://example.invalid/', 302)
  }
  const listing = await extraCall(
    'list_templates',
    { kind: 'bundle' },
    { catalogue: (op, data) => catalogue(env, op, data, failing) },
  )
  const result = JSON.parse(listing.content[0].text)
  assert.equal(listing.unavailable, true)
  assert.equal(result.community, 'unavailable')
  assert.ok(result.starters.some((r) => r.id === 'release-check'))
  assert.equal(redirects, 1)
})
test('the remote library grants public and link reads only', async () => {
  for (const visibility of ['private', 'public', 'link']) {
    for (const held of [true, false]) {
      const response = catalogue(env, 'get', { id: 'fixture' }, async () =>
        Response.json({ visibility, held }),
      )
      if (held || visibility === 'private') await assert.rejects(response, /not_available/)
      else assert.equal((await response).visibility, visibility)
    }
  }
  const never = async () => assert.fail('No request for a private operation')
  for (const op of ['list', 'save', 'flag', 'rate', 'use', 'remove']) {
    await assert.rejects(catalogue(env, op, { scope: 'mine' }, never), /outside_catalogue/)
  }
})
