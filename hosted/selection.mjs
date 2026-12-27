import { readSelection } from '../lib/changes.ts'
import { sealItem, openItem, reviewId } from '../lib/hosted/review.ts'
const ttl = 7200
export async function saveItem(drafts, kind, item) {
  const expiresAt = Date.now() + ttl * 1000
  const { id, ticket, envelope } = await sealItem(kind, item, expiresAt)
  await drafts.put(id, envelope, { expirationTtl: ttl })
  return { ticket, expiresAt: new Date(expiresAt).toISOString() }
}
export async function selectionFor(drafts, ticket) {
  const envelope = await drafts.get(await reviewId(ticket), 'arrayBuffer')
  if (!envelope) throw Error('selection_unavailable')
  return readSelection(await openItem('selection', ticket, envelope))
}
export async function catalogue(env, op, body, transport = fetch) {
  if (!['list', 'get'].includes(op) || (op === 'list' && body.scope !== 'public'))
    throw Error('outside_catalogue')
  const url = env.SUPABASE_URL
  if (!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url) || !env.SUPABASE_PUBLIC_KEY)
    throw Error('offline')
  const response = await transport(url + '/rest/v1/rpc/purrgress_templates', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: env.SUPABASE_PUBLIC_KEY },
    body: JSON.stringify({ op, body }),
    signal: AbortSignal.timeout(7500),
    // workerd supports manual redirect handling for our compatibility date.
    // Reject the 3xx below, without relaying the catalogue key anywhere.
    redirect: 'manual',
  })
  if (!response.ok) throw Error('not_available')
  const result = await response.json()
  if (op === 'get' && (!['public', 'link'].includes(result.visibility) || result.held))
    throw Error('not_available')
  return result
}
