import { todayInZone } from './schedule.ts'
import type { PlanTask, ProjectPlan } from './types.ts'

const kinds = [
  'added',
  'logged',
  'started',
  'done',
  'reopened',
  'moved',
  'progress',
  'dates',
  'edited',
] as const
type RangeEdit = { partId: string; before: number; after: number; steps: number }
export type TaskEvent = {
  at: number
  id: string
  kind: (typeof kinds)[number]
  people: string[]
  from?: string[]
  range?: RangeEdit
}
const limit = 120

// Only a change to a single slider has a meaningful numeric trail. Changes to
// a checklist, a workflow or multiple controls are still normal events.
function rangeEdit(old: PlanTask | undefined, task: PlanTask): RangeEdit | undefined {
  const items = task.subtasks
  if (!items || !old?.subtasks || items.length !== old.subtasks.length) return
  let found: RangeEdit | undefined
  for (const [i, part] of items.entries()) {
    const prior = old.subtasks[i]
    if (
      prior.id !== part.id ||
      prior.steps !== part.steps ||
      prior.kind !== part.kind ||
      prior.unit !== part.unit ||
      prior.title !== part.title ||
      prior.group !== part.group
    )
      return
    if (prior.value === part.value) continue
    if (found || part.kind !== 'slider') return
    found = { partId: part.id, before: prior.value, after: part.value, steps: part.steps }
  }
  if (
    found &&
    JSON.stringify({ ...old, subtasks: items, status: task.status }) === JSON.stringify(task)
  )
    return found
}

function validRange(row: TaskEvent, task: PlanTask, previous?: PlanTask) {
  const r = row.range
  if (!r || !['started', 'progress', 'done', 'reopened'].includes(row.kind)) return
  const item = task.subtasks?.find((p) => p.id === r.partId)
  if (
    item?.kind !== 'slider' ||
    item.steps !== r.steps ||
    ![r.before, r.after].every((n) => Number.isSafeInteger(n) && n >= 0 && n <= r.steps)
  )
    return
  // Reusing a step id after changing the unit or its meaning must not
  // turn a previous measurement into progress on a different step.
  if (previous && previous !== task) {
    const old = previous.subtasks?.find((p) => p.id === r.partId)
    if (
      !old ||
      old.kind !== item.kind ||
      old.steps !== item.steps ||
      old.unit !== item.unit ||
      old.title !== item.title ||
      old.group !== item.group
    )
      return
  }
  return { partId: item.id, before: r.before, after: r.after, steps: item.steps }
}

// This is a small record of saved changes, not a time sheet or an audit log.
// Only keep IDs still in the plan. Titles, comments and prior copies of deleted
// work never enter this history. It lives outside the portable project format.
export function keepHistory(
  value: unknown,
  plan: ProjectPlan,
  previous?: Map<string, PlanTask>,
): TaskEvent[] {
  if (!Array.isArray(value)) return []
  const tasks = new Map(plan.tasks.map((t) => [t.id, t]))
  const roster = new Set(plan.people.map((p) => p.id))
  const people = (ids: unknown) =>
    Array.isArray(ids)
      ? [...new Set(ids.filter((id): id is string => typeof id === 'string' && roster.has(id)))]
      : []
  const events: TaskEvent[] = []
  for (const row of value.slice(0, limit)) {
    if (
      !row ||
      !tasks.has(row.id) ||
      !kinds.includes(row.kind) ||
      !Number.isSafeInteger(row.at) ||
      row.at < 0 ||
      row.at > 253402214399999
    )
      continue
    const current = people(row.people)
    if (Array.isArray(row.people) && row.people.length && !current.length) continue
    const from = people(row.from)
    const range = validRange(row, tasks.get(row.id)!, previous?.get(row.id))
    events.push({
      at: row.at,
      id: row.id,
      kind: row.kind,
      people: current,
      ...(range && { range }),
      ...(row.kind === 'moved' &&
        Array.isArray(row.from) &&
        (!row.from.length || from.length) && { from }),
    })
  }
  return events
}
// A reassignment belongs to both sides of the handoff. The feed still
// displays a single event, even for a task several people share.
export function affected(event: TaskEvent): string[] {
  const next = event.people.length ? event.people : ['']
  if (!event.from) return next
  return [...new Set([...next, ...(event.from.length ? event.from : [''])])]
}
function diff(old: PlanTask | undefined, task: PlanTask): TaskEvent['kind'] | null {
  if (!old) return task.status === 'done' ? 'logged' : 'added'
  if (old === task) return null
  if (task.status !== old.status) {
    if (task.status === 'done') return 'done'
    if (old.status === 'done') return 'reopened'
    if (task.status === 'in_progress') return 'started'
  }
  if (
    old.periodId !== task.periodId ||
    task.startDate !== old.startDate ||
    task.dueDate !== old.dueDate
  )
    return 'dates'
  if (task.subtasks?.some((step, i) => step.value !== old.subtasks?.[i]?.value)) return 'progress'
  return JSON.stringify(old) === JSON.stringify(task) ? null : 'edited'
}
export function recordTasks(
  previous: ProjectPlan,
  plan: ProjectPlan,
  history: TaskEvent[],
  at = Date.now(),
) {
  const before = new Map(previous.tasks.map((t) => [t.id, t]))
  const result: TaskEvent[] = []
  for (const task of plan.tasks) {
    const old = before.get(task.id)
    const kind = diff(old, task)
    if (!kind) continue
    const people = task.assigneeIds
    const moved =
      old &&
      (old.assigneeIds.length !== people.length ||
        old.assigneeIds.some((id) => !people.includes(id)))
    if (moved) result.push({ at, id: task.id, kind: 'moved', people, from: old.assigneeIds })
    if (!moved || kind !== 'edited') {
      const range = rangeEdit(old, task)
      result.push({ at, id: task.id, kind, people, ...(range && { range }) })
    }
    if (result.length >= limit) break
  }
  const last = history[0]
  const fresh = result[0]
  // Each key release still saves the plan. Combine only contiguous edits,
  // stopping at every handoff, completion, new day or different control.
  if (
    result.length === 1 &&
    fresh.kind === 'progress' &&
    fresh.range &&
    last?.range &&
    (last.kind === 'progress' || last.kind === 'started') &&
    last.id === fresh.id &&
    last.range.partId === fresh.range.partId &&
    last.range.steps === fresh.range.steps &&
    last.range.after === fresh.range.before &&
    last.range.before !== fresh.range.after &&
    last.people.length === fresh.people.length &&
    last.people.every((id) => fresh.people.includes(id)) &&
    at >= last.at &&
    at - last.at <= 30_000 &&
    todayInZone(plan.project.timeZone, new Date(last.at)) ===
      todayInZone(plan.project.timeZone, new Date(at))
  ) {
    const merged = {
      ...fresh,
      kind: last.kind,
      range: { ...fresh.range, before: last.range.before },
    }
    return keepHistory([merged, ...history.slice(1)], plan, before)
  }
  return keepHistory([...result, ...history], plan, before)
}
