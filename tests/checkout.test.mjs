import test from 'node:test'
import assert from 'node:assert/strict'
import { checkoutAction, onCheckoutRestore } from '../lib/cloud/checkout.ts'

test('Free buyers can go back and select either plan, including the one Polar now has selected', () => {
  const free = { enabled: true, tier: 'free' }
  assert.equal(checkoutAction(free, 'team'), 'choose')
  for (const [pending, other] of [['pro', 'team'], ['team', 'pro']]) {
    const open = { ...free, pending, canSwitch: true }
    assert.equal(checkoutAction(open, pending), 'resume')
    assert.equal(checkoutAction(open, other), 'choose')
    assert.equal(checkoutAction({ ...open, pending: 'processing' }, other), 'processing')
    assert.equal(checkoutAction({ ...open, pending: 'processing' }, pending), 'processing')
  }
})

test('a legacy or older server response does not imply that a second checkout is safe', () => {
  for (const canSwitch of [false, undefined]) {
    const legacy = { enabled: true, pending: 'pro', pendingUntil: '2024-01-01T00:00:00Z', canSwitch }
    assert.equal(checkoutAction(legacy, 'pro'), 'resume')
    assert.equal(checkoutAction(legacy, 'team'), 'legacy')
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
