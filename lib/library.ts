import type { ProjectPlan } from './types'
import { parseProjectPlanJson } from './plan-validation.ts'

export interface Entry {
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
  if (previous === null ? entry.revision !== 0 : JSON.parse(previous)?.revision !== entry.revision) {
    throw new Error('stale')
  }
  const payload = JSON.stringify(entry.plan)
  const result = parseProjectPlanJson(payload)
  if (!result.plan) throw new Error('invalid')
  const saved = { ...entry, revision: entry.revision + 1, updated: Date.now() }
  storage.setItem(key, JSON.stringify(saved))
  return saved
}

export function removeEntry(storage: Storage, entry: Entry) {
  const key = KEY + entry.id
  const saved = storage.getItem(key)
  if (!saved || JSON.parse(saved)?.revision !== entry.revision) throw new Error('stale')
  storage.removeItem(key)
}
