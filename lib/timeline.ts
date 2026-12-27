import type { PlanPeriod, PlanTask, ProjectPlan } from './types.ts'
import { metrics } from './subtasks.ts'
const day = 86400000
export function dayNumber(s: string) {
  return Math.floor(Date.parse(s + 'T00:00:00Z') / day)
}
export function dayStamp(n: number) {
  return new Date(n * day).toISOString().slice(0, 10)
}
export type Span = Pick<PlanPeriod, 'id' | 'startDate' | 'endDate'>
// The range is inclusive. Day numbers avoid DST changes at a local midnight.
export function timeline(plan: ProjectPlan, tasks: PlanTask[], period: Span) {
  const periods = new Map(plan.periods.map((p) => [p.id, p]))
  const byId = new Map(plan.tasks.map((t) => [t.id, t]))
  const rows = tasks
    .map((task) => {
      const slot = periods.get(task.periodId) ?? period
      const parents = task.dependsOn.map((id) => byId.get(id)!).filter(Boolean)
      const known = parents.flatMap((p) => (p.dueDate ? [dayNumber(p.dueDate)] : []))
      const inferred = Math.max(dayNumber(slot.startDate), ...known)
      const start = task.startDate
        ? dayNumber(task.startDate)
        : Math.min(inferred, dayNumber(task.dueDate ?? slot.endDate))
      const end = task.dueDate ? dayNumber(task.dueDate) : Math.max(start, dayNumber(slot.endDate))
      const late = known.some((n) => n > (task.startDate ? start : end))
      const blocked = parents.some((p) => p.status !== 'done')
      const progress =
        task.status === 'done' ? 100 : task.subtasks?.length ? metrics(task.subtasks, task.workflow).percent : 0
      return { task, start, end, blocked, late, progress, parents }
    })
    .sort((a, b) => a.start - b.start || a.end - b.end)
  const lo = Math.min(dayNumber(period.startDate), ...rows.map((r) => r.start))
  const hi = Math.max(dayNumber(period.endDate), ...rows.map((r) => r.end))
  const days = hi - lo + 1
  const relative = (day: number) => (day - lo) / days
  const index = new Map(rows.map((row, i) => [row.task.id, i]))
  const edges = rows.flatMap(({ task, start }, i) =>
    task.dependsOn.flatMap((id) => {
      const from = index.get(id)
      if (from === undefined) return []
      return [
        {
          from,
          to: i,
          parent: id,
          child: task.id,
          x1: relative(rows[from].end + 1),
          x2: relative(start),
          late:
            !!rows[from].task.dueDate && rows[from].end > (task.startDate ? start : rows[i].end),
        },
      ]
    }),
  )
  const markers = plan.milestones.filter(
    (m) =>
      m.dueDate &&
      (!period.id || m.periodId === period.id) &&
      dayNumber(m.dueDate) >= lo &&
      dayNumber(m.dueDate) <= hi,
  )
  return { rows, days, lo, hi, relative, edges, markers }
}
export function tickStride(days: number, width: number) {
  const step = (days * 70) / Math.max(120, width)
  return (
    [1, 2, 3, 5, 7, 14, 28, 56, 90, 180, 365].find((s) => s >= step) ?? Math.ceil(step / 365) * 365
  )
}

export type GanttGesture = 'move' | 'start' | 'end'
export function shiftRange(
  start: number,
  end: number,
  delta: number,
  gesture: GanttGesture,
  min: number,
  max: number,
) {
  if (
    ![start, end, min, max, delta].every(Number.isSafeInteger) ||
    end < start ||
    min > start ||
    max < end
  )
    throw Error('invalid_range')
  if (gesture === 'start') return { start: Math.max(min, Math.min(end, start + delta)), end }
  if (gesture === 'end') return { start, end: Math.min(max, Math.max(start, end + delta)) }
  const amount = Math.min(Math.max(min - start, delta), max - end)
  return { start: start + amount, end: end + amount }
}
export function dateConflicts(plan: ProjectPlan, id: string, start: string, due: string) {
  const task = plan.tasks.find((t) => t.id === id)
  if (!task) throw Error('unknown_task')
  const parents = new Set(task.dependsOn)
  return {
    waitingOn: plan.tasks.filter((p) => parents.has(p.id) && p.dueDate && p.dueDate > start),
    blocking: plan.tasks.filter(
      (t) =>
        t.dependsOn.includes(id) &&
        !!(t.startDate || t.dueDate) &&
        due > (t.startDate ?? t.dueDate!),
    ),
    milestones: plan.milestones.filter(
      (m) => m.taskIds.includes(id) && m.dueDate && m.dueDate < due,
    ),
  }
}
