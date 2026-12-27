import { makeReport, validReportCode } from '../lib/reports.ts'
import { eligibleTitle, screenTitles, redactionClasses, maxTitles } from './drex.mjs'
import { config, raw } from './billing.mjs'

const origin = 'https://www.purrgress.app'
const id = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/
const actions = ['read', 'ping', 'list', 'screen', 'preview', 'publish', 'revoke']
const errors = {
  forbidden: 403,
  stale: 409,
  payment_required: 402,
  report_quota: 429,
  report_limit: 409,
  report_size: 413,
  invalid_request: 400,
}
const encode = new TextEncoder()
const hex = (bytes) =>
  Array.from(new Uint8Array(bytes), (n) => n.toString(16).padStart(2, '0')).join('')
const hash = async (value) => hex(await crypto.subtle.digest('SHA-256', encode.encode(value)))
const answer = (status, body = {}) =>
  Response.json(body, {
    status,
    headers: {
      'Cache-Control': 'private, no-store, max-age=0',
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
      'Cross-Origin-Resource-Policy': 'same-origin',
      'X-Robots-Tag': 'noindex, nofollow, noarchive',
    },
  })
function valid(obj, keys) {
  return (
    obj &&
    typeof obj === 'object' &&
    !Array.isArray(obj) &&
    Object.keys(obj).length === keys.length &&
    keys.every((k) => Object.hasOwn(obj, k))
  )
}
const uuid = (s) => typeof s === 'string' && id.test(s)
const number = (n) => Number.isSafeInteger(n) && n > 0
async function linkCode(secret, seed) {
  if (!uuid(seed)) throw 502
  const key = await crypto.subtle.importKey(
    'raw',
    encode.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  return hex(
    await crypto.subtle.sign('HMAC', key, encode.encode('purrgress-report-url-v1/' + seed)),
  )
}
function serve(env, auth, transport) {
  const cfg = config(env)
  const mode = cfg?.mode ?? 'off'
  if (
    !env.REPORTS_PROOF ||
    env.REPORTS_PROOF.length < 32 ||
    !/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(env.SUPABASE_URL) ||
    !/^sb_publishable_[A-Za-z0-9_-]{24,90}$/.test(env.SUPABASE_PUBLIC_KEY)
  )
    throw 503
  const send = async (op, body) => {
    const reply = await transport(env.SUPABASE_URL + '/rest/v1/rpc/tracker_report_v1', {
      method: 'POST',
      redirect: 'manual',
      signal: AbortSignal.timeout(12500),
      headers: {
        apikey: env.SUPABASE_PUBLIC_KEY,
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...(auth && { Authorization: auth }),
      },
      body: JSON.stringify({ op, proof: env.REPORTS_PROOF, body: auth ? { ...body, mode } : body }),
    })
    if (!reply.ok) {
      if (reply.status === 401 || reply.status === 403) throw reply.status
      const code = (await reply.json().catch(() => null))?.message
      if (Object.hasOwn(errors, code)) throw code
      throw 502
    }
    return reply.json()
  }
  return { send, cfg }
}

export async function reports(request, env, transport = fetch) {
  const url = new URL(request.url)
  const action = url.pathname.slice('/api/reports/'.length)
  const reading = action === 'read' || action === 'ping'
  if (url.origin !== origin || url.search || !actions.includes(action)) return answer(404)
  if (request.method !== 'POST') return answer(405)
  if (request.headers.get('Origin') !== origin) return answer(403)
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('Content-Type') || ''))
    return answer(415)
  const auth = reading ? null : request.headers.get('Authorization')
  if (!reading && (!auth || auth.length > 8192 || !/^Bearer [A-Za-z0-9._-]+$/.test(auth)))
    return answer(401)
  try {
    const client = request.headers.get('CF-Connecting-IP') || 'local'
    if (!(await env.REQUESTS.limit({ key: 'reports:' + action + ':' + client })).success)
      return answer(429)
    const bytes = await raw(request, reading ? 128 : 16384)
    let data
    try {
      data = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
    } catch {
      return answer(400)
    }
    const { send, cfg } = serve(env, auth, transport)
    if (reading) {
      if (!valid(data, ['code']) || typeof data.code !== 'string' || !validReportCode(data.code))
        return answer(404)
      const result = await send(action, { digest: await hash(data.code) })
      return result.gone ? answer(410) : answer(200, result)
    }
    if (!uuid(data?.id)) return answer(400)
    const { id, revision, link, version, days } = data
    if (action === 'list') {
      if (!valid(data, ['id'])) return answer(400)
      const status = await send('list', { id })
      const links = await Promise.all(
        status.links.map(async ({ seed, ...item }) => ({
          ...item,
          ...(!item.paused && { code: await linkCode(env.REPORTS_PROOF, seed) }),
        })),
      )
      return answer(200, {
        ...status,
        links,
        enabled: !!(status.enabled && cfg?.redaction),
        ai: !!(status.masked && env.DREX_REVIEW_KEY),
      })
    }
    if (action === 'revoke') {
      if (!valid(data, ['id', 'link', 'version']) || !uuid(link) || !number(version))
        return answer(400)
      return answer(200, await send(action, { id, link, version }))
    }
    if (!number(revision)) return answer(400)
    if (action === 'screen') {
      const { selected, categories } = data
      if (
        !valid(data, ['id', 'revision', 'selected', 'categories', 'consent']) ||
        data.consent !== 'selected-titles-to-nace' ||
        !Array.isArray(selected) ||
        selected.length < 1 ||
        selected.length > maxTitles ||
        selected.some((n) => !Number.isSafeInteger(n) || n < 0 || n >= 2000) ||
        new Set(selected).size !== selected.length ||
        !Array.isArray(categories) ||
        !categories.length ||
        categories.length > 3 ||
        new Set(categories).size !== categories.length ||
        categories.some((c) => !redactionClasses.includes(c))
      )
        return answer(400)
      if (!env.DREX_REVIEW_KEY) return answer(503)
      const { titles } = await send('titles', { id, revision })
      const allowed = selected.filter((i) => eligibleTitle(titles[i]))
      if (!allowed.length) return answer(200, { clear: [], skipped: selected.length, requests: 0 })
      await send('screen', { id, revision, units: Math.ceil(allowed.length / 12) })
      const suggestions = await screenTitles(
        env.DREX_REVIEW_KEY,
        allowed.map((i) => titles[i]),
        categories,
        transport,
      )
      return answer(200, {
        clear: allowed.filter((_, i) => suggestions.clear[i]),
        skipped: selected.length - allowed.length,
        requests: suggestions.requests,
      })
    }
    const publish = action === 'publish'
    const keys = ['id', 'revision', 'scope', 'proof', 'names', 'visible', 'days', 'link', 'version']
    if (
      !valid(data, publish ? [...keys, 'preview', 'request'] : keys) ||
      !['masked', 'full'].includes(data.scope) ||
      !uuid(link) ||
      !(number(version) || version === 0) ||
      ![1, 7, 30, 90].includes(days) ||
      (publish &&
        (!uuid(data.request) || typeof data.preview !== 'string' || !validReportCode(data.preview)))
    )
      return answer(400)
    const { scope } = data
    const source = await send('source', { id, revision, scope })
    let report
    try {
      report = makeReport(source, data)
    } catch {
      return answer(400)
    }
    const serialized = JSON.stringify(report)
    if (encode.encode(serialized).byteLength > 5200000) return answer(413, { error: 'report_size' })
    const preview = await hash(JSON.stringify([id, days, link, version, serialized]))
    if (!publish) return answer(200, { report, preview })
    if (preview !== data.preview) return answer(409, { error: 'stale' })
    // Only the fresh, server-computed snapshot goes into storage. A retry
    // recovers the DB's original seed, including when the response was lost.
    const seed = crypto.randomUUID()
    const digest = await hash(await linkCode(env.REPORTS_PROOF, seed))
    const result = await send('publish', {
      id,
      revision,
      scope,
      seed,
      digest,
      report,
      days,
      link,
      version,
      request: data.request,
    })
    return answer(200, {
      id: result.id,
      version: result.version,
      expires: result.expires,
      code: await linkCode(env.REPORTS_PROOF, result.seed),
    })
  } catch (err) {
    if (typeof err === 'string' && Object.hasOwn(errors, err))
      return answer(errors[err], { error: err })
    return answer([401, 403, 413, 502].includes(err) ? err : 503)
  }
}
