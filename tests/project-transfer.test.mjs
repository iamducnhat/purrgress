import test from 'node:test'
import assert from 'node:assert/strict'
import { quickPlan } from '../lib/quick-plan.ts'
import {
  overrideKey,
  readLibrary,
  saveEntry,
  removeEntry,
  planAccountCopies,
} from '../lib/library.ts'
import { toAccount, toBrowser } from '../lib/project-transfer.ts'

function setup() {
  const disk = new Map()
  const storage = {
    getItem: (k) => disk.get(k) ?? null,
    setItem: (k, v) => disk.set(k, v),
    removeItem: (k) => disk.delete(k),
    key: (i) => Array.from(disk.keys())[i],
    get length() {
      return disk.size
    },
  }
  const { plan } = quickPlan(
    'vi',
    'Báo tường lớp 8A',
    'Chọn chủ đề\nXin ảnh của cả lớp\nViết lời mở đầu',
  )
  const initial = saveEntry(storage, { id: 'local', plan, revision: 0, updated: 0, sample: false })
  const update = structuredClone(initial)
  update.plan.tasks[0].status = 'done'
  const source = saveEntry(storage, update)
  const history = source.history
  assert.equal(history.length, 1)
  const remote = {
    id: 'shared',
    workspaceId: 'personal',
    role: 'owner',
    archived: false,
    revision: 1,
    plan: structuredClone(source.plan),
    history: structuredClone(history),
    person: null,
  }
  const intent = { mode: 'move', plan: source.plan, current: () => true }
  const up = {
    ...intent,
    workspace: 'personal',
    create: async (events) => ({ ...remote, history: events ?? [] }),
  }
  const receipt = { id: remote.id, moved: true, revision: 1, requestId: 'request' }
  const down = {
    ...intent,
    requestId: receipt.requestId,
    localId: 'new',
    latest: async () => remote,
    recorded: () => {},
    release: async () => receipt,
  }
  return { storage, disk, source, remote, up, down, receipt }
}

test('moving both ways keeps the current plan, progress and history across JSONB key order changes', async () => {
  const { storage, source, remote, up, down } = setup()
  remote.plan = Object.fromEntries(Object.entries(remote.plan).reverse())
  const result = await toAccount(storage, source, up)
  assert.deepEqual(result, { board: remote, retained: false })
  assert.equal(storage.length, 0)
  const saved = await toBrowser(storage, result.board, {
    ...down,
    release: async () => {
      assert.equal(storage.length, 1)
      assert.deepEqual(readLibrary(storage).entries[0].history, source.history)
      return down.release()
    },
  })
  assert.deepEqual(saved.history, source.history)
  assert.deepEqual(saved.plan, source.plan)
  assert.notEqual(saved.id, source.id)
  assert.equal(readLibrary(storage).entries[0].plan.tasks[0].status, 'done')
  assert.throws(() => saveEntry(storage, source), /stale/)
})

test('copying creates independent boards and keeps history only at the source', async () => {
  const { storage, source, up, remote, down } = setup()
  const { board } = await toAccount(storage, source, { ...up, mode: 'copy' })
  assert.deepEqual(board.history, [])
  const plan = planAccountCopies([remote], [source.plan.project.name]).get(remote.id)
  const next = await toBrowser(storage, remote, {
    ...down,
    mode: 'copy',
    plan,
    release: assert.fail,
  })
  assert.deepEqual(next.history, [])
  assert.equal(next.plan.project.name, source.plan.project.name + ' (2)')
  assert.equal(next.plan.project.name, next.plan.project.objective)
  next.plan.tasks[1].status = 'done'
  saveEntry(storage, next)
  assert.equal(readLibrary(storage).entries.length, 2)
  assert.deepEqual(
    readLibrary(storage).entries.find((e) => e.id === source.id),
    source,
  )
  assert.equal(remote.plan.tasks[1].status, 'todo')
})

