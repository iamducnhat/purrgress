import type { ProjectPlan } from '../types.ts'
import { temporaryTab } from '../browser-storage.ts'
import type { Origin } from '../draft.ts'
import { createMeasure, referrerGroup, type Measure } from './events.ts'

// Renew consent before any discovery, sharing or plan events are recorded.
const key = 'purrgress:usage:v4'

export function privacySignal() {
  const browser = navigator as Navigator & { globalPrivacyControl?: boolean }
  return temporaryTab || browser.doNotTrack === '1' || browser.globalPrivacyControl === true
}

export function allowed() {
  try {
    return !privacySignal() && localStorage.getItem(key) === 'yes'
  } catch {
    return false
  }
}
export function setUsage(enabled: boolean) {
  if (temporaryTab) return !enabled
  try {
    localStorage.removeItem('purrgress:usage:v2')
    localStorage.removeItem('purrgress:usage:v3')
    if (enabled && !privacySignal()) localStorage.setItem(key, 'yes')
    else localStorage.removeItem(key)
    return allowed() === enabled
  } catch {
    return false
  }
}

// This adapter takes two closed labels, not arbitrary event properties.
export const measure = /* @__PURE__ */ createMeasure(allowed, (event, label) =>
  fetch('/api/events', {
    method: 'POST',
    credentials: 'omit',
    redirect: 'error',
    referrerPolicy: 'no-referrer',
    keepalive: true,
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ event, label }),
  }),
)

export function publicView(send: Measure) {
  let counted = false
  return (page: 'home' | 'tour') => {
    if (counted) return
    counted =
      page === 'home' ? send('product_open', referrerGroup(document.referrer)) : send('docs_open', 'tour')
  }
}

// Exclude the bundled sample files even when exported, translated and
// imported as a local board. No names, IDs or signatures are transmitted.
const sampleKeys = [
  ['read-chapter', 'write-notes'],
  ['map-flow', 'sketch', 'build-booking', 'test-booking'],
  [
    'tuyen-anh',
    'xac-nhan',
    'giay',
    'chot-anh',
    'chuthich',
    'mau-trang',
    'pdf',
    'in-thu',
    'duyet',
    'nhan',
    'tang',
  ],
  ['find', 'brief', 'name', 'import', 'block', 'mark', 'film', 'themes', 'phone', 'invite', 'smile'],
  ['undo', 'today', 'templates', 'repeat', 'calendar', 'comments'],
  ['replan', 'sources', 'capacity'],
  ['mobile', 'handoff', 'live-calendar', 'github', 'chat', 'documents'],
]
export function example(plan: ProjectPlan) {
  return sampleKeys.some((ids) => ids.every((id) => plan.tasks.some((task) => task.id === id)))
}

export function onReview(send: Measure, plan: ProjectPlan, origin: Origin) {
  if (example(plan)) return
  if (origin === 'brief') send('plan_reviewed', 'manual')
  if (origin === 'import') send('plan_reviewed', 'json')
  if (origin === 'agent') send('plan_reviewed', 'mcp')
}

// The existing board revision and save times stay on this device. A second
// edit on the same UTC date cannot add another cross-day update.
type SavedEdit = { revision: number; updated: number; savedAt: number }
export function followup(send: Measure, { revision, updated, savedAt }: SavedEdit) {
  if (!Number.isSafeInteger(revision) || revision < 1) return
  if (revision === 1) send('board_edited', 'first_edit')
  if (!Number.isSafeInteger(updated) || !Number.isSafeInteger(savedAt) || updated <= 0) return
  const gap = Math.floor(savedAt / 86400000) - Math.floor(updated / 86400000)
  if (gap <= 0) return
  const bucket = gap === 1 ? 'next_day' : gap < 7 ? 'days_2_6' : gap < 30 ? 'days_7_29' : 'days_30_plus'
  send('board_resumed', bucket)
}

export function onBoardSave(
  send: Measure,
  before: ProjectPlan,
  after: ProjectPlan,
  changed?: string,
  history?: SavedEdit,
) {
  if (example(before) || example(after)) return
  if (history && JSON.stringify(before) !== JSON.stringify(after)) followup(send, history)
  if (before.tasks.length < after.tasks.length) send('board_action', 'add')
  else if (before.tasks.length > after.tasks.length) send('board_action', 'remove')
  else if (changed) {
    const previous = before.tasks.find((task) => task.id === changed)
    const current = after.tasks.find((task) => task.id === changed)
    if (!previous || !current || JSON.stringify(previous) === JSON.stringify(current)) return
    send('board_action', 'progress')
  } else if (JSON.stringify(before.tasks) !== JSON.stringify(after.tasks)) send('board_action', 'edit')
  if (
    !changed &&
    after.tasks.some((task) =>
      task.dependsOn.some(
        (parent) => !before.tasks.find((prev) => prev.id === task.id)?.dependsOn.includes(parent),
      ),
    )
  )
    send('board_action', 'dependency')
  if (
    changed &&
    before.tasks.some((task) => task.id === changed && task.status !== 'done') &&
    after.tasks.some((task) => task.id === changed) &&
    after.tasks.every((task) => task.status === 'done')
  )
    send('board_action', 'complete')
  onCompleted(send, before, after, changed)
}

export function onCreated(send: Measure, plan: ProjectPlan, origin: Origin, referrer?: string) {
  if (example(plan)) return
  if (referrer !== undefined && ['brief', 'agent', 'import'].includes(origin)) {
    send('project_source', referrerGroup(referrer))
  }
  if (origin === 'brief') send('project_created', 'manual')
  if (origin === 'agent') send('project_created', 'mcp')
  if (origin === 'import') {
    send('project_created', 'json')
    send('plan_imported', plan.schemaVersion)
  }
}

export function onCompleted(send: Measure, before: ProjectPlan, after: ProjectPlan, taskId?: string) {
  if (!taskId || example(before)) return
  const previous = before.tasks.find((t) => t.id === taskId)
  const next = after.tasks.find((t) => t.id === taskId)
  if (!previous || previous.status === 'done' || next?.status !== 'done') return
  const parts = next.subtasks ?? []
  const kind = !parts.length
    ? 'simple'
    : parts.every((p) => p.kind === 'check')
      ? 'check'
      : parts.every((p) => p.kind === 'slider')
        ? 'slider'
        : 'mixed'
  send('task_completed', kind)
}
