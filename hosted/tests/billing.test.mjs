import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { Webhook } from 'standardwebhooks'
import { billing } from '../billing.mjs'
import { planReturn } from '../../lib/hosted/plan-return.ts'

const web = 'https://www.purrgress.app'
const polar = 'https://sandbox-api.polar.sh/v1/'
const base = 'https://sandbox.polar.sh'
const json = (data, status = 200) => Response.json(data, { status })
test('Polar returns to pricing even without #home and never takes over other links', () => {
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

function context() {
  const owner = randomUUID(),
    workspace = randomUUID(),
    lease = randomUUID()
  const env = {
    SUPABASE_PUBLIC_KEY: 'sb_publishable_' + 'x'.repeat(40),
    SUPABASE_URL: 'https://' + 'p'.repeat(20) + '.supabase.co',
    POLAR_ORG: randomUUID(),
    POLAR_PRO: randomUUID(),
    POLAR_TEAM: randomUUID(),
    POLAR_ENV: 'sandbox',
    BILLING_PROOF: randomUUID(),
    POLAR_WEBHOOK_SECRET: 'whsec_' + randomBytes(32).toString('base64'),
    POLAR_ACCESS_TOKEN: randomUUID(),
    REQUESTS: { limit: async () => ({ success: true }) },
  }
  const external = 'purrgress-sandbox-' + workspace
  const publicUser = {
    id: owner,
    email_confirmed_at: new Date().toISOString(),
    email: 'tester@example.invalid',
  }
  const info = { enabled: true, workspace, tier: 'free', customer: false, lease }
  const sub = {
    id: randomUUID(),
    customer: { external_id: external, organization_id: env.POLAR_ORG },
    product: { id: env.POLAR_PRO, organization_id: env.POLAR_ORG },
    product_id: env.POLAR_PRO,
    status: 'active',
    currency: 'usd',
    amount: 400,
    recurring_interval: 'month',
    recurring_interval_count: 1,
    current_period_end: '2030-10-19T09:00:00Z',
    modified_at: '2030-09-19T09:00:00Z',
    cancel_at_period_end: false,
  }
  const checkout = {
    id: randomUUID(),
    external_customer_id: external,
    product_id: env.POLAR_PRO,
    organization_id: env.POLAR_ORG,
    currency: 'usd',
    amount: 400,
    discount_amount: 0,
    allow_trial: false,
    allow_discount_codes: false,
    url: base + '/checkout/test',
    expires_at: '2030-10-22T08:30:00Z',
    status: 'open',
  }
  const portal = { customer_portal_url: base + '/portal/private' }
  const calls = []
  const transport = async (url, init) => {
    const body = init.body ? JSON.parse(init.body) : null
    calls.push({ url, init, body })
    if (url === env.SUPABASE_URL + '/auth/v1/user') return json(publicUser)
    if (url === env.SUPABASE_URL + '/rest/v1/rpc/tracker_billing_v1') return json(info)
    if (url === polar + 'checkouts/' || url === polar + 'checkouts/' + checkout.id)
      return json(checkout)
    if (url === polar + 'customer-sessions/') return json(portal)
    if (url === polar + 'subscriptions/' + sub.id) return json(sub)
    if (url.startsWith(polar + 'subscriptions/?')) return json({items:[sub]})
    throw new Error('unexpected external request')
  }
  const send = (action = 'status', data = {}, extra = {}, fn = transport) =>
    billing(
      new Request(web + '/api/billing/' + action, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: web,
          Authorization: 'Bearer user.session.jwt',
          ...extra,
        },
        body: typeof data === 'string' ? data : JSON.stringify(data),
      }),
      env,
      fn,
    )
  function signed(type = 'subscription.active', when = new Date()) {
    const body = JSON.stringify({ type, data: { id: sub.id, status: 'canceled', amount: 1 } })
    const id = randomUUID()
    return {
      body,
      headers: {
        'webhook-id': id,
        'webhook-timestamp': String(Math.floor(when.valueOf() / 1000)),
        'webhook-signature': new Webhook(env.POLAR_WEBHOOK_SECRET).sign(id, when, body),
      },
    }
  }
  const notify = async (event = signed()) => send('webhook', event.body, event.headers)
  return {
    env,
    info,
    sub,
    checkout,
    portal,
    owner,
    external,
    publicUser,
    calls,
    send,
    signed,
    notify,
  }
}
test('billing defaults to off and live requires a separate approval', async () => {
  for (const override of [
    { POLAR_ENV: 'live' },
    { POLAR_ENV: '' },
    { POLAR_WEBHOOK_SECRET: undefined },
    { BILLING_PROOF: '' },
    { SUPABASE_URL: 'https://example.invalid' },
  ]) {
    const { send, calls, env } = context()
    Object.assign(env, override)
    assert.deepEqual(await (await send()).json(), { enabled: false })
    assert.equal((await send('checkout', { tier: 'team' })).status, 404)
    assert.equal(calls.length, 0)
  }
})
test('checks the host, origin, body shape, rate limit and confirmed account before checkout', async () => {
  const { send, calls, env, publicUser } = context()
  assert.equal(
    (await billing(new Request('https://purrgress.app/api/billing/status'), env)).status,
    404,
  )
  assert.equal((await billing(new Request(web + '/api/billing/status'), env)).status, 405)
  assert.equal((await send('checkout?redirect=1')).status, 404)
  assert.equal((await send('status', {}, { Origin: 'https://another.example' })).status, 403)
  assert.equal((await send('status', {}, { 'Content-Type': 'text/plain' })).status, 415)
  assert.equal((await send('status', {}, { Authorization: '' })).status, 401)
  for (const input of [
    { tier: 'free' },
    { tier: 'constructor' },
    { tier: 'team', actor: randomUUID() },
    { tier: 'pro', amount: 1 },
    'not JSON',
    null,
    [],
  ])
    assert.equal((await send('checkout', input)).status, 400)
  assert.equal((await send('checkout', ' '.repeat(181))).status, 413)
  assert.equal(calls.length, 0)
  publicUser.email_confirmed_at = null
  assert.equal((await send('checkout', { tier: 'pro' })).status, 403)
  env.REQUESTS.limit = async () => ({ success: false })
  assert.equal((await send()).status, 429)
  assert.equal(calls.length, 1)
})
test('sandbox cannot be turned on by a different account, a redirect or a client flag', async () => {
  const { info, calls, send } = context()
  info.enabled = false
  assert.deepEqual(await (await send()).json(), { enabled: false })
  assert.equal((await send('checkout', { tier: 'pro' })).status, 403)
  assert.equal((await send('portal')).status, 403)
  assert.equal((await send('status', { mode: 'live' })).status, 400)
  assert(calls.every((c) => !c.url.startsWith(polar)))
})
test('checkout uses only the verified owner and configured product, then remembers the lease', async () => {
  const { send, calls, owner, external, env, checkout, info } = context()
  checkout.product_id = env.POLAR_TEAM
  checkout.amount = 1000
  const response = await send('checkout', { tier: 'team' })
  assert.deepEqual(await response.json(), { url: checkout.url })
  assert.match(response.headers.get('Cache-Control'), /no-store/)
  assert.equal(calls.length, 4)
  const [auth, lease, begin, remember] = calls
  assert.equal(auth.init.headers.Authorization, 'Bearer user.session.jwt')
  assert(!lease.init.headers.Authorization)
  assert.equal(lease.body.proof, env.BILLING_PROOF)
  assert.deepEqual(lease.body.body, { actor: owner, mode: 'sandbox', tier: 'team' })
  assert.equal(lease.body.op, 'lease')
  assert.equal(begin.url, polar + 'checkouts/')
  assert.equal(begin.init.headers.Authorization, 'Bearer ' + env.POLAR_ACCESS_TOKEN)
  assert.deepEqual(begin.body.products, [env.POLAR_TEAM])
  assert.equal(begin.body.external_customer_id, external)
  assert.equal(begin.body.success_url, web + '/?billing=return')
  assert.equal(begin.body.allow_trial, false)
  assert.equal(begin.body.allow_discount_codes, false)
  assert.equal(remember.body.op, 'created')
  assert.equal(remember.body.body.lease, info.lease)
  assert.equal(remember.body.body.checkout, checkout.id)
  assert.equal(remember.body.body.expires, checkout.expires_at)
  assert(calls.every((c) => c.init.redirect === 'manual'))
})
test('a second click resumes only the same open checkout and never starts a duplicate', async () => {
  const { info, send, calls, checkout } = context()
  Object.assign(info, { busy: true, checkout: checkout.id, tier: 'pro' })
  assert.deepEqual(await (await send('checkout', { tier: 'pro' })).json(), { url: checkout.url })
  assert.equal((await send('checkout', { tier: 'team' })).status, 409)
  checkout.status = 'expired'
  assert.equal((await send('checkout', { tier: 'pro' })).status, 409)
  assert.equal(calls.at(-1).body.op, 'release')
  info.manage = true
  assert.deepEqual(await (await send('checkout', { tier: 'pro' })).json(), { manage: true })
  assert(!calls.some((c) => c.url === polar + 'checkouts/'))
})
test('portal is owner-bound and rejects redirects out of sandbox', async () => {
  const { info, portal, send, calls, external } = context()
  assert.equal((await send('portal')).status, 409)
  info.customer = true
  assert.deepEqual(await (await send('portal')).json(), { url: portal.customer_portal_url })
  assert.deepEqual(calls.at(-1).body, {
    external_customer_id: external,
    return_url: web + '/?billing=return',
  })
  for (const url of [
    'https://polar.sh/checkout',
    'https://sandbox.polar.sh.example/',
    'https://user@sandbox.polar.sh/',
  ]) {
    portal.customer_portal_url = url
    assert.equal((await send('portal')).status, 502)
  }
})
test('webhook checks the exact bytes and delivery time before calling the subscription API', async () => {
  const { send, calls, signed, notify } = context()
  assert.equal((await send('webhook', {})).status, 403)
  const event = signed()
  assert.equal((await notify({ ...event, body: event.body + ' ' })).status, 403)
  assert.equal((await notify(signed(undefined, new Date(Date.now() - 3600000)))).status, 403)
  assert.deepEqual(await (await notify(signed('customer.updated'))).json(), { ignored: true })
  assert.equal((await send('webhook', 'x'.repeat(131073))).status, 413)
  assert.equal(calls.length, 0)
})
test('signed webhook reads current status and bounds access by the earliest end date', async () => {
  const { sub, notify, calls, signed, info } = context()
  sub.ends_at = '2030-10-17T07:00:00Z'
  sub.cancel_at_period_end = true
  const event = signed()
  assert.deepEqual(await (await notify(event)).json(), { ok: true })
  assert.equal(calls.length, 2)
  assert.equal(calls[0].url, polar + 'subscriptions/' + sub.id)
  assert.equal(calls[1].body.op, 'apply')
  assert.deepEqual(calls[1].body.body, {
    mode: 'sandbox',
    event: event.headers['webhook-id'],
    workspace: info.workspace,
    subscription: sub.id,
    tier: 'pro',
    state: 'active',
    cancelAtEnd: true,
    modified: sub.modified_at,
    until: '2030-10-17T07:00:00.000Z',
  })
})
test('unrelated subscriptions, organizations, prices and currencies cannot change entitlements', async () => {
  for (const change of [
    { product_id: randomUUID() },
    { amount: 401 },
    { currency: 'eur' },
    { recurring_interval: 'year' },
    { recurring_interval_count: 2 },
    { customer: { external_id: 'purrgress-live-' + randomUUID() } },
    { product: { organization_id: randomUUID() } },
  ]) {
    const { sub, calls, notify } = context()
    Object.assign(sub, change)
    assert.deepEqual(await (await notify()).json(), { ignored: true })
    assert.equal(calls.length, 1)
  }
})
test('an outage or invalid session fails closed without exposing provider details', async () => {
  const { send } = context()
  for (const status of [302, 401, 500]) {
    const r = await send('status', {}, {}, async () =>
      json({ message: 'sensitive provider detail' }, status),
    )
    assert.equal(r.status, status === 401 ? 401 : 502)
    assert.deepEqual(await r.json(), {})
  }
})

