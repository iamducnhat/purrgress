import { accepts, featureLabels, followupLabels, journeyLabels } from '../lib/hosted/events.ts'
import { legacyTour } from '../lib/site-navigation.ts'
import { help } from './help.mjs'
import { reports } from './reports.mjs'
import { raw } from './body.mjs'
import { billing } from './billing.mjs'
import { suggestActions } from './action-suggestions.mjs'
import { handleMcp } from './mcp.mjs'
import { saveItem, selectionFor, catalogue } from './selection.mjs'
import { readSelection } from '../lib/changes.ts'

const headers = {
  'Cache-Control': 'no-store, private',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'Cross-Origin-Resource-Policy': 'same-origin',
}
const reply = (status, extra) => new Response(null, { status, headers: { ...headers, ...extra } })
const object = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)

async function body(request, maximum) {
  const bytes = await raw(request, maximum)
  try {
    const data = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
    if (object(data)) return data
  } catch {
    // Invalid input never goes into an error message or log.
  }
  throw 400
}

async function aggregate(db, data) {
  if (
    !Object.hasOwn(data, 'event') ||
    !Object.hasOwn(data, 'label') ||
    Object.keys(data).length !== 2 ||
    !accepts(data.event, data.label)
  )
    return reply(400)
  const extension =
    (data.event === 'plan_imported' && data.label === '1.2') ||
    (data.event === 'view_changed' && data.label === 'gantt') ||
    data.event === 'template_action' ||
    data.event === 'planning_action'
  const display =
    (data.event === 'plan_imported' && data.label === '1.3') ||
    (data.event === 'view_changed' && data.label === 'eisenhower')
  const table = Object.hasOwn(journeyLabels, data.event)
    ? 'journey_totals'
    : data.event === 'plan_imported' && data.label === '1.4'
    ? 'tracking_totals'
    : display
    ? 'display_totals'
    : extension
      ? 'capability_totals'
      : Object.hasOwn(featureLabels, data.event)
        ? 'feature_totals'
        : Object.hasOwn(followupLabels, data.event)
          ? 'followup_totals'
          : 'daily_totals'
  const result = await db
    .prepare(
      'INSERT INTO ' +
        table +
        "(day, event, label) VALUES(date('now'), ?, ?) " +
        'ON CONFLICT(day, event, label) DO UPDATE SET total = total + 1',
    )
    .bind(data.event, data.label)
    .run()
  return reply(result.success ? 204 : 503)
}

export function createWorker(materials, { billingProvider, actionModel } = {}) {
  return {
    async fetch(request, env, context) {
      const url = new URL(request.url)
      const path = url.pathname
      // Resolve old public tour links before rendering. Keep the roadmap working
      // and reuse the client allowlist so account tokens never ride a redirect.
      if (/^\/tour(?:\.html)?\/?$/.test(path) && ['GET', 'HEAD'].includes(request.method)) {
        const target = legacyTour(url)
        if (target) return new Response(null, { status: 301, headers: { ...headers, Location: target } })
      }
      if (path.startsWith('/api/reports/')) return reports(request,env)
      if (path.startsWith('/api/billing/')) return billing(request, env, billingProvider)
      if (path === '/favicon.ico' && (request.method === 'GET' || request.method === 'HEAD')) {
        return Response.redirect(new URL('/icon.svg', url), 308)
      }
      const mcp = path === '/mcp' || path === '/mcp/'
      const support = path === '/api/help'
      const events = path === '/api/events'
      const review = path === '/api/review'
      const selection = path === '/api/selection'
      const finder = path === '/api/action-suggestions'
      if (!support && !mcp && !events && !review && !selection && !finder) return env.ASSETS.fetch(request)
      const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
      if (!local && url.origin !== 'https://www.purrgress.app') return reply(404)
      if (request.method !== 'POST') return reply(405, { Allow: 'POST' })
      if (url.search) return reply(400)
      const origin = request.headers.get('Origin')
      if (origin !== url.origin && (!mcp || origin !== null)) return reply(403)
      if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('Content-Type') || ''))
        return reply(415)
      if (events && (request.headers.get('DNT') === '1' || request.headers.get('Sec-GPC') === '1'))
        return reply(204)
      // These service counters never receive a request body or any identifiers.
      const outcome = (tool, status) => {
        if (!context?.waitUntil || !env.METRICS) return
        const table = ['get_plan_schema', 'propose_project', 'validate_plan', 'review'].includes(
          tool,
        )
          ? 'service_totals'
          : ['get_display_options', 'suggest_display_settings'].includes(tool)
            ? 'display_totals'
            : 'capability_totals'
        context.waitUntil(
          Promise.resolve()
            .then(() =>
              env.METRICS.prepare(
                'INSERT INTO ' +
                  table +
                  "(day,event,label) VALUES(date('now'),?,?) ON CONFLICT(day,event,label) DO UPDATE SET total=total+1",
              )
                .bind(tool, status)
                .run(),
            )
            .catch(() => {}),
        )
      }
      try {
        // Only the native edge limiter gets this transient key. It is never
        // sent to the metrics database, draft store or application logs.
        const client = request.headers.get('CF-Connecting-IP') || 'local'
        const bucket = (finder ? 'finder:' : support ? 'help:' : mcp ? 'mcp:' : events ? 'count:' : 'review:') + client
        if (!(await env.REQUESTS.limit({ key: bucket })).success)
          return reply(429, { 'Retry-After': '60' })
        if (support) return await help(request,env,await body(request,8192),headers)
        if (finder) {
          const input = await body(request, 1536)
          return await suggestActions(request, env, input, headers, actionModel)
        }
        const data = await body(request, mcp ? 3 * 1024 * 1024 : selection ? 2 * 1024 * 1024 : 128)
        if (selection) {
          if (!(await env.PROPOSALS.limit({ key: client })).success)
            return reply(429, { 'Retry-After': '60' })
          let snapshot
          try {
            snapshot = readSelection(data)
          } catch {
            return reply(400)
          }
          const saved = await saveItem(env.PURRGRESS_DRAFTS, 'selection', snapshot)
          outcome('selection', 'ok')
          return Response.json(saved, { headers })
        }
        if (events) return await aggregate(env.METRICS, data)
        if (review) {
          if (
            Object.keys(data).length !== 1 ||
            typeof data.id !== 'string' ||
            !/^[A-Za-z0-9_-]{43}$/.test(data.id)
          )
            return reply(400)
          let envelope
          try {
            envelope = await env.PURRGRESS_DRAFTS.get(data.id, 'arrayBuffer')
          } catch {
            outcome('review', 'unavailable')
            return reply(503)
          }
          outcome('review', envelope ? 'ok' : 'unavailable')
          if (!envelope) return reply(404)
          return new Response(envelope, {
            headers: { ...headers, 'Content-Type': 'application/octet-stream' },
          })
        }

        const res = await handleMcp(request, data, {
          ...materials,
          origin: url.origin,
          drafts: env.PURRGRESS_DRAFTS,
          catalogue: (op, p) => catalogue(env, op, p),
          selection: (ticket) => selectionFor(env.PURRGRESS_DRAFTS, ticket),
          saveItem: (kind, item) => saveItem(env.PURRGRESS_DRAFTS, kind, item),
          outcome,
          allowDraft: async () => (await env.PROPOSALS.limit({ key: client })).success,
        })
        const safe = new Response(res.body, {
          status: res.status,
          headers: res.headers,
        })
        for (const [key, value] of Object.entries(headers)) safe.headers.set(key, value)
        return safe
      } catch (error) {
        return reply(error === 413 ? 413 : error === 400 ? 400 : 503)
      }
    },
  }
}
