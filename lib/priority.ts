import type { PlanTask, Priority, Urgency } from './types'

// Preserve the three original levels on import. Treat the score itself as the
// source of truth for sorting and for the importance axis of the matrix.
const original = { P0: 85, P1: 50, P2: 15 } as const
export function score(priority: Priority): number {
  return typeof priority === 'number' ? priority : original[priority]
}
export const cutoff = 50
export function important(task: PlanTask) {
  return score(task.priority) >= cutoff
}
export function urgent(task: PlanTask, today: string) {
  if (task.urgency) return task.urgency === 'urgent'
  // Compare calendar days in the board's zone, even across a DST boundary.
  return !!task.dueDate && Date.parse(task.dueDate) - Date.parse(today) <= 86_400_000
}
export const quadrants = ['now', 'plan', 'help', 'later'] as const
export type Quadrant = (typeof quadrants)[number]
export function quadrant(task: PlanTask, today: string): Quadrant {
  if (important(task)) return urgent(task, today) ? 'now' : 'plan'
  return urgent(task, today) ? 'help' : 'later'
}
export function setUrgency(task: PlanTask, value: Urgency | 'auto'): PlanTask {
  const next = { ...task }
  if (value === 'auto') delete next.urgency
  else next.urgency = value
  return next
}
// Preserve a precise score within the same half, even when moving horizontally.
// Only override the deadline rule on a deliberate change of the urgency axis.
export function placeIn(task: PlanTask, target: Quadrant, today: string): PlanTask {
  if (target === quadrant(task, today)) return task
  const high = target === 'now' || target === 'plan'
  const fast = target === 'now' || target === 'help'
  const priority = high === important(task) ? task.priority : high ? 75 : 25
  return {
    ...task,
    priority,
    ...(fast === urgent(task, today) ? {} : { urgency: fast ? 'urgent' : 'later' }),
  }
}
// Within the move dialog keep any fine adjustment the user just made.
// Crossing back onto an original axis restores its old value, including auto.
export function retarget(
  original: PlanTask,
  draft: PlanTask,
  target: Quadrant,
  today: string,
): PlanTask {
  let next = placeIn(draft, target, today)
  if (important(next) !== important(draft) && important(next) === important(original)) {
    next = { ...next, priority: original.priority }
  }
  if (
    urgent(next, today) !== urgent(draft, today) &&
    urgent(next, today) === urgent(original, today)
  ) {
    next = setUrgency(next, original.urgency ?? 'auto')
  }
  return next
}

export function arrange(tasks: PlanTask[], today: string, keepOrder = false) {
  const groups: Record<Quadrant, PlanTask[]> = { now: [], plan: [], help: [], later: [] }
  const finished: PlanTask[] = []
  for (const task of tasks) {
    if (task.status === 'done') finished.push(task)
    else groups[quadrant(task, today)].push(task)
  }
  if (!keepOrder) {
    for (const q of quadrants) groups[q].sort((a, b) => score(b.priority) - score(a.priority))
  }
  return { groups, finished }
}