test('a failed upload or a mismatched response cannot remove the browser original', async () => {
  for (const override of [
    { id: '' },
    { workspaceId: 'other' },
    { role: 'viewer' },
    { revision: 2 },
    { archived: true },
    { history: [] },
    { plan: {} },
    null,
  ]) {
    const { storage, source, up, remote } = setup()
    await assert.rejects(
      toAccount(storage, source, {
        ...up,
        create: async () => {
          if (!override) throw new Error('offline')
          return { ...remote, ...override }
        },
      }),
      /offline|transfer_mismatch/,
    )
    assert.deepEqual(readLibrary(storage).entries, [source])
  }
})

test('a tab cannot transfer a different draft, a sample or an old revision', async () => {
  const { storage, source, up, remote, down } = setup()
  const tampered = structuredClone(source.plan)
  tampered.tasks = []
  await assert.rejects(
    toAccount(storage, source, { ...up, plan: tampered, create: assert.fail }),
    /transfer_mismatch/,
  )
  await assert.rejects(
    toBrowser(storage, remote, { ...down, plan: tampered, release: assert.fail }),
    /transfer_mismatch/,
  )
  for (const change of [{ sample: true }, { revision: 0 }, { history: [] }]) {
    await assert.rejects(
      toAccount(storage, { ...source, ...change }, { ...up, create: assert.fail }),
      /browser_changed/,
    )
  }
  removeEntry(storage, source)
  await assert.rejects(
    toAccount(storage, source, { ...up, create: assert.fail }),
    /browser_changed/,
  )
})

test('a concurrent browser edit or failed removal keeps both projects', async () => {
  for (const race of ['edit', 'denied', 'silent']) {
    const { storage, source, up, remote } = setup()
    const result = await toAccount(storage, source, {
      ...up,
      create: async () => {
        if (race === 'edit') saveEntry(storage, source)
        if (race === 'denied')
          storage.removeItem = () => {
            throw Error('denied')
          }
        if (race === 'silent') storage.removeItem = () => {}
        return remote
      },
    })
    assert.equal(result.retained, true)
    assert.equal(readLibrary(storage).entries.length, 1)
    assert.equal(
      readLibrary(storage).entries[0].revision,
      source.revision + Number(race === 'edit'),
    )
  }
})

test('a session switch mid-transfer never removes the source', async () => {
  const { storage, source, up, remote, down } = setup()
  let live = true
  const current = () => live
  const switchAccount = async () => {
    live = false
    return remote
  }
  await assert.rejects(
    toAccount(storage, source, { ...up, create: switchAccount, current }),
    /stale/,
  )
  live = true
  await assert.rejects(
    toBrowser(storage, remote, { ...down, latest: switchAccount, release: assert.fail, current }),
    /stale/,
  )
  assert.deepEqual(readLibrary(storage).entries, [source])
})

test('never release a remote board on quota failure, readback mismatch, ID collision or lost local edit', async () => {
  for (const kind of ['quota', 'truncated', 'id', 'changed', 'missing']) {
    const { storage, disk, remote, down } = setup()
    if (kind === 'quota')
      storage.setItem = () => {
        throw new DOMException('full', 'QuotaExceededError')
      }
    if (kind === 'truncated')
      storage.setItem = (k, v) => disk.set(k, JSON.stringify({ ...JSON.parse(v), history: [] }))
    if (kind === 'id') down.localId = 'local'
    if (kind === 'changed') down.recorded = (entry) => saveEntry(storage, entry)
    if (kind === 'missing') down.recorded = (entry) => removeEntry(storage, entry)
    await assert.rejects(
      toBrowser(storage, remote, { ...down, release: assert.fail }),
      /browser_write|browser_changed/,
    )
  }
})

test('account access and revision are rechecked before writing a browser copy', async () => {
  const { storage, remote, down } = setup()
  for (const override of [
    { id: 'different' },
    { role: 'editor' },
    { workspaceId: 'other' },
    { archived: true },
    { revision: 3 },
    { history: [] },
    { plan: {} },
  ]) {
    await assert.rejects(
      toBrowser(storage, remote, {
        ...down,
        latest: async () => ({ ...remote, ...override }),
        release: assert.fail,
      }),
      /stale/,
    )
  }
  for (const change of [
    { role: 'viewer' },
    { role: 'editor' },
    { archived: true },
    { history: undefined },
  ]) {
    await assert.rejects(
      toBrowser(storage, { ...remote, ...change }, { ...down, release: assert.fail }),
      /move_blocked/,
    )
  }
  assert.equal(storage.length, 1)
})

