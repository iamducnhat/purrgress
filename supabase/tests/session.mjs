// Launched by stack.py exclusively against a fresh local Auth + REST pair.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import solo from '../../contracts/examples/solo.json' with { type: 'json' }
import { dispatch } from '../../lib/planning/dispatch.ts'
import { simulated } from './planner-simulator.mjs'
import studio from '../../contracts/examples/studio.json' with { type: 'json' }

const { NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: key } = process.env
assert.equal(url, 'http://127.0.0.1:4788')
assert.equal(key, 'sb_publishable_progress_tracker_disposable_integration_test')
const newClient = () =>
  createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
const owner = newClient()
const guest = newClient()
const viewer = newClient()
const outsider = newClient()
const emails = []
for (const [i, db] of [owner, guest, viewer, outsider].entries()) {
  const email = 'user-' + i + '-' + randomUUID() + '@example.com'
  emails.push(email)
  const password = randomUUID() + '-Qa1'
  const signup = await db.auth.signUp({ email, password })
  assert.ifError(signup.error)
  assert.equal(signup.data.session?.user.role, 'authenticated')
  assert.ifError((await db.auth.signOut()).error)
  const login = await db.auth.signInWithPassword({ email, password })
  assert.ifError(login.error)
  assert.equal(login.data.user.id, signup.data.user.id)
}
const rpc = async (db, op, body = {}) => {
  const result = await db.rpc('tracker_v1', { op, body })
  if (result.error) throw new Error(result.error.message)
  return result.data
}
const check = async (label, test) => {
  await test()
  console.log('PASS:', label)
}
const over = await rpc(owner, 'overview')
const create = { plan: studio, requestId: randomUUID(), workspaceId: over.personal }
const board = await rpc(owner, 'create', create)
const { id } = board
await check(
  'four independent Auth logins, authenticated PostgREST RPC and exact JSON round trip',
  async () => {
    assert.equal(board.role, 'owner')
    assert.deepEqual(board.plan, studio)
    assert.equal((await rpc(owner, 'create', create)).id, id)
  },
)
await check('missing JWT or unrelated account cannot read a private plan', async () => {
  await assert.rejects(rpc(newClient(), 'get', { id }))
  await assert.rejects(rpc(outsider, 'get', { id }), /forbidden/)
  assert.equal((await rpc(outsider, 'overview')).projects.length, 0)
})
const access = await rpc(owner, 'invite', {
  id,
  email: emails[1],
  person: 'designer',
  role: 'contributor',
})
await check('email-bound and single-use code', async () => {
  await assert.rejects(rpc(outsider, 'join', { code: access.code }), /invalid_invitation/)
  const shared = await rpc(guest, 'join', { code: access.code })
  assert.equal(shared.role, 'contributor')
  assert.equal(shared.person, 'designer')
  await assert.rejects(rpc(guest, 'join', { code: access.code }), /invalid_invitation/)
})
const mark = (db, taskId, revision = 1) =>
  rpc(db, 'status', { id, taskId, status: 'done', revision, requestId: randomUUID() })
await check(
  'server rejects blocked tasks, other assignees and whole-plan changes by contributors',
  async () => {
    await assert.rejects(mark(guest, 'build-booking'), /blocked/)
    await assert.rejects(mark(guest, 'test-booking'), /forbidden/)
    await assert.rejects(
      rpc(guest, 'save', { id, revision: 1, plan: studio, requestId: randomUUID() }),
      /forbidden/,
    )
  },
)
await check(
  'a committed task is visible from another session, stale plans cannot overwrite it',
  async () => {
    assert.equal((await mark(guest, 'sketch')).revision, 2)
    assert.equal((await rpc(owner, 'get', { id })).plan.tasks[1].status, 'done')
    await assert.rejects(mark(owner, 'sketch'), /stale/)
  },
)
await check('reader cannot write, removal works with the original JWT still alive', async () => {
  const { code } = await rpc(owner, 'invite', { id, email: emails[2], role: 'viewer' })
  const read = await rpc(viewer, 'join', { code })
  assert.equal(read.role, 'viewer')
  await assert.rejects(mark(viewer, 'build-booking', 2), /forbidden/)
  const list = await rpc(owner, 'members', { id })
  assert.equal(list.members.length, 3)
  await rpc(owner, 'remove', { id, userId: list.members.find((m) => m.role === 'viewer').userId })
  await assert.rejects(rpc(viewer, 'get', { id }), /forbidden/)
})
await check(
  'authenticated quota, proposal and replay protection via real REST, simulated model only',
  async () => {
    const env = process.env
    const operator = {
      origin: env.TRACKER_ORIGIN,
      supabase: url,
      publishable: key,
      capability: env.TRACKER_PLANNER_PROOF,
      apiKey: env.TRACKER_PLATFORM_OPENAI_KEY,
      model: env.TRACKER_PLATFORM_MODEL,
    }
    const session = (await owner.auth.getSession()).data.session
    const call = async (payload) => {
      const req = new Request(operator.origin + '/api/platform-plan', {
        method: 'POST',
        body: JSON.stringify(payload),
        headers: {
          origin: operator.origin,
          'Content-Type': 'application/json',
          'X-Tracker-Action': 'draft',
          authorization: 'Bearer ' + session.access_token,
        },
      })
      const res = await dispatch(req, operator, simulated)
      return res.json()
    }
    const payload = {
      requestId: randomUUID(),
      brief: { base: { ...solo, tasks: [] }, constraints: '', excerpts: '' },
    }
    assert.equal((await call({ status: true })).remaining, 2)
    const proposal = await call(payload)
    assert.equal(proposal.plan?.tasks.length, 2, proposal.error)
    assert.equal((await call(payload)).error, 'duplicate_request')
    assert.equal((await call({ status: true })).remaining, 1)
    assert.equal((await rpc(owner, 'overview')).projects.length, 1)
  },
)
for (const db of [owner, guest, viewer, outsider]) assert.ifError((await db.auth.signOut()).error)
console.log('Local auth and database integration complete.')
