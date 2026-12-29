import type { State, Tier } from './billing'

// The browser's clock cannot authorize replacing a session. Only the
// authenticated status response knows which options the provider supports.
export function checkoutAction(status: State, tier: Exclude<Tier, 'free'>) {
  if (status.pending === 'processing') return 'processing'
  if (status.pending === tier) return 'resume'
  if (status.pending && !status.canSwitch) return 'legacy'
  return 'choose'
}

export function onCheckoutRestore(target: EventTarget, restore: () => void) {
  const show = (event: Event) => {
    if ((event as PageTransitionEvent).persisted) restore()
  }
  target.addEventListener('pageshow', show)
  return () => target.removeEventListener('pageshow', show)
}
