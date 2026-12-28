import type { ProjectPlan } from './types'
import { parseProjectPlanJson } from './plan-validation.ts'

import { keepHistory, recordTasks, type TaskEvent } from './task-history.ts'
import { forgetLocalFinder } from './finder-history.ts'

export interface Entry {
  history?: TaskEvent[]
  id: string
  revision: number
  updated: number
  sample: boolean
  plan: ProjectPlan
}

const KEY = 'progress-tracker:boards:1:'
export const libraryChanged = (key: string | null) => key === null || key.startsWith(KEY)
export const overrideKey = (id: string) => 'purrgress:project-view:1:' + id
export const THEME_KEY = 'progress-tracker:theme'
export const ACTIVE_KEY = 'progress-tracker:active'
export const STORAGE_ERROR =
  'Không thể lưu trên trình duyệt này. Hãy kiểm tra dung lượng hoặc quyền lưu dữ liệu. Bạn vẫn có thể tải bản JSON.'

export function readLibrary(storage: Storage) {
  const entries: Entry[] = []
  let skipped = 0
  for (let i = 0; i < storage.length; ++i) {
    const key = storage.key(i)
    if (!key?.startsWith(KEY)) continue
    try {
      const value = JSON.parse(storage.getItem(key) ?? 'null')
      if (
        !value ||
        key !== KEY + value.id ||
        typeof value.id !== 'string' ||
        !Number.isSafeInteger(value.revision) ||
        !Number.isFinite(value.updated) ||
        typeof value.sample !== 'boolean'
      )
        throw new Error()
      const { plan } = parseProjectPlanJson(JSON.stringify(value.plan))
      if (!plan) throw new Error()
      entries.push({
        plan,
        history: keepHistory(value.history, plan),
        id: value.id,
        revision: value.revision,
        sample: value.sample,
        updated: value.updated,
      })
    } catch {
      ++skipped
    }
  }
  entries.sort((a, b) => b.updated - a.updated)
  return { entries, skipped }
}

// Reserve names for this selection in display order. A retry must propose
// the same name and plan as the request whose response might have been lost.
export function planAccountCopies(entries: Pick<Entry, 'id' | 'plan'>[], existingNames: string[]) {
  const normalize = (s: string) => s.trim().normalize('NFC').toLowerCase()
  const taken = new Set(existingNames.map(normalize))
  const plans = new Map<string, ProjectPlan>()
  for (const { id, plan } of entries) {
    const original = plan.project.name
    let name = original
    for (let index = 2; taken.has(normalize(name)); index++) {
      const suffix = ' (' + index + ')'
      // Project names allow 160 Unicode code points. Never split a surrogate pair.
      name =
        Array.from(original)
          .slice(0, 160 - suffix.length)
          .join('')
          .trimEnd() + suffix
    }
    taken.add(normalize(name))
    if (name === original) {
      plans.set(id, plan)
      continue
    }
    // Quick projects reuse their title as the default objective. Keep that
    // relationship so a copy opens in the same list view.
    const project = { ...plan.project, name }
    if (project.objective === original) project.objective = name
    plans.set(id, { ...plan, project })
  }
  return plans
}

// Copy the snapshot the person reviewed, or stop if another tab has since
// edited, removed or replaced the local project. A move also carries history.
export function snapshotMatches(storage: Storage, entry: Entry): boolean {
  try {
    const stored = JSON.parse(storage.getItem(KEY + entry.id) ?? 'null')
    if (
      !stored ||
      stored.id !== entry.id ||
      stored.revision !== entry.revision ||
      stored.updated !== entry.updated ||
      stored.sample !== entry.sample
    )
      return false
    const { plan } = parseProjectPlanJson(JSON.stringify(stored.plan))
    const reviewed = parseProjectPlanJson(JSON.stringify(entry.plan)).plan
    return (
      !!plan &&
      !!reviewed &&
      JSON.stringify(plan) === JSON.stringify(reviewed) &&
      JSON.stringify(keepHistory(stored.history, plan)) ===
        JSON.stringify(keepHistory(entry.history, reviewed))
    )
  } catch {
    return false
  }
}

// A transfer must not fall back to a partial save on quota errors. Read
// through the normal parser too, before the server can retire the source.
export function storeTransfer(storage: Storage, entry: Entry): Entry {
  const key = KEY + entry.id
  if (entry.revision !== 0 || entry.sample || storage.getItem(key) !== null)
    throw new Error('stale')
  const saved = { ...entry, revision: 1, updated: Date.now() }
  const encoded = JSON.stringify(saved)
  storage.setItem(key, encoded)
  const raw = storage.getItem(key)
  if (raw !== encoded || !snapshotMatches(storage, saved)) throw new Error('browser_write')
  // Do not share nested arrays with the in-memory board we copied from.
  return JSON.parse(raw) as Entry
}

export function removeTransferred(storage: Storage, source: Entry) {
  if (source.sample || !snapshotMatches(storage, source)) throw new Error('stale')
  removeEntry(storage, source)
  if (storage.getItem(KEY + source.id) !== null) throw new Error('browser_write')
}

// Both the revision and the entire plan are replaced in one synchronous storage write.
// Detect an already-observed change in another tab. Cross-device locking requires the server.
export function saveEntry(storage: Storage, entry: Entry): Entry {
  const key = KEY + entry.id
  const previous = storage.getItem(key)
  const old = previous === null ? null : JSON.parse(previous)
  if (previous === null ? entry.revision !== 0 : old?.revision !== entry.revision) {
    throw new Error('stale')
  }
  const payload = JSON.stringify(entry.plan)
  const result = parseProjectPlanJson(payload)
  if (!result.plan) throw new Error('invalid')
  const updated = Date.now()
  const history = old
    ? recordTasks(old.plan, entry.plan, keepHistory(old.history, entry.plan), updated)
    : []
  const saved = { ...entry, history, revision: entry.revision + 1, updated }
  try {
    storage.setItem(key, JSON.stringify(saved))
  } catch (error) {
    if (!history.length || !(error instanceof Error) || error.name !== 'QuotaExceededError')
      throw error
    // The current plan always takes priority when storage is nearly full.
    saved.history = []
    storage.setItem(key, JSON.stringify(saved))
  }
  return saved
}

export function removeEntry(storage: Storage, entry: Entry) {
  const key = KEY + entry.id
  const saved = storage.getItem(key)
  if (!saved || JSON.parse(saved)?.revision !== entry.revision) throw new Error('stale')
  storage.removeItem(key)
  try {
    storage.removeItem(overrideKey(entry.id))
    forgetLocalFinder(storage, entry.id)
  } catch {
    // The project has already been removed. A display override alone cannot restore it.
  }
}
