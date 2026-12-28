import { Webhook } from 'standardwebhooks'

const origin = 'https://www.purrgress.app'
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
const actions = ['status', 'checkout', 'portal', 'webhook']
const prices = { pro: 400, team: 1000 }
const response = (status, body = {}) =>
  Response.json(body, {
    status,
    headers: {
      'Cache-Control': 'private, no-store',
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
      'Cross-Origin-Resource-Policy': 'same-origin',
    },
  })
export function config(env) {
  const mode = env.POLAR_ENV
  if (
    mode !== 'sandbox' &&
    !(mode === 'live' && env.POLAR_LIVE_APPROVED === 'owner-approved-after-verification')
  )
    return
  if (
    !env.POLAR_ACCESS_TOKEN ||
    !env.POLAR_WEBHOOK_SECRET ||
    !env.BILLING_PROOF ||
    !/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(env.SUPABASE_URL) ||
    !/^sb_publishable_[A-Za-z0-9_-]{24,90}$/.test(env.SUPABASE_PUBLIC_KEY) ||
    ![env.POLAR_ORG, env.POLAR_PRO, env.POLAR_TEAM].every((value) => uuid.test(value)) ||
    env.POLAR_PRO === env.POLAR_TEAM
  )
    return
  return {
    mode,
    base: mode === 'sandbox' ? 'https://sandbox-api.polar.sh' : 'https://api.polar.sh',
    portal: mode === 'sandbox' ? 'https://sandbox.polar.sh' : 'https://polar.sh',
    product: { pro: env.POLAR_PRO, team: env.POLAR_TEAM },
  }
}

export async function raw(request, limit) {
  if (!request.body || Number(request.headers.get('Content-Length')) > limit) throw 413
  const stream = request.body.getReader()
  const bytes = []
  let size = 0
  while (true) {
    const { done, value } = await stream.read()
    if (done) break
    size += value.byteLength
    if (size > limit) {
      void stream.cancel().catch(() => {})
      throw 413
    }
    bytes.push(value)
  }
  return new Uint8Array(await new Blob(bytes).arrayBuffer())
}

