import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID, randomBytes } from 'node:crypto'
import { Webhook } from 'standardwebhooks'
import sample from '../../contracts/examples/decisions.json' with { type: 'json' }
import { reports } from '../reports.mjs'
import { billing } from '../billing.mjs'
import { makeReport } from '../../lib/reports.ts'
import { corroboration, eligible, strength, changedTasks, evidenceURL } from '../../lib/evidence.ts'
import { screenTitles, eligibleTitle } from '../drex.mjs'
import { metrics } from '../../lib/subtasks.ts'

const origin = 'https://www.purrgress.app'
const now = '2026-12-25T15:00:00.000Z'
const identity = 'canary-person'
function source() {
  const plan = structuredClone(sample)
  const [task, second] = plan.tasks
  plan.project.name = 'canary-project'
  plan.project.objective = 'canary-objective'
  plan.project.successCriteria = ['canary-criteria']
  plan.project.timeZone = 'Asia/Ho_Chi_Minh'
  plan.people[0].name = identity
  plan.people[0].role = 'canary-role'
  plan.periods[0].label = 'canary-period'
  plan.goals[0].name = 'canary-goal'
  task.id = 'canary-id'
  task.title = 'canary-title'
  task.description = 'canary-description'
  task.inputs = [{ details: 'canary-details', title: 'canary-file' }]
  task.privateValue = 'canary-extra'
  second.dependsOn = [task.id]
  second.workflow.nodes[0].instructions = 'canary-workflow'
  second.workflow.nodes[0].output = 'canary-out'
  second.subtasks[0].title = 'canary-control'
  second.subtasks[0].unit = 'canary-unit'
  const actor = {
    key: 'canary-uid',
    name: 'canary-address',
    label: identity,
    person: plan.people[0].id,
    role: 'owner',
  }
  const peer = {
    key: 'canary-peer',
    name: 'canary-peername',
    person: plan.people[1].id,
    label: plan.people[1].name,
    role: 'editor',
  }
  const receipts = [
    {
      at: now,
      revision: 2,
      version: 1,
      actor,
      mine: true,
      required: true,
      submittedAt: now,
      url: 'https://file.example.org/canary-secret',
      note: 'canary-evidence',
      earlierQuestions: 0,
      changes: [
        {
          task: task.id,
          title: 'canary-old',
          assignees: [actor.person],
          kind: 'created',
          before: null,
          after: 0,
        },
        {
          task: 'canary-deleted',
          title: 'canary-history',
          assignees: ['canary-former'],
          kind: 'removed',
          before: 0,
          after: null,
        },
      ],
      checks: [{ actor: peer, decision: 'confirm', at: now, reason: 'canary-confirmation' }],
    },
  ]
  return { revision: 2, evidence: 3, receiptCount: 1, plan, receipts }
}
const mask = { scope: 'masked', names: false, proof: false, visible: [] }
const full = { scope: 'full', names: true, proof: true, visible: [] }
test('no source names, free text, IDs, old titles, proof, internal keys, files, time zone, or deleted titles in masked response', () => {
  const src = source()
  const r = makeReport(src, mask),
    wire = JSON.stringify(r)
  assert.doesNotMatch(wire, /canary|Asia\/Ho_Chi_Minh|mine|privateValue/)
  assert.equal(r.plan.tasks[1].dependsOn[0], r.plan.tasks[0].id)
  assert.equal(r.receipts[0].actor.person, r.plan.people[0].id)
  assert.equal(r.receipts[0].actor.label, '#01')
  const projected = r.plan.tasks[1],
    original = src.plan.tasks[1]
  assert.deepEqual(
    metrics(projected.subtasks, projected.workflow).percent,
    metrics(original.subtasks, original.workflow).percent,
  )
  const visible = JSON.stringify(makeReport(src, { ...mask, visible: [0] }))
  assert.match(visible, /canary-title/)
  assert.doesNotMatch(visible.replaceAll('canary-title', ''), /canary/)
  const a = JSON.stringify(makeReport(src, { ...mask, names: true }))
  assert.match(a, /canary-person/)
  assert.doesNotMatch(a.replaceAll(identity, ''), /canary/)
  assert.throws(() => makeReport(src, { ...mask, proof: true }))
  for (const visible of [[-1], [1, 1], ['0'], [100], {}])
    assert.throws(() => makeReport(src, { ...mask, visible }))
  const f = JSON.stringify(makeReport(src, full))
  assert.match(f, /canary-evidence/)
  assert.doesNotMatch(
    f,
    /canary-uid|canary-peername|canary-id|mine|canary-address|canary-extra|canary-old/,
  )
  assert.doesNotMatch(
    JSON.stringify(makeReport(src, { ...full, proof: false })),
    /canary-evidence|canary-confirmation|canary-secret/,
  )
})
test('a bulk save is one review, changes and unique reviewers are counted separately', () => {
  const {
    receipts: [r],
    plan,
  } = source()
  const v = r.checks[0]
  assert(!eligible(r.actor, r))
  assert(eligible(v.actor, { ...r, mine: false }))
  assert(!eligible({ ...v.actor, role: 'viewer' }, { ...r, mine: false }))
  assert(!eligible({ ...v.actor, person: r.actor.person }, { ...r, mine: false }))
  assert.equal(strength({ ...r, checks: [v, v] }).confirmations, 1)
  const disputed = { ...r, checks: [v, { ...v, decision: 'question' }] }
  assert.equal(strength(disputed).state, 'disputed')
  assert.deepEqual(corroboration([r, r, disputed]), {
    entries: 3,
    submitted: 3,
    confirmed: 2,
    disputed: 1,
    peers: 1,
    tasks: 2,
    verifiedTasks: 2,
  })
  assert.equal(strength({ ...r, version: 0, checks: [] }).state, 'unsubmitted')
  assert.equal(strength({ ...r, checks: [] }).state, 'waiting')
  assert.equal(changedTasks(plan, { ...plan, tasks: [...plan.tasks].reverse() }).length, 0)
  assert.equal(changedTasks(plan, { ...plan, tasks: plan.tasks.slice(1) }).length, 1)
  for (const url of [
    'javascript:alert(1)',
    'https://user:password@example.org',
    'http://example.org',
    'https://example.org/\u202eabc',
    'https://a..com',
  ])
    assert.equal(evidenceURL(url), undefined)
})
function setup() {
  const env = {
    SUPABASE_URL: 'https://' + 'e'.repeat(20) + '.supabase.co',
    SUPABASE_PUBLIC_KEY: 'sb_publishable_' + 'p'.repeat(40),
    REPORTS_PROOF: randomUUID(),
    DREX_REVIEW_KEY: randomUUID(),
    POLAR_ENV: 'sandbox',
    POLAR_PRO: randomUUID(),
    POLAR_ORG: randomUUID(),
    POLAR_TEAM: randomUUID(),
    POLAR_REDACTION: randomUUID(),
    BILLING_PROOF: randomUUID(),
    POLAR_ACCESS_TOKEN: randomUUID(),
    POLAR_WEBHOOK_SECRET: 'whsec_' + randomBytes(32).toString('base64'),
    REQUESTS: { limit: async () => ({ success: true }) },
  }
  const sb = env.SUPABASE_URL
  const calls = [],
    project = randomUUID(),
    user = randomUUID(),
    workspace = randomUUID(),
    lease = randomUUID(),
    external = 'purrgress-sandbox-' + workspace
  const checkout = {
    id: randomUUID(),
    external_customer_id: external,
    status: 'open',
    product_id: env.POLAR_REDACTION,
    metadata: { report_lease: lease },
    url: 'https://sandbox.polar.sh/checkout/test',
    currency: 'usd',
    amount: 100,
    expires_at: '2030-01-04T03:04:00Z',
  }
  const order = {
    id: randomUUID(),
    product_id: env.POLAR_REDACTION,
    customer: { external_id: external, organization_id: env.POLAR_ORG },
    product: { id: env.POLAR_REDACTION, organization_id: env.POLAR_ORG, is_recurring: false },
    checkout_id: checkout.id,
    metadata: checkout.metadata,
    status: 'paid',
    paid: true,
    modified_at: now,
    subscription_id: null,
    currency: 'usd',
    subtotal_amount: 100,
    net_amount: 100,
    tax_amount: 0,
    total_amount: 100,
    discount_amount: 0,
    refunded_amount: 0,
  }
  const orderPath = 'https://sandbox-api.polar.sh/v1/orders/' + order.id
  const options = { ...mask, days: 7, link: randomUUID(), version: 0, revision: 2, id: project }
  const src = source()
  const rpc = {
    source: src,
    titles: { titles: ['Prepare the introduction', 'private@example.org', 'https://example.org'] },
    screen: { ok: true },
    list: { links: [], enabled: true, masked: true },
    read: { gone: true },
    ping: { gone: true },
    inspect: { enabled: true, workspace, busy: false, purchased: false },
    found: { items: [] },
    lease: { enabled: true, workspace, lease },
    created: { ok: true },
    release: { ok: true },
    apply: { paid: true },
  }
  const transport = async (url, options) => {
    const body = options.body ? JSON.parse(options.body) : null
    calls.push({ url, options, body })
    if (url === sb + '/auth/v1/user')
      return Response.json({ id: user, email: 'demo@example.invalid', email_confirmed_at: now })
    if (
      url === sb + '/rest/v1/rpc/tracker_report_v1' ||
      url === sb + '/rest/v1/rpc/tracker_report_order_v1'
    ) {
      if (body.op === 'publish') {
        const { report, seed, version, link } = body.body
        rpc.read = { report, version: version + 1 }
        rpc.list.links = [{ id: link, seed, version: version + 1 }]
        return Response.json(rpc.list.links[0])
      }
      if (body.op === 'apply' && !rpc.apply.ignored)
        rpc.inspect = { ...rpc.inspect, purchased: body.body.paid }
      const value = rpc[body.op]
      return value instanceof Response ? value : Response.json(value)
    }
    if (url.startsWith('https://sandbox-api.polar.sh/v1/orders/?'))
      return rpc.found instanceof Response ? rpc.found : Response.json(rpc.found)
    if (url === 'https://sandbox-api.polar.sh/v1/checkouts/' + checkout.id)
      return Response.json(checkout)
    if (url === orderPath) return Response.json(order)
    if (url === 'https://sandbox-api.polar.sh/v1/checkouts/') return Response.json(checkout)
    if (url === 'https://console.nace.ai/v1/systemone')
      return Response.json({
        usage: { input_tokens: 200 },
        answers: Object.fromEntries(
          Object.keys(body.questions).map((k) => [k, { type: 'noul', noul: 0.01 }]),
        ),
      })
    throw Error('unexpected request')
  }
  const send = (op, body, headers = {}, endpoint = 'reports') =>
    (endpoint === 'reports' ? reports : billing)(
      new Request(origin + '/api/' + endpoint + '/' + op, {
        method: 'POST',
        headers: {
          Origin: origin,
          Authorization: 'Bearer a.b.c',
          'Content-Type': 'application/json',
          ...headers,
        },
        body: typeof body === 'string' ? body : JSON.stringify(body),
      }),
      env,
      transport,
    )
  function notify(type = 'order.paid') {
    const payload = JSON.stringify({
      type,
      data: { id: order.id, product_id: env.POLAR_REDACTION, status: 'paid' },
    })
    const id = randomUUID(),
      date = new Date()
    return send(
      'webhook',
      payload,
      {
        'webhook-id': id,
        'webhook-timestamp': String(Math.floor(date.getTime() / 1000)),
        'webhook-signature': new Webhook(env.POLAR_WEBHOOK_SECRET).sign(id, date, payload),
      },
      'billing',
    )
  }
  return { env, options, project, rpc, src, send, calls, order, checkout, notify }
}
test('only the owner with a valid exact preview can publish, public access receives no owner token or source', async () => {
  const { send, options, calls, src, rpc, env } = setup()
  assert.equal((await send('preview', options, { Origin: 'https://example.com' })).status, 403)
  assert.equal((await send('preview', options, { Authorization: '' })).status, 401)
  assert.equal((await send('publish', { ...options, report: src })).status, 400)
  assert.equal((await send('read', { code: 'x' })).status, 404)
  assert.equal(calls.length, 0)
  const preview = await (await send('preview', options)).json()
  assert.doesNotMatch(JSON.stringify(preview), /canary/)
  const request = { ...options, preview: preview.preview, request: randomUUID() }
  assert.equal((await send('publish', { ...request, names: true })).status, 409)
  src.evidence++
  assert.equal((await send('publish', request)).status, 409)
  src.evidence--
  const result = await (await send('publish', request)).json()
  assert.equal(result.code.length, 64)
  assert(!('seed' in result))
  const list = await (await send('list', { id: options.id })).json()
  assert.equal(list.links[0].code, result.code)
  assert(!('seed' in list.links[0]))
  const reader = await send('read', { code: result.code })
  assert.match(reader.headers.get('Cache-Control'), /no-store/)
  assert.equal(reader.headers.get('Referrer-Policy'), 'no-referrer')
  assert(!calls.at(-1).options.headers.Authorization)
  assert.equal(
    calls.at(-1).body.body.digest,
    calls.find((c) => c.body?.op === 'publish').body.body.digest,
  )
  assert.notEqual(calls.at(-1).body.body.digest, result.code)
  assert.deepEqual((await reader.json()).report, preview.report)
  rpc.read = { gone: true }
  assert.equal((await send('read', { code: result.code })).status, 410)
  env.POLAR_ENV = 'live'
  assert.equal((await (await send('list', { id: options.id })).json()).enabled, false)
  assert.equal((await send('preview', { ...options, ...full })).status, 200)
})
test('Drex sees only selected eligible titles and no identifiers, unapproved or over-budget screens send nothing', async () => {
  const { send, options, calls, rpc } = setup()
  const args = {
    id: options.id,
    revision: 2,
    selected: [0, 1, 2],
    categories: ['work'],
    consent: 'selected-titles-to-nace',
  }
  assert.equal((await send('screen', { ...args, consent: false })).status, 400)
  assert.equal((await send('screen', { ...args, selected: [0, 0] })).status, 400)
  const reply = await (await send('screen', args)).json()
  assert.deepEqual(reply, { clear: [0], skipped: 2, requests: 1 })
  assert.equal(calls[1].body.op, 'screen')
  const call = calls.at(-1)
  assert.match(call.url, /console.nace.ai/)
  assert.match(call.options.body, /Prepare the introduction/)
  assert(!call.options.body.includes(args.id))
  assert.doesNotMatch(call.options.body, /private|example.org|selected-titles-to-nace/)
  rpc.screen = Response.json({ message: 'report_quota' }, { status: 400 })
  assert.equal((await send('screen', args)).status, 429)
  assert.equal(calls.filter((c) => c.url.includes('nace.ai')).length, 1)
  for (const title of [
    'password: cat',
    'person@example.org',
    'Call 5555555555',
    'See https://site.org',
    'secret key 1234',
  ])
    assert(!eligibleTitle(title))
  await assert.rejects(() =>
    screenTitles('test', ['1st task'], ['work'], async () =>
      Response.json({ usage: { input_tokens: 3 }, answers: {} }),
    ),
  )
})
test('one-off checkout ignores arbitrary prices and independent order events are re-read after signature verification', async () => {
  const { send, notify, project, order, calls, env, checkout } = setup()
  const buy = (data) => send('redaction', data, {}, 'billing')
  assert.equal((await buy({ id: project, amount: 1 })).status, 400)
  assert.equal((await buy({ id: project })).status, 200)
  const request = calls.find((c) => c.url.endsWith('/checkouts/')).body
  assert(!JSON.stringify(request).includes(project))
  assert.deepEqual(request.products, [env.POLAR_REDACTION])
  assert.equal(request.allow_discount_codes, false)
  assert.equal(request.allow_trial, false)
  assert.equal((await notify()).status, 200)
  assert.equal(calls.at(-1).body.body.paid, true)
  order.status = 'refunded'
  order.refunded_amount = 100
  await notify('order.refunded')
  assert.equal(calls.at(-1).body.body.paid, false)
  order.product.organization_id = randomUUID()
  assert.deepEqual(await (await notify()).json(), { ignored: true })
  checkout.amount = 400
  assert.equal((await buy({ id: project })).status, 502)
  env.POLAR_ENV = 'live'
  assert.equal((await buy({ id: project })).status, 404)
})

