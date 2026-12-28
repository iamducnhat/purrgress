// Only for the disposable local sandbox. No external Auth, mail, payment or model.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import solo from '../../contracts/examples/solo.json' with { type: 'json' }

assert.equal(process.env.TRACKER_DISPOSABLE, '1')
const client = () =>
  createClient('http://127.0.0.1:4792', 'sb_publishable_progress_tracker_local_sandbox', {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
const [owner, reader, extra] = [client(), client(), client()]
const identity = [randomUUID(), randomUUID(), randomUUID()].map((id) => ({
  email: 'trial-' + id + '@example.com',
  password: randomUUID() + 'M2',
}))
const rpc = async (db, op, body = {}) => {
  const result = await db.rpc('tracker_v1', { op, body })
  if (result.error) throw Error(result.error.message)
  return result.data
}
const tier = async (db, name) => {
  const result = await db.rpc('tracker_sandbox_tier', { tier: name })
  if (result.error) throw Error(result.error.message)
  assert.equal(result.data.tier, name)
}
await assert.rejects(tier(client(), 'team'))
const blocked = await client().auth.signUp({
  email: 'demo-' + randomUUID() + '@example.org',
  password: randomUUID() + 'M2',
})
assert(blocked.error && !blocked.data.user)
for (const [i, db] of [owner, reader, extra].entries()) {
  assert.ifError((await db.auth.signUp(identity[i])).error)
  const { usage } = await rpc(db, 'overview')
  assert.equal(usage.projectLimit, 3)
  assert.equal(usage.seatLimit, 4)
  assert.equal(usage.regularSeats, 2)
}
const personal = (await rpc(owner, 'overview')).personal
const create = () =>
  rpc(owner, 'create', { requestId: randomUUID(), workspaceId: personal, plan: solo })
const { id } = await create()
const second = await create()
await create()
await assert.rejects(create(), /project_limit/)
const invite = async (i) =>
  (await rpc(owner, 'invite', { id, role: 'viewer', email: identity[i].email, person: null })).code
await rpc(reader, 'join', { code: await invite(1) })
const next = await invite(2)
await rpc(extra, 'join', { code: next })
assert.deepEqual((await rpc(owner,'overview')).usage.groupProjects, [id])
const secondInvite = async (i) =>
  (await rpc(owner, 'invite', { id:second.id, role:'viewer', email:identity[i].email })).code
await rpc(reader,'join',{code:await secondInvite(1)})
const pending = await secondInvite(2)
await assert.rejects(rpc(extra, 'join', { code: pending }), /group_limit/)
await tier(reader, 'team')
assert.equal((await rpc(reader, 'get', { id })).role, 'viewer')
assert.equal((await rpc(owner, 'overview')).usage.projectLimit, 3)
await assert.rejects(
  rpc(reader, 'save', { id, revision: 1, requestId: randomUUID(), plan: solo }),
  /forbidden/,
)
await tier(owner, 'pro')
await rpc(extra, 'join', { code: pending })
await create()
await tier(owner, 'free')
const ok = await rpc(owner, 'overview')
assert.deepEqual([ok.usage.projects, ok.usage.seats, ok.usage.groupProjects.length], [4, 3, 2])
assert.equal((await rpc(extra, 'get', { id })).role, 'viewer')
await assert.rejects(create(), /project_limit/)
await assert.rejects(tier(owner, 'invalid'), /invalid_tier/)
for (const db of [owner, reader, extra]) assert.ifError((await db.auth.signOut()).error)
console.log(
  'PASS: sandbox email scope, signed-in tier changes, server-side project and seat limits, role isolation, downgrade retention',
)