test('pricing advertises checkout only for an approved, configured live store', async () => {
  const {env}=context()
  const availability=(e,suffix='',method='GET') => billing(new Request(web+'/api/billing/availability'+suffix,{method}),e,()=>assert.fail('no external lookup'))
  const live={...env,POLAR_ENV:'live',POLAR_LIVE_APPROVED:'owner-approved-after-verification'}
  for (const mode of [{},env,{...live,POLAR_WEBHOOK_SECRET:''},{...live,POLAR_LIVE_APPROVED:'pending'},live]) {
    const response=await availability(mode)
    assert.equal(response.status,200)
    assert.match(response.headers.get('cache-control'),/no-store/)
    assert.deepEqual(await response.json(),{enabled:mode===live})
  }
  assert.equal((await availability(live,'','POST')).status,405)
  assert.equal((await availability(live,'?id=secret')).status,404)
})

test('wrong merchant, tier, trial or amount never produces a payment URL', async () => {
  for (const patch of [{organization_id:randomUUID()},{product_id:randomUUID()},{amount:40},
    {currency:'eur'},{discount_amount:1},{allow_trial:true},{allow_discount_codes:true},
    {external_customer_id:'unrelated'},{url:'https://example.org/unsafe'}]) {
    const { checkout, send, calls } = context()
    Object.assign(checkout,patch)
    assert.equal((await send('checkout',{tier:'pro'})).status,502)
    assert.ok(!calls.some(c=>c.body?.op==='created'))
  }
})
test('a late subscription recovers from the exact successful checkout, never a redirect or a Pay click', async () => {
  for (const state of ['open','confirmed','succeeded','expired','failed','different']) {
    const { checkout, send, calls, sub, info }=context()
    Object.assign(info,{pendingTier:'pro',checkout:checkout.id})
    checkout.status=state==='different'?'succeeded':state
    sub.checkout_id=state==='different'?randomUUID():checkout.id
    const status=await (await send('status')).json()
    assert.equal(status.pending,state==='open'?'pro':['expired','failed'].includes(state)?undefined:'processing')
    assert.ok(!('checkout' in status || 'workspace' in status || 'pendingTier' in status))
    assert.equal(calls.filter(c=>c.body?.op==='apply').length,state==='succeeded'?1:0)
    assert.equal(calls.filter(c=>c.body?.op==='release').length,['expired','failed'].includes(state)?1:0)
    assert.ok(!calls.some(c=>c.body?.op==='lease'))
  }
})
