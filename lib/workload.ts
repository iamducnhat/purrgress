import type { PlanPeriod, ProjectPlan } from './types'

export type Assignment = {
  period: PlanPeriod
  tasks: number
  missing: number
  minutes: number
  available: number | null
  excess: number
}
function days(period: PlanPeriod) {
  return (
    1 +
    (Date.parse(period.endDate + 'T00:00:00Z') - Date.parse(period.startDate + 'T00:00:00Z')) / 86400000
  )
}

// Effort is for the entire task. Equal shares are a planning estimate only.
// Keep fractional minutes until display. Missing estimates must stay visible.
export function assessWorkload(plan: ProjectPlan) {
  const periods = new Map(plan.periods.map((p) => [p.id, p]))
  const budgets = new Map(plan.people.map((p) => [p.id, p.capacityMinutesPerWeek]))
  const loads = new Map<string, Map<string, Assignment>>()
  let unassigned = 0
  for (const task of plan.tasks) {
    if (!task.assigneeIds.length) {
      unassigned++
      continue
    }
    const period = periods.get(task.periodId)!
    for (const id of task.assigneeIds) {
      const byPeriod = loads.get(id) ?? new Map<string, Assignment>()
      const budget = budgets.get(id)
      const entry = byPeriod.get(task.periodId) ?? {
        period,
        tasks: 0,
        missing: 0,
        minutes: 0,
        excess: 0,
        available: budget == null ? null : (budget * days(period)) / 7,
      }
      entry.tasks++
      if (task.effortMinutes === null) entry.missing++
      else entry.minutes += task.effortMinutes / task.assigneeIds.length
      if (entry.available !== null) {
        entry.excess = Math.max(0, Math.ceil(entry.minutes - entry.available - 1e-7))
      }
      byPeriod.set(task.periodId, entry)
      loads.set(id, byPeriod)
    }
  }
  const rows = plan.people.map((person) => ({
    person,
    assignments: [...(loads.get(person.id)?.values() ?? [])].sort((a, b) =>
      a.period.startDate.localeCompare(b.period.startDate),
    ),
  }))
  const overloads = rows.flatMap(({ person, assignments }) =>
    assignments.filter((a) => a.excess > 0).map((a) => ({ ...a, person })),
  )
  return { rows, overloads, unassigned }
}
