import type { SharedBoard } from './cloud/client.ts'
import type { ProjectPlan } from './types.ts'
import { readLocalOverride, saveLocalOverride, type Personal } from './preferences.ts'
import {
  overrideKey,
  removeTransferred,
  snapshotMatches,
  storeTransfer,
  type Entry,
} from './library.ts'
import { keepHistory } from './task-history.ts'

export type TransferMode = 'move' | 'copy'
export type Blocker = 'shared' | 'comments' | 'not_owner' | 'archived'
export type MoveCheck = { id: string; revision: number; blocker: Blocker | null; view?: Personal }
export type Receipt = { id: string; revision: number; moved: boolean; requestId: string }

// Postgres jsonb can return keys in a different order from the browser.
// Array order (especially tasks, steps and history) must stay identical.
function ordered(_key: string, value: unknown) {
  if (value === null || Array.isArray(value) || typeof value !== 'object') return value
  return Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
}
export function sameData(a: unknown, b: unknown) {
  return JSON.stringify(a, ordered) === JSON.stringify(b, ordered)
}

// A collision may change the visible name, never any task or schedule.
function matchesSource(source: ProjectPlan, proposed: ProjectPlan) {
  if (source === proposed) return true
  const name = proposed.project.name
  const project = { ...source.project, name }
  if (project.objective === source.project.name) project.objective = name
  return sameData({ ...source, project }, proposed)
}

type Intent = {
  mode: TransferMode
  plan: ProjectPlan
  // This guard must still match after each server round trip.
  current: () => boolean
}
export async function toAccount(
  storage: Storage,
  source: Entry,
  intent: Intent & {
    workspace: string
    create: (
      history: Entry['history'],
      view?: Personal,
    ) => Promise<SharedBoard & { view?: Personal }>
  },
) {
  if (!matchesSource(source.plan, intent.plan)) throw new Error('transfer_mismatch')
  if (!intent.current() || source.sample || !snapshotMatches(storage, source))
    throw new Error('browser_changed')
  const moving = intent.mode === 'move'
  const history = moving ? keepHistory(source.history, source.plan) : undefined
  const key = overrideKey(source.id)
  const before = moving ? storage.getItem(key) : null
  const view = readLocalOverride(before)
  if (before !== null) {
    try {
      if (!sameData(JSON.parse(before), view)) throw Error('invalid')
    } catch {
      throw Error('transfer_mismatch')
    }
  }
  const board = await intent.create(history, Object.keys(view).length ? view : undefined)
  if (!intent.current()) throw new Error('stale')
  if (
    !board.id ||
    board.role !== 'owner' ||
    board.workspaceId !== intent.workspace ||
    board.archived ||
    board.revision !== 1 ||
    !sameData(board.plan, intent.plan) ||
    (moving && (!sameData(board.history, history) || !sameData(board.view ?? {}, view)))
  )
    throw new Error('transfer_mismatch')
  if (moving) {
    try {
      if (storage.getItem(key) !== before) return { board, retained: true }
      removeTransferred(storage, source)
    } catch {
      // A different tab may just have saved fresh work. Never remove that edit.
      return { board, retained: true }
    }
  }
  return { board, retained: false }
}

export async function toBrowser(
  storage: Storage,
  source: SharedBoard,
  intent: Intent & {
    requestId: string
    localId: string
    view?: Personal
    saved?: Entry
    latest: () => Promise<SharedBoard>
    recorded: (entry: Entry) => void
    release: () => Promise<Receipt>
  },
) {
  const moving = intent.mode === 'move'
  if (!intent.current()) throw new Error('stale')
  if (!matchesSource(source.plan, intent.plan)) throw new Error('transfer_mismatch')
  if (moving && (source.role !== 'owner' || source.archived || !Array.isArray(source.history)))
    throw new Error('move_blocked')
  const key = overrideKey(intent.localId)
  const view = moving ? (intent.view ?? {}) : {}
  if (!sameData(readLocalOverride(JSON.stringify(view)), view)) throw Error('transfer_mismatch')
  let saved = intent.saved
  // An interrupted request may already have committed. Reuse the exact
  // verified local entry and receipt key, even if the old URL is now gone.
  if (!saved) {
    const latest = await intent.latest()
    if (
      !intent.current() ||
      latest.id !== source.id ||
      latest.role !== source.role ||
      latest.workspaceId !== source.workspaceId ||
      latest.archived !== source.archived ||
      latest.revision !== source.revision ||
      !sameData(latest.plan, source.plan) ||
      (moving && !sameData(latest.history, source.history))
    )
      throw new Error('stale')
    try {
      const existing = storage.getItem(key)
      // Retry a quota failure after the small settings write succeeded.
      if (existing !== null && !sameData(JSON.parse(existing), view)) throw Error('browser_write')
      if (Object.keys(view).length && saveLocalOverride(storage, key, existing, view) !== 'ok')
        throw Error('browser_write')
      saved = storeTransfer(storage, {
        id: intent.localId,
        updated: 0,
        revision: 0,
        plan: intent.plan,
        sample: false,
        history: moving ? keepHistory(source.history, source.plan) : [],
      })
    } catch {
      throw new Error('browser_write')
    }
    intent.recorded(saved)
  }
  if (
    !intent.current() ||
    saved.id !== intent.localId ||
    saved.sample ||
    !sameData(saved.plan, intent.plan) ||
    !snapshotMatches(storage, saved) ||
    (moving && !sameData(readLocalOverride(storage.getItem(key)), view)) ||
    (moving && !sameData(saved.history, source.history))
  )
    throw new Error('browser_changed')
  if (moving) {
    const receipt = await intent.release()
    if (
      !intent.current() ||
      receipt.id !== source.id ||
      receipt.moved !== true ||
      receipt.revision !== source.revision ||
      receipt.requestId !== intent.requestId
    )
      throw new Error('unconfirmed')
  }
  return saved
}
