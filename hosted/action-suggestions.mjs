import { directActions, eligibleQuery } from '../lib/action-suggestions.ts'
import { goalRoutes } from '../lib/find-actions.ts'
import { model, endpoint } from './drex.mjs'

const known = new Set([...directActions, ...Object.keys(goalRoutes)])

// The installation provides the vocabulary and ranking, never the request
// or account. Only this gateway builds the outbound request.
export function actionQuestion(query, classifier) {
  if (!eligibleQuery(query)) throw Error('invalid_query')
  return { model, state: { query }, questions: classifier.questions }
}

export async function suggestActions(request, env, data, headers, classifier, transport = fetch) {
  const stop = (status) => new Response(null, { status, headers })
  const auth = request.headers.get('Authorization')
  if (!auth || auth.length > 8192 || !/^Bearer [A-Za-z0-9._-]+$/.test(auth)) return stop(401)
  if (
    !eligibleQuery(data.query) ||
    Object.keys(data).some((key) => key !== 'query' && key !== 'project') ||
    ('project' in data && (typeof data.project !== 'string' ||
      !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(data.project)))
  ) return stop(400)
  if (
    !classifier?.questions || typeof classifier.rank !== 'function' ||
    !env.DREX_REVIEW_KEY || !env.REPORTS_PROOF || env.REPORTS_PROOF.length < 32 ||
    !/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(env.SUPABASE_URL) ||
    !/^sb_publishable_[A-Za-z0-9_-]{24,90}$/.test(env.SUPABASE_PUBLIC_KEY)
  ) return stop(503)
  try {
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(5500)])
    // PostgREST authenticates the session. The RPC checks the current account
    // preference, subscription, project membership (when needed) and quotas.
    // No query, intent or board content goes to this counter.
    const authz = await transport(env.SUPABASE_URL + '/rest/v1/rpc/tracker_finder_v1', {
      method: 'POST', redirect: 'manual', signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: auth,
        apikey: env.SUPABASE_PUBLIC_KEY,
      },
      body: JSON.stringify({ proof: env.REPORTS_PROOF, project: data.project ?? null }),
    })
    if (!authz.ok) return stop([401, 403, 429].includes(authz.status) ? authz.status : 503)
    const grant = await authz.json()
    if (grant === 'limited') return stop(429)
    if (grant !== 'allowed') return stop(403)
    signal.throwIfAborted()
    const answer = await transport(endpoint, {
      method: 'POST', redirect: 'manual', signal,
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + env.DREX_REVIEW_KEY },
      body: JSON.stringify(actionQuestion(data.query, classifier)),
    })
    if (!answer.ok) return stop(503)
    const suggestions = classifier.rank(await answer.json())
    if (
      !Array.isArray(suggestions) || suggestions.length > 2 ||
      new Set(suggestions).size !== suggestions.length ||
      suggestions.some((id) => !known.has(id))
    ) return stop(503)
    return Response.json({ suggestions }, { headers })
  } catch {
    return stop(503)
  }
}
