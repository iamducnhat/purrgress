import { draftStorage } from './browser-storage.ts'
import { views, type View } from './display.ts'
import type { Translator } from './i18n.ts'
import type { ProjectPlan } from './types.ts'
import { SAMPLE_PLAN, permissionExample } from './sample-plan.ts'
import { examplePlan } from './example-language.ts'
import { withReview } from './task-presets.ts'
import { advance, metrics, replaceTask } from './subtasks.ts'
import { dayNumber } from './timeline.ts'
import { previewDates } from './ripple.ts'

// All trial values refer to the bundled photo book. Never look up a real
// task by ID, accept project text or import a procedure from the address.
export function captionCount(value: string | null) {
  return value && /^(?:[0-9]|1[0-2])$/.test(value) ? Number(value) : 3
}

export function captionExample(t: Translator, done: number, review: boolean) {
  const base = permissionExample(examplePlan(SAMPLE_PLAN, t.language), true)
  const selected = base.tasks.find((item) => item.id === 'chot-anh')!
  const ready = replaceTask(base, { ...selected, status: 'done' })
  const original = ready.tasks.find((item) => item.id === 'chuthich')!
  // Configure the optional review before replaying the sample progress.
  // Stable IDs allow the active input to keep focus while the slider moves.
  let serial = 0
  const configured = review
    ? { ...original, ...withReview(original, t, () => 'trial-' + ++serial) }
    : original
  const part = original.subtasks![0]
  const task = advance(configured, part.id, done)
  const written = task.subtasks![0]
  return {
    plan: replaceTask(ready, task),
    task,
    written,
    work: metrics([written]).percent,
    overall: metrics(task.subtasks!, task.workflow).percent,
  }
}

export const sampleDays = ['05', '06', '08', '09', '10'] as const
export function shiftDay(raw: string | null) {
  return sampleDays.find((day) => day === raw)
}

export function scheduleTrial(plan: ProjectPlan, day: (typeof sampleDays)[number]) {
  const task = plan.tasks.find((item) => item.id === 'xac-nhan')!
  const dueDate = '2027-03-' + day
  const preview = previewDates(plan, { ...task, dueDate }, true)
  // The proof deadline in the example is a consequence of this exact
  // schedule, including its slack. Delaying permission need not delay print.
  const proof = plan.tasks.find((item) => item.id === 'in-thu')!
  const proofDate = preview.shifts.changes.find((c) => c.before.id === proof.id)?.after.dueDate ?? proof.dueDate!
  return {
    proofDate,
    initial: {
      task,
      start: dayNumber(task.startDate!),
      end: dayNumber(dueDate),
      moveDependents: true,
    },
    result: preview.shifts,
    total: preview.option!.count,
  }
}

// A single return point for the last sample kept in this tab. Never store
// draft dates, filters, answers or the demonstration's fictitious activity.
export type SamplePlace = { periodId: string; view: View | 'overview' | 'workload' | 'details' }
const samplePlaceKey = 'purrgress:sample-place:1'
export function keepSamplePlace(id: string, place: SamplePlace, storage?: Storage) {
  try {
    const value = JSON.stringify([id, place.periodId, place.view])
    const local = storage ?? draftStorage()
    if (local.getItem(samplePlaceKey) !== value) local.setItem(samplePlaceKey, value)
  } catch {
    /* Opening a sample never depends on being able to remember a view. */
  }
}
export function samplePlace(
  id: string,
  plan: ProjectPlan,
  storage?: Storage,
): SamplePlace | undefined {
  try {
    const tuple = JSON.parse((storage ?? draftStorage()).getItem(samplePlaceKey) ?? 'null')
    if (!Array.isArray(tuple) || tuple.length !== 3 || tuple[0] !== id) return
    const [, periodId, view] = tuple
    if (periodId !== '' && !plan.periods.some((p) => p.id === periodId)) return
    if (![...views, 'overview', 'workload', 'details'].includes(view)) return
    return { periodId, view }
  } catch {
    return
  }
}
