import { config } from './billing.mjs'

const day = 86_400_000
const iso = (ms) => new Date(ms).toISOString().slice(0, 10)
function requireValue(value) {
  if (!value) throw Error('Incomplete sales data')
}
function cents(value) {
  requireValue(Number.isSafeInteger(value) && value >= 0)
  return value
}

// Fail closed on changing page boundaries or a provider error. Do not present a
// partial page as a complete period. No response bodies leave this Worker.
async function scan(kind, env, cfg, transport, signal, reduce) {
  const url = new URL('/v1/' + kind + '/', cfg.base)
  url.searchParams.set('organization_id', env.POLAR_ORG)
  url.searchParams.set('limit', '100')
  const seen = new Set()
  let count
  for (let page = 1; page <= 6; page++) {
    url.searchParams.set('page', String(page))
    const response = await transport(url.href, {
      redirect: 'manual',
      signal,
      headers: {
        Accept: 'application/json',
        Authorization: 'Bearer ' + env.POLAR_ACCESS_TOKEN,
        'Polar-Version': '2026-10',
      },
    })
    requireValue(response.ok)
    const { items, pagination } = await response.json()
    const n = pagination.total_count
    requireValue(
      Number.isSafeInteger(n) && n >= 0 && n <= 600 && Array.isArray(items) && items.length <= 100,
    )
    requireValue(count === undefined || count === n)
    count = n
    for (const item of items) {
      requireValue(typeof item.id === 'string' && item.id && !seen.has(item.id))
      seen.add(item.id)
      const plan =
        item.product_id === cfg.product.pro
          ? 'pro'
          : item.product_id === cfg.product.team
            ? 'team'
            : null
      if (!plan) continue
      if (item.organization_id != null) requireValue(item.organization_id === env.POLAR_ORG)
      reduce(item, plan)
    }
    if (seen.size === n) return
    requireValue(items.length > 0 && seen.size < n && page < pagination.max_page)
  }
  throw Error('Too many pages')
}

// Invoked exclusively by a named service binding. Accept no caller-supplied
// path, filter or other input. Counts by creation cohort, in UTC, in USD cents.
export async function commerceSummary(env, transport = fetch, now = Date.now()) {
  const cfg = config(env)
  if (cfg?.mode !== 'live') return null
  const since = iso(now - 365 * day)
  const until = iso(now)
  const totals = () => ({ active: 0, ending: 0, overdue: 0, monthly: 0 })
  const current = { pro: totals(), team: totals() }
  const rows = new Map()
  const add = (entry, plan) => {
    const d = iso(Date.parse(entry.created_at))
    if (d < since || d > until) return
    const id = d + plan
    if (!rows.has(id))
      rows.set(id, {
        day: d,
        plan,
        open: 0,
        confirmed: 0,
        succeeded: 0,
        failed: 0,
        expired: 0,
        orders: 0,
        net: 0,
        refunded: 0,
        returns: 0,
      })
    return rows.get(id)
  }
  const signal = AbortSignal.timeout(7500)
  const read = (kind, reduce) => scan(kind, env, cfg, transport, signal, reduce)
  try {
    await Promise.all([
      read('orders', (item, plan) => {
        if (['draft', 'pending', 'void'].includes(item.status)) return
        requireValue(
          ['paid', 'refunded', 'partially_refunded'].includes(item.status) &&
            item.currency === 'usd',
        )
        const row = add(item, plan)
        if (!row) return
        row.orders++
        row.net += cents(item.net_amount)
        row.refunded += cents(item.refunded_amount)
        if (item.status !== 'paid') row.returns++
      }),
      read('subscriptions', (item, plan) => {
        const s = current[plan]
        if (item.status === 'active') {
          requireValue(
            item.recurring_interval === 'month' &&
              item.recurring_interval_count === 1 &&
              item.currency === 'usd' &&
              typeof item.cancel_at_period_end === 'boolean',
          )
          s.active++
          if (item.cancel_at_period_end) s.ending++
          else s.monthly += cents(item.amount)
        } else if (['past_due', 'unpaid'].includes(item.status)) s.overdue++
        else
          requireValue(
            [
              'paused',
              'incomplete',
              'incomplete_expired',
              'trialing',
              'trial_ended',
              'canceled',
            ].includes(item.status),
          )
      }),
      read('checkouts', (item, plan) => {
        requireValue(['open', 'confirmed', 'succeeded', 'failed', 'expired'].includes(item.status))
        const row = add(item, plan)
        if (row) row[item.status]++
      }),
    ])
    return {
      observed: new Date(now).toISOString(),
      since,
      until,
      current,
      daily: [...rows.values()].sort((a, b) => (a.day + a.plan).localeCompare(b.day + b.plan)),
    }
  } catch {
    return null
  }
}