test('retries after an uncertain result reuse the verified browser entry and the request', async () => {
  const { storage, remote, down, receipt } = setup()
  let saved
  const recorded = (entry) => {
    saved = entry
  }
  await assert.rejects(
    toBrowser(storage, remote, {
      ...down,
      recorded,
      release: async () => {
        throw Error('offline')
      },
    }),
    /offline/,
  )
  assert.equal(storage.length, 2)
  for (const override of [
    { id: 'wrong' },
    { moved: false },
    { revision: 0 },
    { requestId: 'wrong' },
  ]) {
    await assert.rejects(
      toBrowser(storage, remote, {
        ...down,
        latest: assert.fail,
        recorded: assert.fail,
        saved,
        release: async () => ({ ...receipt, ...override }),
      }),
      /unconfirmed/,
    )
  }
  const recovered = await toBrowser(storage, remote, {
    ...down,
    saved,
    latest: assert.fail,
    recorded: assert.fail,
  })
  assert.deepEqual(recovered, saved)
  assert.equal(storage.length, 2)
  removeEntry(storage, saved)
  await assert.rejects(
    toBrowser(storage, remote, { ...down, saved, release: assert.fail }),
    /browser_changed/,
  )
})

test('moving carries only my project view, copying starts independently', async () => {
  const { storage, source, up, down } = setup()
  const view = { theme: 'ginger-cat', mode: 'system', layout: { compactSidebar: true } }
  const raw = JSON.stringify(view)
  storage.setItem(overrideKey(source.id), raw)
  const create = async (history, settings) => ({ ...(await up.create(history)), view: settings })
  const copy = await toAccount(storage, source, { ...up, mode: 'copy', create })
  assert.equal(copy.board.view, undefined)
  assert.equal(storage.getItem(overrideKey(source.id)), raw)
  const moved = await toAccount(storage, source, { ...up, create })
  assert.deepEqual(moved.board.view, view)
  assert.equal(storage.getItem(overrideKey(source.id)), null)
  const saved = await toBrowser(storage, moved.board, {
    ...down,
    view,
    release: async () => {
      assert.equal(storage.getItem(overrideKey(down.localId)), raw)
      return down.release()
    },
  })
  assert.equal(storage.getItem(overrideKey(saved.id)), raw)
  assert.equal(Object.hasOwn(saved.plan, 'view'), false)
  removeEntry(storage, saved)
  assert.equal(storage.getItem(overrideKey(saved.id)), null)
})

test('the original survives if its view changes before the destination is confirmed', async () => {
  const { storage, source, up } = setup()
  const key = overrideKey(source.id)
  const old = { layout: { owner: 'hide' } }
  const updated = JSON.stringify({ layout: { owner: 'show' } })
  storage.setItem(key, JSON.stringify(old))
  await assert.rejects(toAccount(storage, source, up), /transfer_mismatch/)
  const result = await toAccount(storage, source, {
    ...up,
    create: async (events, view) => {
      storage.setItem(key, updated)
      return { ...(await up.create(events)), view }
    },
  })
  assert.equal(result.retained, true)
  assert.equal(storage.getItem(key), updated)
  assert.equal(readLibrary(storage).entries.length, 1)
})

test('unverified project overrides never authorize removing the server original', async () => {
  const { storage, remote, down } = setup()
  let released = false
  const release = async () => {
    released = true
    return down.release()
  }
  await assert.rejects(
    toBrowser(storage, remote, { ...down, release, view: { language: 'vi' } }),
    /transfer_mismatch/,
  )
  const view = { layout: { priority: 'show' } }
  await assert.rejects(
    toBrowser({ ...storage, setItem() {} }, remote, { ...down, view, release }),
    /browser_write/,
  )
  await assert.rejects(
    toBrowser(storage, remote, {
      ...down,
      view,
      release,
      recorded: (entry) => {
        storage.setItem(overrideKey(entry.id), '{}')
      },
    }),
    /browser_changed/,
  )
  assert.equal(released, false)
})
