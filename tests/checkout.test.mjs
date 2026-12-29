import test from 'node:test'
import assert from 'node:assert/strict'
import { billingDestination, checkoutAction, onCheckoutRestore } from '../lib/cloud/checkout.ts'

test('upgrading an active Pro account goes to the portal without a checkout or a tier payload', () => {
  const pro = { enabled: true, tier: 'pro', customer: true, state: 'active' }
  assert.equal(checkoutAction(pro, 'team'), 'upgrade')
  assert.deepEqual(billingDestination(pro, 'team'), { op: 'portal' })
  assert.deepEqual(billingDestination(pro), { op: 'portal' })
  assert.equal(billingDestination(pro, 'pro'), undefined)
  for (const patch of [
    { enabled: false }, { tier: 'team' }, { cancelAtEnd: true }, { customer: false },
    { state: 'paused' }, { state: 'unpaid' }, { state: 'trialing' }, { state: 'past_due' },
    { state: 'incomplete' }, { state: undefined }, { pending: 'processing' },
    { tier: 'free', state: 'active' }, { tier: 'free', state: 'past_due' },
  ]) {
    for (const choice of ['pro', 'team'])
      assert.equal(billingDestination({ ...pro, ...patch }, choice), undefined)
  }
})

test('Free buyers can go back and select either plan, including the one Polar now has selected', () => {
  const free = { enabled: true, tier: 'free' }
  assert.equal(checkoutAction(free, 'team'), 'choose')
  for (const [pending, other] of [['pro', 'team'], ['team', 'pro']]) {
    const open = { ...free, pending, canSwitch: true }
    assert.equal(checkoutAction(open, pending), 'resume')
    assert.equal(checkoutAction(open, other), 'choose')
    assert.deepEqual(billingDestination(open, other), { op: 'checkout', tier: other })
    assert.deepEqual(billingDestination(open, pending), { op: 'checkout', tier: pending })
    assert.equal(billingDestination({ ...open, pending: 'processing' }, other), undefined)
    assert.equal(checkoutAction({ ...open, pending: 'processing' }, other), 'processing')
    assert.equal(checkoutAction({ ...open, pending: 'processing' }, pending), 'processing')
  }
})

test('a legacy or older server response does not imply that a second checkout is safe', () => {
  for (const canSwitch of [false, undefined]) {
    const legacy = { enabled: true, pending: 'pro', pendingUntil: '2024-01-01T00:00:00Z', canSwitch }
    assert.equal(checkoutAction(legacy, 'pro'), 'resume')
    assert.equal(checkoutAction(legacy, 'team'), 'legacy')
    assert.equal(billingDestination(legacy, 'team'), undefined)
    assert.equal(checkoutAction({ ...legacy, pending: undefined }, 'team'), 'choose')
  }
})

test('restoring pricing from history clears the old redirect and refreshes exactly once without a purchase', () => {
  const source = new EventTarget()
  let refreshes = 0
  const stop = onCheckoutRestore(source, () => refreshes++)
  const restored = () => Object.assign(new Event('pageshow'), { persisted: true })
  source.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: false }))
  assert.equal(refreshes, 0)
  source.dispatchEvent(restored())
  assert.equal(refreshes, 1)
  stop()
  source.dispatchEvent(restored())
  assert.equal(refreshes, 1)
})
