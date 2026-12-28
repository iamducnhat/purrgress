import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { commerceSummary } from '../finance.mjs'

const env = {
  POLAR_ENV: 'live',
  POLAR_LIVE_APPROVED: 'owner-approved-after-verification',
  POLAR_ORG: randomUUID(),
  POLAR_PRO: randomUUID(),
  POLAR_TEAM: randomUUID(),
  POLAR_ACCESS_TOKEN: 'test',
  POLAR_WEBHOOK_SECRET: 'test',
  BILLING_PROOF: 'test',
  SUPABASE_URL: 'https://abcdefghijklmnopqrst.supabase.co',
  SUPABASE_PUBLIC_KEY: 'sb_publishable_' + 'a'.repeat(30),
}
const now = Date.parse('2026-12-28T12:00:00Z')
function row(status, extra = {}) {
  return {
    id: randomUUID(),
    created_at: '2026-12-27T22:00:00Z',
    product_id: env.POLAR_PRO,
    currency: 'usd',
    customer: { email: 'secret@example.net' },
    status,
    ...extra,
  }
}
const chunk = (items, total_count = items.length, max_page = 1) =>
  Response.json({ items, pagination: { total_count, max_page } })
test('Only complete live cohorts reach the owner, without order, customer or product identifiers', async () => {
  const terms = {
    recurring_interval: 'month',
    recurring_interval_count: 1,
    amount: 400,
    cancel_at_period_end: false,
  }
  const inputs = {
    subscriptions: [
      row('active', terms),
      row('active', { ...terms, cancel_at_period_end: true }),
      row('past_due', { product_id: env.POLAR_TEAM }),
      row('canceled'),
    ],
    checkouts: ['succeeded', 'confirmed', 'open', 'failed', 'expired'].map((s) => row(s)),
    orders: [
      row('partially_refunded', { net_amount: 400, refunded_amount: 100 }),
      row('paid', { net_amount: 400, refunded_amount: 0 }),
      row('pending'),
      row('paid', { product_id: randomUUID() }),
    ],
  }
  const seen = []
  const result = await commerceSummary(
    env,
    async (path, options) => {
      const u = new URL(path)
      assert.equal(u.origin, 'https://api.polar.sh')
      assert.equal(u.searchParams.get('organization_id'), env.POLAR_ORG)
      assert.equal(options.headers['Polar-Version'], '2026-10')
      assert.equal(options.redirect, 'manual')
      const k = u.pathname.split('/')[2]
      seen.push(k)
      const i = Number(u.searchParams.get('page')) - 1
      return chunk(inputs[k].slice(i, i + 1), inputs[k].length, inputs[k].length)
    },
    now,
  )
  assert.equal(seen.length, 13)
  assert.deepEqual(result.current, {
    pro: { active: 2, ending: 1, monthly: 400, overdue: 0 },
    team: { active: 0, ending: 0, monthly: 0, overdue: 1 },
  })
  assert.deepEqual(result.daily, [
    {
      day: '2026-12-27',
      plan: 'pro',
      orders: 2,
      returns: 1,
      net: 800,
      refunded: 100,
      succeeded: 1,
      confirmed: 1,
      open: 1,
      failed: 1,
      expired: 1,
    },
  ])
  assert.doesNotMatch(JSON.stringify(result), /secret|@|[0-9a-f]{8}-[0-9a-f]{4}/)
})
test('Missing permissions, an incomplete page or an unknown amount never become zero sales', async () => {
  let calls = 0
  for (const off of [
    { POLAR_ENV: 'sandbox' },
    { POLAR_LIVE_APPROVED: '' },
    { POLAR_ACCESS_TOKEN: '' },
  ]) {
    assert.equal(
      await commerceSummary(
        { ...env, ...off },
        () => {
          calls++
        },
        now,
      ),
      null,
    )
  }
  assert.equal(calls, 0)
  const duplicate = row('open')
  for (const reply of [
    () => new Response(null, { status: 403 }),
    () => chunk([], 1),
    () => chunk([duplicate], 2, 2),
    () => chunk([], 601, 7),
    () => chunk([row('paid', { net_amount: '400' })]),
    () => chunk([row('succeeded', { organization_id: randomUUID() })]),
  ]) {
    assert.equal(
      await commerceSummary(
        env,
        async (url) => (url.includes('subscriptions') ? chunk([]) : reply()),
        now,
      ),
      null,
    )
  }
  const empty = await commerceSummary(env, () => chunk([]), now)
  assert.deepEqual(empty.daily, [])
})
