import type { ProjectPlan } from './types'
import { parseProjectPlanJson } from './plan-validation.ts'

import { keepHistory, recordTasks, type TaskEvent } from './task-history.ts'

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
}
