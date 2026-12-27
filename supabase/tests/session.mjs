// Launched by stack.py exclusively against a fresh local Auth + REST pair.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { libraryOriginals } from '../../lib/originals.ts'
import workflow from '../../contracts/examples/workflow.json' with { type: 'json' }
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
    assert.deepEqual(board.history, [])
    assert.equal(Object.hasOwn((await rpc(owner, 'overview')).projects[0], 'history'), false)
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
    const saved = await rpc(owner, 'get', { id })
    assert.equal(saved.plan.tasks[1].status, 'done')
    assert.equal(Object.hasOwn(saved.plan, 'history'), false)
    assert.equal(saved.history.length, 1)
    assert.ok(Number.isSafeInteger(saved.history[0].at))
    assert.deepEqual(saved.history[0], {
      at: saved.history[0].at,
      id: 'sketch',
      kind: 'done',
      people: ['designer'],
    })
    assert.deepEqual((await rpc(guest, 'get', { id })).history, saved.history)
    await assert.rejects(mark(owner, 'sketch'), /stale/)
  },
)
await check('reader cannot write, removal works with the original JWT still alive', async () => {
  const { code } = await rpc(owner, 'invite', { id, email: emails[2], role: 'viewer' })
  const read = await rpc(viewer, 'join', { code })
  assert.equal(read.role, 'viewer')
  const recent = (await rpc(viewer, 'get', { id })).history
  assert.equal(recent.length, 1)
  assert.equal(recent[0].id, 'sketch')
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
const library = async (db, op, body = {}) => {
  const { data, error } = await db.rpc('purrgress_templates', { op, body })
  if (error) throw Error(error.message)
  return data
}
await check(
  'hub from a browser client: templates, drafts, link, discovery, use and editable star rating',
  async () => {
    const anonymous = newClient()
    const all = libraryOriginals('en')
    assert.equal((await library(anonymous, 'list', { scope: 'originals' })).items.length, 6)
    for (const [name, document] of Object.entries(all)) {
      const initial = { document, visibility: 'private', byline: 'Sample author' }
      const entry = await library(owner, 'save', initial)
      const id = entry.id
      const privateView = await library(owner, 'get', { id })
      assert.deepEqual(privateView.document, document, name)
      await assert.rejects(library(guest, 'get', { id }), /not_available/)
      await assert.rejects(library(anonymous, 'get', { id }), /not_available/)
      if (name === 'release-check') {
        const shared = { ...initial, id, visibility: 'link', revision: 1 }
        const link = await library(owner, 'save', shared)
        assert.equal(link.revision, 2)
        assert.equal((await library(anonymous, 'list')).items.length, 0)
        assert.deepEqual((await library(anonymous, 'get', { id })).document, document)
        await assert.rejects(library(owner, 'save', shared), /stale/)
        await library(owner, 'save', { ...shared, visibility: 'public', revision: 2 })
        assert.equal((await library(anonymous, 'list', { kind: 'bundle' })).items[0].id, id)
        const vote = { id, stars: 4, message: 'The parallel checks helped.', revision: 3 }
        await assert.rejects(library(guest, 'rate', vote), /use_first/)
        await library(guest, 'use', { id })
        await library(guest, 'rate', vote)
        await library(guest, 'rate', { ...vote, stars: 5 })
        const publicReview = await library(anonymous, 'get', { id })
        assert.equal(publicReview.reviews.length, 1)
        assert.deepEqual(publicReview.stars, [0, 0, 0, 0, 1])
        assert.ok(emails.every((email) => !JSON.stringify(publicReview).includes(email)))
        assert.equal((await library(guest, 'list', { scope: 'used' })).items[0].id, id)
        await library(guest, 'unrate', { id })
        assert.equal((await library(anonymous, 'get', { id })).reviews.length, 0)
        await library(owner, 'remove', { id, revision: 3 })
      } else await library(owner, 'remove', { id, revision: 1 })
      await assert.rejects(library(anonymous, 'get', { id }), /not_available/)
    }
  },
)
await check('move a personal workflow with slider history and recover the receipt via Auth and REST', async () => {
  const userId = (await owner.auth.getUser()).data.user.id
  const guestId = (await guest.auth.getUser()).data.user.id
  const history = [{
    at: Date.now() - 60000, id: 'sketch', kind: 'progress', people: [],
    range: { partId: 'screens', before: 1, after: 0, steps: 4 },
  }]
  const input = { userId, requestId: randomUUID(), workspaceId: over.personal, plan: workflow, history }
  const uploaded = await rpc(owner, 'move_from_browser', input)
  assert.deepEqual(uploaded.history, history)
  assert.equal((await rpc(owner, 'move_from_browser', input)).id, uploaded.id)
  const { id, revision, plan } = uploaded
  const ref = { userId, id, revision }
  assert.equal((await rpc(owner, 'move_check', ref)).blocker, null)
  const requestId = randomUUID()
  const release = { ...ref, requestId, plan, history }
  await assert.rejects(rpc(guest, 'move_to_browser', { ...release, userId: guestId }), /forbidden/)
  await assert.rejects(rpc(owner, 'move_to_browser', { ...release, history: [] }), /stale/)
  const confirmed = await rpc(owner, 'move_to_browser', release)
  assert.deepEqual(confirmed, { moved: true, id, revision, requestId })
  assert.deepEqual(await rpc(owner, 'move_to_browser', release), confirmed)
  assert.ok(!(await rpc(owner, 'overview')).projects.some((p) => p.id === id))
  await assert.rejects(rpc(owner, 'get', { id }), /forbidden/)
  await assert.rejects(rpc(owner, 'move_from_browser', input), /forbidden/)
})
await check('a mixed workflow round-trips and joins two branches through PostgREST', async () => {
  const entry = await rpc(owner, 'create', {
    plan: workflow,
    requestId: randomUUID(),
    workspaceId: over.personal,
  })
  assert.deepEqual(entry.plan, workflow)
  const advance = (subtaskId, value, revision) =>
    rpc(owner, 'advance', {
      id: entry.id,
      taskId: 'sketch',
      requestId: randomUUID(),
      revision,
      subtaskId,
      value,
    })
  await assert.rejects(advance('sign', 1, 1), /workflow_blocked/)
  const invite = await rpc(owner, 'invite', { id: entry.id, email: emails[2], role: 'viewer' })
  await rpc(viewer, 'join', { code: invite.code })
  await advance('screens', 1, 1)
  const second = await advance('screens', 2, 2)
  const fromViewer = await rpc(viewer, 'get', { id: entry.id })
  assert.equal(fromViewer.revision, 3)
  assert.deepEqual(fromViewer.history, second.history)
  assert.equal(fromViewer.history.length, 1)
  assert.deepEqual(fromViewer.history[0].range, { partId: 'screens', before: 0, after: 2, steps: 4 })
  assert.equal(fromViewer.plan.tasks[1].subtasks[0].value, 2)
  assert.equal(Object.hasOwn(fromViewer.plan, 'history'), false)
  const card = (await rpc(viewer, 'overview')).projects.find((p) => p.id === entry.id)
  assert.deepEqual(card.next.parts, { done: 0, total: 4, slider: { value: 2, steps: 4, unit: null } })
  await advance('screens', 4, 3)
  await advance('narrow', 1, 4)
  await assert.rejects(advance('sign', 1, 5), /workflow_blocked/)
  await advance('cases', 3, 5)
  const done = await advance('sign', 1, 6)
  assert.equal(done.plan.tasks[1].status, 'done')
  await assert.rejects(advance('narrow', 0, 7), /workflow_blocked/)
})
await check('connections require consent, show up in both inboxes and carry no email', async () => {
  await rpc(owner, 'profile', { displayName: 'Mai' })
  await rpc(outsider, 'profile', { displayName: 'An' })
  const { code } = await rpc(owner, 'contact_card', { action: 'issue', code: null })
  const preview = await rpc(outsider, 'inspect_code', { kind: 'connect', code })
  assert.deepEqual([preview.name, preview.state], ['Mai', 'new'])
  assert.ok(!JSON.stringify(preview).includes('@'))
  await rpc(outsider, 'request_connection', { code, name: preview.name })
  const { connections } = await rpc(owner, 'inbox')
  assert.equal(connections.length, 1)
  const request = connections[0]
  assert.equal(request.name, 'An')
  assert.equal(request.state, 'received')
  await assert.rejects(rpc(guest, 'respond_connection', { id: request.id, action: 'accept' }))
  await rpc(owner, 'respond_connection', { id: request.id, action: 'accept' })
  const confirmed = await rpc(outsider, 'inbox')
  assert.equal(confirmed.connections[0].state, 'connected')
  await rpc(outsider, 'respond_connection', { id: request.id, action: 'read' })
  assert.equal((await rpc(outsider, 'inbox')).connections.length, 0)
  await rpc(owner, 'contact_card', { action: 'disable', code })
  await assert.rejects(rpc(guest, 'inspect_code', { kind: 'connect', code }), /inactive_card/)
  const privateBoard = await rpc(outsider, 'create', {
    workspaceId: (await rpc(outsider, 'overview')).personal, plan: studio, requestId: randomUUID(),
  })
  const invite = await rpc(outsider, 'invite_contact', {
    id: privateBoard.id, role: 'viewer', contact: request.id,
  })
  assert.equal(invite.code, undefined)
  await assert.rejects(rpc(owner, 'get', { id: privateBoard.id }), /forbidden/)
  const note = (await rpc(owner, 'inbox')).invitations.find((i) => i.id === invite.id)
  assert.equal(note.sender, 'An')
  assert.equal(note.role, 'viewer')
  await assert.rejects(rpc(guest, 'accept', { invitation: invite.id }), /invalid_invitation/)
  await rpc(owner, 'accept', { invitation: invite.id })
  await rpc(owner, 'respond_connection', { id: request.id, action: 'remove' })
  assert.equal((await rpc(owner, 'get', { id: privateBoard.id })).role, 'viewer')
})
await check('two simultaneous QR claims can admit only one viewer', async () => {
  const project = await rpc(guest, 'create', {
    workspaceId: (await rpc(guest, 'overview')).personal, plan: studio, requestId: randomUUID(),
  })
  const { code } = await rpc(guest, 'invite_link', { id: project.id, role: 'viewer' })
  const applicants = [viewer, outsider]
  for (const db of applicants) {
    const info = await rpc(db, 'inspect_code', { kind: 'join', code })
    assert.equal(info.name, studio.project.name)
    assert.equal(info.linkOnly, true)
    assert.equal(info.plan, undefined)
    assert.equal(info.tasks, undefined)
    await assert.rejects(rpc(db, 'get', { id: project.id }), /forbidden/)
  }
  const results = await Promise.allSettled(applicants.map((db) =>
    rpc(db, 'join', { code, expectedName: studio.project.name, role: 'editor' }),
  ))
  const success = results.filter((r) => r.status === 'fulfilled')
  const failure = results.filter((r) => r.status === 'rejected')
  assert.equal(success.length, 1)
  assert.equal(success[0].value.role, 'viewer')
  assert.equal(failure.length, 1)
  assert.match(failure[0].reason.message, /invalid_invitation/)
  assert.equal((await rpc(guest, 'members', { id: project.id })).members.length, 2)
})
for (const db of [owner, guest, viewer, outsider]) assert.ifError((await db.auth.signOut()).error)
console.log('Local auth and database integration complete.')