function stalledOrder() {
  const ctx = setup()
  const { checkout, order, rpc, send, project } = ctx
  checkout.status = 'succeeded'
  rpc.inspect = {
    ...rpc.inspect,
    busy: true,
    checkout: checkout.id,
    lease: checkout.metadata.report_lease,
  }
  rpc.lease = rpc.inspect
  rpc.found = { items: [{ id: order.id }] }
  return { ...ctx, check: () => send('redaction-state', { id: project }, {}, 'billing') }
}

test('a missing order-read grant blocks checkout before creating or reserving anything', async () => {
  const { send, rpc, project, calls } = setup()
  rpc.found = new Response(null, { status: 403 })
  const res = await send('redaction', { id: project }, {}, 'billing')
  assert.equal(res.status, 503)
  assert.equal((await res.json()).error, 'order_unavailable')
  assert(!calls.some((c) => c.body?.op === 'lease' || c.url.includes('/checkouts/')))
})

test('a delayed notification can be recovered only by matching the original order and checkout', async () => {
  const { check, calls, checkout, order, env } = stalledOrder()
  assert.deepEqual(await (await check()).json(), { state: 'paid' })
  const query = new URL(calls.find((c) => c.url.includes('orders/?')).url).searchParams
  assert.equal(query.get('checkout_id'), checkout.id)
  assert.equal(query.get('external_customer_id'), checkout.external_customer_id)
  assert.equal(query.get('product_id'), env.POLAR_REDACTION)
  const applied = calls.find((c) => c.body?.op === 'apply').body.body
  assert(
    applied.paid && applied.order === order.id && applied.lease === checkout.metadata.report_lease,
  )
  assert.deepEqual(await (await check()).json(), { state: 'paid' })
  assert.equal(calls.filter((c) => c.body?.op === 'apply').length, 1)
  assert(!calls.some((c) => c.body?.op === 'lease' || c.url.endsWith('/checkouts/')))
})

