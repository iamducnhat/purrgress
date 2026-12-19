import { boundedJson } from './local-origin.ts'
import { requestBody, PlanningError } from './proposal.ts'
import { platformPayload, readResponse, applyPlatform, Clarification } from './platform.ts'

type Operator = {
  origin: string
  supabase: string
  publishable: string
  capability: string
  model: string
  apiKey: string
}
type Send = (url: string, params: RequestInit) => Promise<Response>

const json = (v: unknown, status = 200) =>
  Response.json(v, {
    status,
    headers: {
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
    },
  })

function validOrigin(value: string) {
  return (
    /^https:\/\/[a-z0-9.-]+(?::\d{1,5})?$/.test(value) ||
    /^http:\/\/(127\.0\.0\.1|localhost):\d{1,5}$/.test(value)
  )
}

export function platformEnabled(op: Operator) {
  return (
    validOrigin(op.origin) &&
    validOrigin(op.supabase) &&
    op.publishable.startsWith('sb_publishable_') &&
    /^[a-f0-9]{64}$/.test(op.capability) &&
    /^[\w.:-]{1,140}$/.test(op.model) &&
    /^sk-[\w-]{16,}$/.test(op.apiKey)
  )
}

const provider = 'https://api.openai.com/v1/responses'
const quotaErrors = [
  'ai_off',
  'unverified',
  'busy',
  'duplicate_request',
  'ai_limit',
  'ai_paused',
  'invalid_reservation',
]
const statusCodes: Record<string, number> = {
  ai_off: 404,
  unauthorized: 401,
  unverified: 403,
  busy: 429,
  duplicate_request: 409,
  ai_limit: 429,
  ai_paused: 429,
  unavailable: 503,
  cancelled: 408,
  timeout: 504,
  invalid_reservation: 409,
}

// No background retries. Only the server knows the planner proof, and the DB
// resolves the account from the original access token on every RPC.
export async function dispatch(request: Request, operator: Operator, send: Send = fetch) {
  if (!platformEnabled(operator)) return json({ error: 'ai_off' }, 404)
  const headers = request.headers
  if (
    request.method !== 'POST' ||
    headers.get('origin') !== operator.origin ||
    headers.get('x-tracker-action') !== 'draft' ||
    headers.get('content-type')?.split(';')[0] !== 'application/json' ||
    (headers.get('sec-fetch-site') && headers.get('sec-fetch-site') !== 'same-origin')
  )
    return json({ error: 'unauthorized' }, 403)
  const auth = headers.get('authorization') ?? ''
  if (!/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/.test(auth) || auth.length > 16384)
    return json({ error: 'unauthorized' }, 401)
  async function rpc(op: 'ai_info' | 'ai_claim' | 'ai_finish', body: Record<string, string> = {}) {
    const response = await send(operator.supabase + '/rest/v1/rpc/tracker_v1', {
      method: 'POST',
      redirect: 'error',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json', apikey: operator.publishable, Authorization: auth },
      body: JSON.stringify({ op, body: { ...body, proof: operator.capability } }),
      signal: AbortSignal.timeout(9000),
    })
    if (response.status === 401 || response.status === 403) throw new PlanningError('unauthorized')
    const data = await boundedJson(response, 16384)
    if (!data || typeof data !== 'object') throw new PlanningError('unavailable')
    const result = data as Record<string, unknown>
    if (!response.ok)
      throw new PlanningError(
        typeof result.message === 'string' && quotaErrors.includes(result.message)
          ? result.message
          : 'unavailable',
      )
    return result
  }
  try {
    const payload = await boundedJson(request, 48 * 1024)
    if (!payload || typeof payload !== 'object' || Array.isArray(payload))
      throw new PlanningError('invalid')
    const fields = Object.keys(payload)
    if ('status' in payload && payload.status === true && fields.length === 1) {
      const status = await rpc('ai_info')
      if (
        !Number.isSafeInteger(status.remaining) ||
        typeof status.busy !== 'boolean' ||
        typeof status.paused !== 'boolean'
      )
        throw new PlanningError('unavailable')
      return json({ remaining: status.remaining, busy: status.busy, paused: status.paused })
    }
    if (
      !('requestId' in payload) ||
      !('brief' in payload) ||
      fields.length !== 2 ||
      typeof payload.requestId !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(payload.requestId)
    )
      throw new PlanningError('invalid')
    const { requestId } = payload
    const brief = requestBody(payload.brief)
    const body = platformPayload(brief, operator.model)
    if (request.signal.aborted) throw new PlanningError('cancelled')
    const receipt = await rpc('ai_claim', { requestId })
    if (receipt.reserved !== true) throw new PlanningError('unavailable')
    let draft: ReturnType<typeof applyPlatform>
    try {
      if (request.signal.aborted) throw new PlanningError('cancelled')
      const response = await send(provider, {
        method: 'POST',
        cache: 'no-store',
        redirect: 'error',
        signal: AbortSignal.any([request.signal, AbortSignal.timeout(80000)]),
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + operator.apiKey },
        body: JSON.stringify(body),
      })
      if (!response.ok) {
        await response.body?.cancel()
        throw new PlanningError(response.status === 429 ? 'busy' : 'unavailable')
      }
      const result = readResponse(await boundedJson(response, 384 * 1024))
      draft = applyPlatform(brief, result)
      if (request.signal.aborted) throw new PlanningError('cancelled')
    } catch (error) {
      // Release failed requests even after a browser disconnect. A missed release
      // expires in SQL. A failed settlement is never retried as a new generation.
      await rpc('ai_finish', { requestId, outcome: 'failed' }).catch(() => null)
      throw error
    }
    const completion = await rpc('ai_finish', { requestId, outcome: 'succeeded' })
    if (completion.finished !== true) throw new PlanningError('unavailable')
    return json(draft)
  } catch (error) {
    if (error instanceof Clarification) return json({ error: 'clarify', question: error.question }, 422)
    const code =
      error instanceof PlanningError
        ? error.message
        : request.signal.aborted
          ? 'cancelled'
          : error instanceof Error && error.name === 'TimeoutError'
            ? 'timeout'
            : error instanceof SyntaxError
              ? 'invalid'
              : error instanceof Error && error.message === 'too_long'
                ? 'too_long'
                : 'unavailable'
    return json({ error: code }, statusCodes[code] ?? 422)
  }
}
