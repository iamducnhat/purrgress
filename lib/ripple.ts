import type { PlanTask, ProjectPlan } from './types.ts'
import { dateConflicts, dayNumber, dayStamp } from './timeline.ts'
import { validDate } from './plan-validation.ts'
import { extendSchedule, taskWindow } from './task-dates.ts'
import { replaceTask } from './subtasks.ts'

function graph(plan: ProjectPlan) {
  const nodes = new Map(plan.tasks.map((t) => [t.id, t]))
  const outgoing = new Map(plan.tasks.map((t) => [t.id, [] as PlanTask[]]))
  const degree = new Map<string, number>()
  const order: PlanTask[] = []
  const bounds = new Map<string, number>()
  for (const t of plan.tasks) {
    degree.set(t.id, t.dependsOn.length)
    if (!t.dependsOn.length) order.push(t)
    for (const id of t.dependsOn) outgoing.get(id)?.push(t)
  }
  for (let i = 0; i < order.length; i++) {
    for (const next of outgoing.get(order[i].id) ?? []) {
      const n = degree.get(next.id)! - 1
      degree.set(next.id, n)
      if (n === 0) order.push(next)
    }
  }
  if (order.length !== plan.tasks.length) throw Error('invalid_dependencies')
  for (const m of plan.milestones)
    if (m.dueDate)
      for (const id of m.taskIds) {
        bounds.set(id, Math.min(bounds.get(id) ?? Infinity, dayNumber(m.dueDate)))
      }
  return { order, nodes, outgoing, bounds }
}

export type FloatInfo = { days: number; partial: boolean; next?: string }
// A backward pass over the current schedule. A successor may start on a
// predecessor's due date, matching dateConflicts(). We preserve durations
// and the current starts, with project end and dated milestones as deadlines.
// Unknown intervals are labelled, never treated as known zero-day tasks.
export function scheduleFloat(plan: ProjectPlan) {
  const { order, outgoing, bounds } = graph(plan)
  const projectEnd = dayNumber(plan.project.endDate)
  const slack = new Map<string, FloatInfo>()
  for (let i = order.length - 1; i >= 0; i--) {
    const task = order[i]
    if (!task.dueDate || task.status === 'done') continue
    const end = dayNumber(task.dueDate)
    let days = Math.min(projectEnd, bounds.get(task.id) ?? Infinity) - end
    let partial = false,
      next: string | undefined
    for (const other of outgoing.get(task.id) ?? []) {
      if (other.status === 'done') continue
      const following = slack.get(other.id)
      if (!following || !other.dueDate) {
        partial = true
        continue
      }
      // A missing start gives an upper bound only. Regardless of the duration,
      // a parent cannot finish after the successor's latest possible finish.
      if (following.partial || !other.startDate) partial = true
      const limit =
        dayNumber(other.startDate ?? other.dueDate) +
        (other.status === 'in_progress' ? Math.min(0, following.days) : following.days) -
        end
      if (limit < days) {
        days = limit
        next = other.id
      }
    }
    slack.set(task.id, { days, partial, next })
  }
  return slack
}

export type Shift = { before: PlanTask; after: PlanTask; by: number }
export type Ripple = {
  changes: Shift[]
  pinned: PlanTask[]
  milestones: ProjectPlan['milestones']
  end: string
  outside: boolean
}
// Propagate only new pressure from this edit. Don't repair another branch's
// existing conflicts or pull work forward. A manual decision is required for
// undated work, work already in progress and completion records.
export function reschedule(plan: ProjectPlan, change: PlanTask): Ripple {
  const { order, nodes } = graph(plan)
  const entry = nodes.get(change.id)
  if (
    !entry ||
    !change.dueDate ||
    !validDate(change.dueDate) ||
    // A deadline-only forecast can move successors without assigning a start.
    (change.startDate === undefined
      ? !!entry.startDate
      : !validDate(change.startDate) || change.startDate > change.dueDate)
  )
    throw Error('invalid_date')
  const changed = new Map<string, PlanTask>([[change.id, change]])
  const changes: Shift[] = [],
    pinned: PlanTask[] = []
  let end = change.dueDate > plan.project.endDate ? change.dueDate : plan.project.endDate
  let outside = false
  for (const t of order) {
    if (t.id === change.id) continue
    const parents = t.dependsOn.filter((id) => changed.has(id))
    if (!parents.length) continue
    let floor = -Infinity
    for (const id of parents) {
      const moved = changed.get(id)!
      const prior = nodes.get(id)?.dueDate
      if (moved.dueDate && (!prior || moved.dueDate > prior))
        floor = Math.max(floor, dayNumber(moved.dueDate))
    }
    if (floor === -Infinity) continue
    const first = t.startDate ?? t.dueDate
    const by = first ? floor - dayNumber(first) : 0
    if (first && by <= 0) continue
    if (t.status !== 'todo' || !t.dueDate) {
      pinned.push(t)
      continue
    }
    const dueDate = dayStamp(dayNumber(t.dueDate) + by)
    if (!validDate(dueDate)) {
      outside = true
      pinned.push(t)
      continue
    }
    const after = { ...t, ...(t.startDate && { startDate: dayStamp(floor) }), dueDate }
    changes.push({ before: t, after, by })
    changed.set(t.id, after)
    if (end < dueDate) end = dueDate
  }
  const milestones = plan.milestones.filter(
    (m) =>
      m.dueDate &&
      m.taskIds.some((id) => {
        const task = changed.get(id)
        return task?.dueDate && task.dueDate > m.dueDate!
      }),
  )
  return { changes, pinned, end, milestones, outside }
}

export type ScheduleOption = {
  start: string
  end: string
  moveDependents: boolean
  count: number
  late: number
  finish: string
}

// Compute both sides of the comparison from the same schedule as the save.
// Remember the user's policy even on days that consume only available slack.
// An impossible cascade must never degrade to a one-task save.
export function previewDates(plan: ProjectPlan, change: PlanTask, moveDependents: boolean) {
  const shifts = reschedule(plan, change)
  const end = change.dueDate!
  const start = change.startDate ?? ''
  const risk = dateConflicts(plan, change.id, start || end, end)
  const original = plan.tasks.find((task) => task.id === change.id)!
  const moved = (original.startDate ?? '') !== start || original.dueDate !== end
  const blocked = moveDependents && shifts.outside
  const cascade = moveDependents && !!shifts.changes.length && !blocked
  const range = taskWindow(plan, {
    startDate: change.startDate,
    dueDate: cascade ? shifts.end : end,
  })
  const milestones = cascade ? shifts.milestones : risk.milestones
  const option: ScheduleOption | undefined = blocked
    ? undefined
    : {
        start,
        end,
        moveDependents,
        count: (moved ? 1 : 0) + (cascade ? shifts.changes.length : 0),
        late: milestones.length,
        finish: range.end,
      }
  return {
    shifts,
    range,
    blocked,
    cascade,
    option,
    milestones,
    waitingOn: risk.waitingOn,
    blocking: cascade ? shifts.pinned : risk.blocking,
  }
}

export function applyDates(plan: ProjectPlan, task: PlanTask, cascade = false) {
  const delta = cascade ? reschedule(plan, task) : null
  if (delta?.outside) throw Error('invalid_date')
  const moved = new Map(delta?.changes.map((s) => [s.before.id, s.after]))
  const first = replaceTask(
    extendSchedule(plan, { startDate: task.startDate, dueDate: delta?.end ?? task.dueDate }),
    task,
  )
  if (!moved.size) return first
  return { ...first, tasks: first.tasks.map((t) => moved.get(t.id) ?? t) }
}
