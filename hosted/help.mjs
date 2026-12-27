// The service binding has no method for listing messages or posting a reply.
// Only a user who opts in to identifying their account sends an access token.
const keys = (body, expected) =>
  Object.keys(body).length === expected.length && expected.every((key) => Object.hasOwn(body, key))
export async function help(request, env, body, headers, transport = fetch) {
  const fail = (status) => new Response(null, { status, headers })
  const ok = (value) => Response.json(value, { headers })
  if (!env.HELP) return fail(503)
  if (body.op === 'read') {
    if (
      !keys(body, ['op', 'token']) ||
      typeof body.token !== 'string' ||
      !/^[\w-]{43}$/.test(body.token) ||
      request.headers.has('Authorization')
    )
      return fail(400)
    const { error, id, topic, created, expires, answered, response } = await env.HELP.lookup(
      body.token,
    )
    if (error) return fail(error === 404 ? 404 : 503)
    return ok({ id, topic, created, expires, answered, response })
  }
  if (
    body.op !== 'create' ||
    !keys(body, ['op', 'topic', 'note', 'language', 'account']) ||
    !['data', 'account', 'report', 'billing', 'other'].includes(body.topic) ||
    !['en', 'vi'].includes(body.language) ||
    typeof body.note !== 'string' ||
    body.note.length > 1000 ||
    body.note.trim().length < 5 ||
    typeof body.account !== 'boolean'
  )
    return fail(400)
  if (!body.account && request.headers.has('Authorization')) return fail(400)
  const client = request.headers.get('CF-Connecting-IP') || 'local'
  if (!(await env.PROPOSALS.limit({ key: 'help:' + client })).success) return fail(429)
  let actor = null
  if (body.account) {
    const auth = request.headers.get('Authorization') || ''
    if (!/^Bearer [a-zA-Z0-9._-]{8,8184}$/.test(auth)) return fail(401)
    if (
      !/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(env.SUPABASE_URL) ||
      !/^sb_publishable_[A-Za-z0-9_-]{24,90}$/.test(env.SUPABASE_PUBLIC_KEY)
    )
      return fail(503)
    const res = await transport(env.SUPABASE_URL + '/auth/v1/user', {
      headers: { apikey: env.SUPABASE_PUBLIC_KEY, Authorization: auth },
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
    })
    if (!res.ok) return fail(res.status >= 500 ? 503 : 401)
    const who = await res.json()
    if (
      !who.email_confirmed_at ||
      typeof who.id !== 'string' ||
      !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(who.id)
    )
      return fail(401)
    actor = who.id
  }
  const { error, id, expires, token } = await env.HELP.create({
    topic: body.topic,
    language: body.language,
    note: body.note,
    actor,
  })
  if (error) return fail([400, 429].includes(error) ? error : 503)
  return ok({ id, expires, token })
}
