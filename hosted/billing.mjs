import { Webhook } from 'standardwebhooks'

const origin = 'https://www.purrgress.app'
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
const actions = ['status', 'checkout', 'portal', 'redaction', 'webhook']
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
    redaction:uuid.test(env.POLAR_REDACTION)&&![env.POLAR_PRO,env.POLAR_TEAM].includes(env.POLAR_REDACTION)?env.POLAR_REDACTION:null,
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
  const purchase=(op,data)=>getJson(
    env.SUPABASE_URL+'/rest/v1/rpc/tracker_report_order_v1',sb,
    post({proof:env.BILLING_PROOF,op,body:{...data,mode:cfg.mode}})
  )
  const polar = (path, body) =>
    getJson(
      cfg.base + '/v1/' + path,
      { Authorization: 'Bearer ' + env.POLAR_ACCESS_TOKEN, 'Polar-Version': '2026-10' },
      body ? post(body) : {},
    )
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
    if (cfg.redaction && ['order.paid','order.refunded'].includes(event?.type)) {
      if(!uuid.test(event?.data?.id))return response(400)
      if (event.data.product_id && event.data.product_id!==cfg.redaction)return response(200,{ignored:true})
      // Only Polar can supply the latest payment, refund, product, customer
      // and checkout state. The checkout lease was bound to a project by SQL.
      const order=await polar('orders/'+event.data.id)
      const customer=order.customer?.external_id
      const workspace=typeof customer==='string'&&customer.startsWith(prefix(cfg))?customer.slice(prefix(cfg).length):''
      const lease=order.metadata?.report_lease
      if(order.id!==event.data.id||order.product_id!==cfg.redaction||
        order.product?.id!==cfg.redaction||order.product?.organization_id!==env.POLAR_ORG||
        order.customer?.organization_id!==env.POLAR_ORG||!uuid.test(workspace)||!uuid.test(lease)||
        !uuid.test(order.checkout_id)||order.subscription_id!=null||order.product?.is_recurring!==false||
        order.currency!=='usd'||order.subtotal_amount!==100||order.net_amount!==100||order.discount_amount!==0)
        return response(200,{ignored:true})
      const modified=order.modified_at||order.created_at
      const paid=order.status==='paid'&&order.paid===true&&order.refunded_amount===0
      const refunded=['refunded','partially_refunded','void'].includes(order.status)||order.refunded_amount>0
      if(!Number.isFinite(Date.parse(modified))||(!paid&&!refunded)||(event.type==='order.refunded'&&!refunded))throw 502
      const saved=await purchase('apply',{workspace,checkout:order.checkout_id,lease,order:order.id,event:id,paid,modified})
      return response(200,{ok:true,...(saved.ignored&&{ignored:true})})
    }
    if (!/^subscription\.[a-z_]+$/.test(event?.type)) return response(200, { ignored: true })
    const subscription = event?.data?.id
    if (!uuid.test(subscription)) return response(400)
    // The signed event is a wake-up signal. Re-read current state so a delayed
    // cancellation, stale copy or user-supplied checkout field can't set a tier.
    const sub = await polar('subscriptions/' + subscription)
    const customer = sub.customer?.external_id
    const workspace =
      typeof customer === 'string' && customer.startsWith(prefix(cfg))
        ? customer.slice(prefix(cfg).length)
        : ''
    const tier = Object.keys(cfg.product).find((key) => cfg.product[key] === sub.product_id)
    if (
      !uuid.test(workspace) ||
      !tier ||
      sub.id !== subscription ||
      sub.customer.organization_id !== env.POLAR_ORG ||
      sub.product?.organization_id !== env.POLAR_ORG ||
      sub.product?.id !== sub.product_id ||
      sub.currency !== 'usd' ||
      sub.amount !== prices[tier] ||
      sub.recurring_interval !== 'month' ||
      sub.recurring_interval_count !== 1
    )
      return response(200, { ignored: true })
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
  const project=action==='redaction'
  if(project&&(!cfg.redaction||!env.REPORTS_PROOF||!env.DREX_REVIEW_KEY))return response(404)
  if (
    Object.keys(args).length !== (buy||project ? 1 : 0) ||
    (project&& (typeof args.id!=='string'||!uuid.test(args.id))) ||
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
  if(project){
    const id=args.id
    const info=await purchase('lease',{actor,id})
    if(!info.enabled)return response(403)
    if(info.purchased)return response(409,{purchased:true})
    if(!uuid.test(info.workspace)||!uuid.test(info.lease))throw 502
    const external_customer_id=prefix(cfg)+info.workspace
    const return_url=origin+'/?reportPayment=return'
    if(info.busy&&!uuid.test(info.checkout))return response(409,{pending:true})
    const checkout=info.busy?await polar('checkouts/'+info.checkout):await polar('checkouts/',{
      products:[cfg.redaction],external_customer_id,customer_email:user.email,
      metadata:{report_lease:info.lease},
      allow_discount_codes:false,allow_trial:false,success_url:return_url,return_url
    })
    if(!uuid.test(checkout.id)||checkout.external_customer_id!==external_customer_id||
      checkout.metadata?.report_lease!==info.lease||checkout.product_id!==cfg.redaction||
      checkout.currency!=='usd'||checkout.amount!==100||!Number.isFinite(Date.parse(checkout.expires_at)))throw 502
    if(info.busy&&['expired','failed'].includes(checkout.status)){
      await purchase('release',{actor,id,checkout:info.checkout})
      return response(409,{pending:true})
    }
    if(checkout.status!=='open')return response(409,{pending:true})
    if(!info.busy){
      const saved=await purchase('created',{actor,id,lease:info.lease,checkout:checkout.id,expires:checkout.expires_at})
      if(!saved.ok)throw 502
    }
    return trustedLink(cfg,checkout.url)
  }
  const info = await control(buy ? 'lease' : 'status', {
    actor,
    ...(buy ? { tier: args.tier } : {}),
  })
  if (!info.enabled || !uuid.test(info.workspace))
    return response(buy || action === 'portal' ? 403 : 200, { enabled: false })
  if (action === 'status') {
    const { tier, customer, state, until, cancelAtEnd } = info
    return response(200, {
      enabled: true,
      mode: cfg.mode,
      tier,
      customer,
      state,
      until,
      cancelAtEnd,
    })
  }
  const external_customer_id = prefix(cfg) + info.workspace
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
    if (existing.external_customer_id !== external_customer_id) throw 502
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
  if (
    !uuid.test(checkout.id) ||
    checkout.external_customer_id !== external_customer_id ||
    !Number.isFinite(Date.parse(checkout.expires_at))
  )
    throw 502
  await control('created', {
    actor,
    lease: info.lease,
    checkout: checkout.id,
    expires: checkout.expires_at,
  })
  return trustedLink(cfg, checkout.url)
}

export async function billing(request, env, transport = fetch) {
  const url = new URL(request.url)
  const action = url.pathname.slice('/api/billing/'.length)
  if (url.origin !== origin || !actions.includes(action) || url.search) return response(404)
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
