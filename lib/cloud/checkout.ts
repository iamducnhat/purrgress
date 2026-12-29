import type { State, Tier } from './billing'

export function hasSubscription(status: State) {
  return (
    status.tier === 'pro' ||
    status.tier === 'team' ||
    ['active', 'trialing', 'incomplete', 'paused', 'unpaid', 'past_due'].includes(
      status.state ?? '',
    )
  )
}

// The browser's clock cannot authorize replacing a session. Only the
// authenticated status response knows which options the provider supports.
export function checkoutAction(status: State, tier: Exclude<Tier, 'free'>) {
  if (status.pending === 'processing') return 'processing'
  if (hasSubscription(status)) {
    if (
      tier === 'team' &&
      status.enabled &&
      status.customer &&
      status.tier === 'pro' &&
      status.state === 'active' &&
      !status.cancelAtEnd &&
      !status.pending
    )
      return 'upgrade'
    return 'manage'
  }
  if (status.pending === tier) return 'resume'
  if (status.pending && !status.canSwitch) return 'legacy'
  return 'choose'
}

// An upgrade is a change to the existing subscription, never a new purchase.
// The customer picks and confirms the target plan in the hosted portal.
export function billingDestination(status: State, tier?: Exclude<Tier, 'free'>) {
  if (!status.enabled) return
  if (!tier) return status.customer ? { op: 'portal' as const } : undefined
  const action = checkoutAction(status, tier)
  if (action === 'upgrade') return { op: 'portal' as const }
  if (action === 'choose' || action === 'resume') return { op: 'checkout' as const, tier }
}

export function onCheckoutRestore(target: EventTarget, restore: () => void) {
  const show = (event: Event) => {
    if ((event as PageTransitionEvent).persisted) restore()
  }
  target.addEventListener('pageshow', show)
  return () => target.removeEventListener('pageshow', show)
}
