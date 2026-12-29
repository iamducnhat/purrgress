import type { PlanTask, ProjectPlan } from './types.ts'
import { validDate } from './plan-validation.ts'

type TaskDates = Pick<PlanTask, 'startDate' | 'dueDate'>

export function taskWindow(plan: ProjectPlan, { startDate, dueDate }: TaskDates) {
  const invalid = (startDate && !validDate(startDate)) || (dueDate && !validDate(dueDate))
  const reversed = !!(startDate && dueDate && startDate > dueDate)
  const first = startDate || dueDate
  const last = dueDate || startDate
  const start = first && first < plan.project.startDate ? first : plan.project.startDate
  const end = last && last > plan.project.endDate ? last : plan.project.endDate
  const extended =
    !invalid && !reversed && (start !== plan.project.startDate || end !== plan.project.endDate)
  return { start, end, extended, reversed, invalid: !!invalid }
}

// Only used by the two schedule editors after explicit consent. A schedule
// extension and its task are saved in the same revision. Keep intentional
// gaps, all interior period boundaries, and every other task date intact.
export function extendSchedule(plan: ProjectPlan, dates: TaskDates): ProjectPlan {
  const { start, end, extended } = taskWindow(plan, dates)
  if (!extended) return plan
  return {
    ...plan,
    project: { ...plan.project, startDate: start, endDate: end },
    periods: plan.periods.map((p, index) => {
      const earlier = index === 0 && start < plan.project.startDate
      const later = index === plan.periods.length - 1 && end > plan.project.endDate
      if (!earlier && !later) return p
      return { ...p, ...(earlier && { startDate: start }), ...(later && { endDate: end }) }
    }),
  }
}

// Declining the schedule change should keep an in-range date the user just
// typed. Clear the restored end (or start) if it would reverse this new range.
export function keepSchedule(
  plan: ProjectPlan,
  draft: TaskDates,
  previous: TaskDates,
  dependentsExtendPastEnd = false,
) {
  const within = (value?: string | null) =>
    !value || (value >= plan.project.startDate && value <= plan.project.endDate)
  const keepStart = within(draft.startDate)
  // A due date can fit on its own but push the last dependent past the end.
  // Restore that date too, leaving the user's choice to move dependents alone.
  const keepEnd = !dependentsExtendPastEnd && within(draft.dueDate)
  const startDate = keepStart ? draft.startDate : previous.startDate
  const dueDate = keepEnd ? draft.dueDate : previous.dueDate
  if (startDate && dueDate && startDate > dueDate) {
    if (keepStart && !keepEnd) return { startDate, dueDate: null }
    if (keepEnd && !keepStart) return { startDate: undefined, dueDate }
  }
  return { startDate, dueDate }
}
