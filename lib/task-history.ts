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
export type TaskEvent = {
  at: number
  id: string
  kind: (typeof kinds)[number]
  people: string[]
  from?: string[]
}
const limit = 120

// This is a small record of saved changes, not a time sheet or an audit log.
// Only keep IDs still in the plan. Titles, comments and prior copies of deleted
// work never enter this history. It lives outside the portable project format.
export function keepHistory(value: unknown, plan: ProjectPlan): TaskEvent[] {
  if (!Array.isArray(value)) return []
  const tasks = new Set(plan.tasks.map((t) => t.id))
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
    events.push({
      at: row.at,
      id: row.id,
      kind: row.kind,
      people: current,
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
    if (!moved || kind !== 'edited') result.push({ at, id: task.id, kind, people })
    if (result.length >= limit) break
  }
  return keepHistory([...result, ...history], plan)
}
