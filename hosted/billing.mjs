export const billingOrigin = 'https://www.purrgress.app'
const actions = ['status', 'checkout', 'portal', 'webhook']
export const billingResponse = (status, body = {}) =>
  Response.json(body, {
    status,
    headers: {
      'Cache-Control': 'private, no-store',
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
      'Cross-Origin-Resource-Policy': 'same-origin',
    },
  })

// A deployment must explicitly supply a payment provider in server code.
export async function billing(request, env, provider, transport = fetch) {
  const url = new URL(request.url)
  const action = url.pathname.slice('/api/billing/'.length)
  if (url.origin !== billingOrigin || url.search) return billingResponse(404)
  // Pricing can tell guests when checkout is open. This never exposes a
  // tester, entitlement, product identifier or any private provider setting.
  if (action === 'availability') {
    if (request.method !== 'GET') return billingResponse(405)
    return billingResponse(200, { enabled: provider?.config(env)?.mode === 'live' })
  }
  if (!actions.includes(action)) return billingResponse(404)
  if (request.method !== 'POST') return billingResponse(405)
  if (action !== 'webhook' && request.headers.get('Origin') !== billingOrigin) return billingResponse(403)
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('Content-Type') || ''))
    return billingResponse(415)
  const cfg = provider?.config(env)
  if (!cfg) return billingResponse(action === 'status' ? 200 : 404, { enabled: false })
  try {
    const client = request.headers.get('CF-Connecting-IP') || 'local'
    if (!(await env.REQUESTS.limit({ key: 'billing:' + action + ':' + client })).success)
      return billingResponse(429)
    return await provider.route(request, env, action, cfg, transport)
  } catch (error) {
    return billingResponse([401, 413, 502].includes(error) ? error : 503)
  }
}
