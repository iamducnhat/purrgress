import { draftStorage } from './browser-storage.ts'
import type { ProjectPlan } from './types.ts'

export type CaptureNote = { text: string; done: boolean }
export type CapturePlace = { periodId: string; goalId: string; memberId: string | null }
export type CaptureDraft = CaptureNote & { place: CapturePlace }
const prefix = 'progress-tracker:capture:1:'
export const draftKey = (id: string, account?: string) =>
  prefix + (account ? 'shared:' + account + ':' : 'local:') + id

// A draft belongs to a single tab, account and board. Keep it out of saved
// plans, shared history, backups and metrics.
export function readCapture(
  key: string | null,
  plan: ProjectPlan,
  storage?: Storage,
): CaptureDraft | null {
  if (!key) return null
  try {
    const raw = (storage ?? draftStorage()).getItem(key)
    if (!raw) return null
    const row = JSON.parse(raw)
    if (!row || typeof row.text !== 'string' || !row.text.trim() || typeof row.done !== 'boolean')
      return null
    const place = row.place
    return {
      text: row.text,
      done: row.done,
      place: {
        periodId: plan.periods.some((p) => p.id === place?.periodId) ? place.periodId : '',
        goalId: plan.goals.some((g) => g.id === place?.goalId) ? place.goalId : '',
        memberId: plan.people.some((m) => m.id === place?.memberId) ? place.memberId : null,
      },
    }
  } catch {
    return null
  }
}

export function writeCapture(key: string | null, draft: CaptureDraft | null, storage?: Storage) {
  if (!key) return false
  try {
    const store = storage ?? draftStorage()
    if (!draft?.text.trim()) store.removeItem(key)
    else store.setItem(key, JSON.stringify(draft))
    return true
  } catch {
    return false
  }
}

export function forgetSharedDrafts(account: string, storage?: Storage) {
  if (!account) return
  try {
    const store = storage ?? draftStorage()
    const start = draftKey('', account)
    for (let i = store.length - 1; i >= 0; i--) {
      const key = store.key(i)
      if (key?.startsWith(start)) store.removeItem(key)
    }
  } catch {
    /* Private windows may deny session storage. */
  }
}
