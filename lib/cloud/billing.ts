import { database } from './client'

export type Tier = 'free' | 'pro' | 'team'
export type State = {
  enabled: boolean
  mode?: 'sandbox' | 'live'
  tier?: Tier
  customer?: boolean
  until?: string
  state?: string
  pending?: 'pro' | 'team' | 'processing'
  canSwitch?: boolean
  pendingUntil?: string
  cancelAtEnd?: boolean
  url?: string
}
export async function request(account: string, op: 'status' | 'portal' | 'checkout', tier?: Tier) {
  const db = await database()
  const {
    data: { session },
  } = await db.auth.getSession()
  if (!session || session.user.id !== account) throw new Error('session')
  const r = await fetch('/api/billing/' + op, {
    method: 'POST',
    cache: 'no-store',
    redirect: 'error',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + session.access_token,
    },
    body: JSON.stringify(tier ? { tier } : {}),
    signal: AbortSignal.timeout(15000),
  })
  if (!r.ok) throw new Error(r.status === 409 ? 'pending' : 'unavailable')
  return (await r.json()) as State
}

export async function availability(): Promise<State> {
  const response = await fetch('/api/billing/availability', {
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(8000),
  })
  if (!response.ok) throw new Error('unavailable')
  const data = await response.json()
  return { enabled: data.enabled === true }
}