test('the fixed project price reconciles with tax included or added at checkout', async () => {
  // Polar Orders 2026-10 returns the listed subtotal even when it includes tax.
  for (const split of [
    { net_amount: 91, tax_amount: 9, total_amount: 100 },
    { net_amount: 100, tax_amount: 9, total_amount: 109 },
  ]) {
    const { check, order, calls, project, send } = stalledOrder()
    Object.assign(order, split)
    assert.deepEqual(await (await check()).json(), { state: 'paid' })
    const retry = await send('redaction', { id: project }, {}, 'billing')
    assert.equal(retry.status, 409)
    assert.deepEqual(await retry.json(), { purchased: true })
    assert.equal(calls.filter((c) => c.body?.op === 'apply').length, 1)
    assert(!calls.some((c) => c.url.endsWith('/checkouts/') || c.body?.op === 'lease'))
  }
})

test('webhook reconciliation accepts the same tax-inclusive order and revokes it on refund', async () => {
  const { notify, rpc, order } = setup()
  Object.assign(order, { net_amount: 91, tax_amount: 9, total_amount: 100 })
  assert.deepEqual(await (await notify()).json(), { ok: true })
  assert.equal(rpc.inspect.purchased, true)
  Object.assign(order, { status: 'refunded', paid: false, refunded_amount: 91, refunded_tax_amount: 9 })
  assert.deepEqual(await (await notify('order.refunded')).json(), { ok: true })
  assert.equal(rpc.inspect.purchased, false)
})

