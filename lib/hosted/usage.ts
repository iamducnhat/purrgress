import type { ProjectPlan } from '../types.ts'
import type { Origin } from '../draft.ts'
import { createMeasure, referrerGroup, type Measure } from './events.ts'

const key = 'purrgress:usage:v1'

export function privacySignal() {
  const browser = navigator as Navigator & { globalPrivacyControl?: boolean }
  return browser.doNotTrack === '1' || browser.globalPrivacyControl === true
}

export function allowed() {
  try {
    return !privacySignal() && localStorage.getItem(key) === 'yes'
  } catch {
    return false
  }
}
export function setUsage(enabled: boolean) {
  try {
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
      page === 'home'
        ? send('product_open', referrerGroup(document.referrer))
        : send('docs_open', 'tour')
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
]
function example(plan: ProjectPlan) {
  return sampleKeys.some((ids) => ids.every((id) => plan.tasks.some((task) => task.id === id)))
}

export function onCreated(send: Measure, plan: ProjectPlan, origin: Origin) {
  if (example(plan)) return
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