const prefix = (cfg) => 'purrgress-' + cfg.mode + '-'
const post = (data) => ({ method: 'POST', body: JSON.stringify(data) })
function trustedLink(config, value) {
  const url = new URL(value)
  if (url.origin !== config.portal || url.username || url.password) throw 502
  return response(200, { url: url.href })
}
async function route(request, env, action, cfg, transport) {
  const getJson = async (url, headers, opts = {}) => {
    const r = await transport(url, {
      headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...headers },
      // workerd requires a compatibility flag for "error". Never forward
      // credentials across a redirect. The non-2xx guard below rejects it.
      redirect: 'manual',
      signal: AbortSignal.timeout(6500),
      ...opts,
    })
    if (!r.ok) throw r.status === 401 && url.endsWith('/auth/v1/user') ? 401 : 502
    return r.json()
  }
  const sb = { apikey: env.SUPABASE_PUBLIC_KEY }
  const control = (op, data) =>
    getJson(
      env.SUPABASE_URL + '/rest/v1/rpc/tracker_billing_v1',
      sb,
      post({ proof: env.BILLING_PROOF, op, body: { ...data, mode: cfg.mode } }),
    )
  const polar = (path, body) =>
    getJson(
      cfg.base + '/v1/' + path,
      { Authorization: 'Bearer ' + env.POLAR_ACCESS_TOKEN, 'Polar-Version': '2026-10' },
      body ? post(body) : {},
    )
  const applySubscription = async (sub, subscription, id, expected) => {
    const customer = sub.customer?.external_id
    const workspace =
      typeof customer === 'string' && customer.startsWith(prefix(cfg))
        ? customer.slice(prefix(cfg).length)
        : ''
    const tier = Object.keys(cfg.product).find((key) => cfg.product[key] === sub.product_id)
    if (
      !uuid.test(workspace) ||
      !tier ||
      (expected && (workspace !== expected.workspace || tier !== expected.tier || sub.checkout_id !== expected.checkout)) ||
      sub.id !== subscription ||
      sub.customer.organization_id !== env.POLAR_ORG ||
      sub.product?.organization_id !== env.POLAR_ORG ||
      sub.product?.id !== sub.product_id ||
      sub.currency !== 'usd' ||
      sub.amount !== prices[tier] ||
      sub.recurring_interval !== 'month' ||
      sub.recurring_interval_count !== 1
    )
      return false
    const end = [sub.current_period_end, sub.ends_at, sub.ended_at]
      .filter(Boolean)
      .map((x) => Date.parse(x))
    const modified = sub.modified_at || sub.created_at
    if (
      !Number.isFinite(Date.parse(modified)) ||
      !end.every(Number.isFinite) ||
      (!end.length && ['active', 'trialing'].includes(sub.status))
    )
      throw 502
    await control('apply', {
      workspace,
      subscription,
      event: id,
      tier,
      state: sub.status,
      until: end.length ? new Date(Math.min(...end)).toISOString() : null,
      modified,
      cancelAtEnd: !!sub.cancel_at_period_end,
    })
    return true
  }
  // Check the exact plan, price and customer before returning any payment URL.
  const checkCheckout = (checkout, external, tier, expectedId) => {
    if (
      !uuid.test(checkout.id) ||
      (expectedId && checkout.id !== expectedId) ||
      checkout.external_customer_id !== external ||
      checkout.organization_id !== env.POLAR_ORG ||
      checkout.product_id !== cfg.product[tier] ||
      checkout.amount !== prices[tier] ||
      checkout.currency !== 'usd' ||
      checkout.discount_amount !== 0 ||
      checkout.allow_trial !== false ||
      checkout.allow_discount_codes !== false ||
      !Number.isFinite(Date.parse(checkout.expires_at))
    ) throw 502
  }
  if (action === 'webhook') {
    const bytes = await raw(request, 128 * 1024)
    const id = request.headers.get('webhook-id')
    if (!id || id.length > 160) return response(403)
    let event
    try {
      event = new Webhook(env.POLAR_WEBHOOK_SECRET).verify(
        bytes,
        Object.fromEntries(request.headers),
      )
    } catch {
      return response(403)
    }
    if (!/^subscription\.[a-z_]+$/.test(event?.type)) return response(200, { ignored: true })
    const subscription = event?.data?.id
    if (!uuid.test(subscription)) return response(400)
    // The signed event is a wake-up signal. Re-read current state so a delayed
    // cancellation, stale copy or user-supplied checkout field can't set a tier.
    const sub = await polar('subscriptions/' + subscription)
    const applied = await applySubscription(sub, subscription, id)
    if (!applied) return response(200, { ignored: true })
    return response(200, { ok: true })
  }
  const authorization = request.headers.get('authorization')
  if (
    !authorization ||
    authorization.length > 8192 ||
    !/^Bearer [A-Za-z0-9._-]+$/.test(authorization)
  )
    return response(401)
  const input = await raw(request, 180)
  let args
  try {
    args = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(input))
  } catch {
    return response(400)
  }
  if (!args || typeof args !== 'object' || Array.isArray(args)) return response(400)
  const buy = action === 'checkout'
  if (
    Object.keys(args).length !== (buy ? 1 : 0) ||
    (buy &&
      (typeof args.tier !== 'string' ||
        !Object.hasOwn(args, 'tier') ||
        !Object.hasOwn(prices, args.tier)))
  )
    return response(400)
  const user = await getJson(env.SUPABASE_URL + '/auth/v1/user', {
    ...sb,
    Authorization: authorization,
  })
  if (!uuid.test(user.id) || !user.email_confirmed_at || !user.email) return response(403)
  const actor = user.id
  let info = await control(buy ? 'lease' : 'status', {
    actor,
    ...(buy ? { tier: args.tier } : {}),
  })
  if (!info.enabled || !uuid.test(info.workspace))
    return response(buy || action === 'portal' ? 403 : 200, { enabled: false })
  const external_customer_id = prefix(cfg) + info.workspace
  if (action === 'status') {
    let pending
    if (info.checkout && info.tier === 'free') {
      if (!uuid.test(info.checkout) || !Object.hasOwn(prices, info.pendingTier)) throw 502
      const latest = await polar('checkouts/' + info.checkout)
      checkCheckout(latest, external_customer_id, info.pendingTier, info.checkout)
      if (['expired', 'failed'].includes(latest.status)) {
        await control('release', { actor, checkout: info.checkout })
      } else if (latest.status === 'open') {
        pending = info.pendingTier
      } else {
        pending = 'processing'
        // Confirmed means only that Pay was clicked. Recover a late delivery
        // only from a successful checkout AND the matching Polar subscription.
        if (latest.status === 'succeeded') {
          const params = new URLSearchParams({
            organization_id: env.POLAR_ORG,
            external_customer_id,
            limit: '20',
          })
          const list = await polar('subscriptions/?' + params)
          const match = list.items?.find((s) => s.checkout_id === info.checkout)
          if (match && uuid.test(match.id)) {
            const sub = await polar('subscriptions/' + match.id)
            const modified = sub.modified_at || sub.created_at
            const applied = await applySubscription(sub, match.id, 'recheck-' + match.id + '-' + modified, {
              workspace: info.workspace, tier: info.pendingTier, checkout: info.checkout,
            })
            if (applied) {
              info = await control('status', { actor })
              if (!info.enabled || external_customer_id !== prefix(cfg) + info.workspace) throw 502
              if (!info.checkout) pending = undefined
            }
          }
        }
      }
    }
    const { tier, customer, state, until, cancelAtEnd } = info
    return response(200, {
      enabled: true,
      mode: cfg.mode,
      tier,
      customer,
      state,
      until,
      cancelAtEnd,
      pending,
    })
  }
  const return_url = origin + '/?billing=return'
  if (action === 'portal') {
    if (!info.customer) return response(409)
    const session = await polar('customer-sessions/', { external_customer_id, return_url })
    return trustedLink(cfg, session.customer_portal_url)
  }
  if (info.manage) return response(409, { manage: true })
  if (info.busy) {
    if (!uuid.test(info.checkout)) return response(409, { pending: true })
    const existing = await polar('checkouts/' + info.checkout)
    if (!Object.hasOwn(prices, info.tier)) throw 502
    checkCheckout(existing, external_customer_id, info.tier, info.checkout)
    if (existing.status === 'open' && args.tier === info.tier) return trustedLink(cfg, existing.url)
    if (['expired', 'failed'].includes(existing.status))
      await control('release', { actor, checkout: info.checkout })
    return response(409, { pending: true })
  }
  if (!uuid.test(info.lease)) throw 502
  const checkout = await polar('checkouts/', {
    products: [cfg.product[args.tier]],
    external_customer_id,
    customer_email: user.email,
    allow_discount_codes: false,
    allow_trial: false,
    success_url: origin + '/?billing=return',
    return_url,
  })
  checkCheckout(checkout, external_customer_id, args.tier)
  if (checkout.status !== 'open') throw 502
  const link = trustedLink(cfg, checkout.url)
  await control('created', {
    actor,
    lease: info.lease,
    checkout: checkout.id,
    expires: checkout.expires_at,
  })
  return link
}

export async function billing(request, env, transport = fetch) {
  const url = new URL(request.url)
  const action = url.pathname.slice('/api/billing/'.length)
  if (url.origin !== origin || url.search) return response(404)
  // Pricing can tell guests when checkout is open. This never exposes a
  // tester, entitlement, product identifier or any private provider setting.
  if (action === 'availability')
    return request.method === 'GET' ? response(200, { enabled: config(env)?.mode === 'live' }) : response(405)
  if (!actions.includes(action)) return response(404)
  if (request.method !== 'POST') return response(405)
  if (action !== 'webhook' && request.headers.get('Origin') !== origin) return response(403)
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('Content-Type') || ''))
    return response(415)
  const cfg = config(env)
  if (!cfg) return response(action === 'status' ? 200 : 404, { enabled: false })
  try {
    const client = request.headers.get('CF-Connecting-IP') || 'local'
    if (!(await env.REQUESTS.limit({ key: 'billing:' + action + ':' + client })).success)
      return response(429)
    return await route(request, env, action, cfg, transport)
  } catch (error) {
    return response([401, 413, 502].includes(error) ? error : 503)
  }
}