test('neither return nor webhook accepts inconsistent taxes, discounts or a different price', async () => {
  for (const split of [
    { subtotal_amount: 91 },
    { discount_amount: 1 },
    { net_amount: 90, tax_amount: 9 },
    { net_amount: 91, tax_amount: 9, total_amount: 109 },
    { net_amount: 99, tax_amount: 9, total_amount: 108 },
    { tax_amount: 10, total_amount: 100 },
    { tax_amount: -1, total_amount: 99 },
    { net_amount: 0, tax_amount: 100 },
    { net_amount: 90.5, tax_amount: 9.5 },
    { tax_amount: null },
    { total_amount: '100' },
    { tax_amount: 0, total_amount: undefined },
    { tax_amount: Number.MAX_SAFE_INTEGER, total_amount: Number.MAX_SAFE_INTEGER + 100 },
  ]) {
    const { check, notify, order, calls } = stalledOrder()
    Object.assign(order, split)
    assert.equal((await check()).status, 502)
    assert.deepEqual(await (await notify()).json(), { ignored: true })
    assert(!calls.some((c) => c.body?.op === 'apply'))
  }
})

test('the project check never grants access with a mismatched or unsettled order', async () => {
  for (const override of [
    { checkout_id: randomUUID() },
    { metadata: { report_lease: randomUUID() } },
    { id: randomUUID() },
    { net_amount: 10 },
    { product_id: randomUUID() },
    { subscription_id: randomUUID() },
    { status: 'pending', paid: false },
    { currency: 'eur' },
  ]) {
    const { order, check, calls } = stalledOrder()
    Object.assign(order, override)
    const res = await check()
    assert(res.status === 502 || (await res.json()).state === 'pending')
    assert(!calls.some((c) => ['lease', 'created', 'apply', 'release'].includes(c.body?.op)))
  }
  const { check, calls, order } = stalledOrder()
  order.customer.external_id = 'purrgress-sandbox-' + randomUUID()
  assert.equal((await check()).status, 502)
  assert(!calls.some((c) => c.body?.op === 'apply'))
})

