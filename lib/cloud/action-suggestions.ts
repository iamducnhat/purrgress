import { database } from './client'
import { directActions, type FinderAccess, type Suggestion } from '../action-suggestions'
import { goalRoutes } from '../find-actions'

const known = new Set<string>([...Object.keys(goalRoutes), ...directActions])

export async function getSuggestions(
  { account, project }: FinderAccess,
  query: string,
  signal: AbortSignal,
): Promise<Suggestion[] | 'limited' | 'unavailable'> {
  if (process.env.NEXT_PUBLIC_PURRGRESS_HOSTED !== '1') return 'unavailable'
  const db = await database()
  const { data: { session } } = await db.auth.getSession()
  if (!session || session.user.id !== account || signal.aborted) return 'unavailable'
  const response = await fetch('/api/action-suggestions', {
    method: 'POST',
    cache: 'no-store',
    redirect: 'error',
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + session.access_token,
    },
    signal,
    body: JSON.stringify({ query, project }),
  })
  if (response.status === 429) return 'limited'
  if (!response.ok) return 'unavailable'
  const ids = (await response.json())?.suggestions
  if (!Array.isArray(ids) || ids.length > 2 || ids.some((id) => !known.has(id)))
    return 'unavailable'
  return ids
}