test('check reports only state and keeps the current checkout until Polar closes it', async () => {
  const { checkout, check, calls, rpc, send, project } = stalledOrder()
  assert.equal(
    (await send('redaction-state', { id: project, order: randomUUID() }, {}, 'billing')).status,
    400,
  )
  rpc.inspect.enabled = false
  assert.equal((await check()).status, 403)
  rpc.inspect.enabled = true
  rpc.found = { items: [] }
  for (const [status, state] of [
    ['confirmed', 'pending'],
    ['succeeded', 'pending'],
    ['open', 'open'],
    ['expired', 'closed'],
  ]) {
    checkout.status = status
    assert.deepEqual(await (await check()).json(), { state })
  }
  assert.equal(calls.filter((c) => c.body?.op === 'release').length, 1)
  assert(!calls.some((c) => c.body?.op === 'apply' || c.url.endsWith('/checkouts/')))
})

test('a refund arriving before the receipt wins over a late success', async () => {
  const { check, order, rpc, calls } = stalledOrder()
  order.status = 'refunded'
  order.refunded_amount = 100
  assert.notEqual((await (await check()).json()).state, 'paid')
  assert.equal(calls.find((c) => c.body?.op === 'apply').body.body.paid, false)
  assert.equal(rpc.inspect.purchased, false)
})
