import type { PlanRequest } from './proposal.ts'

// Use a single projection for the operator's request and the user's disclosure.
export function platformContext(input: PlanRequest) {
  const { base, constraints, excerpts } = input
  return {
    ...base.project,
    constraints,
    referenceExcerpt: excerpts,
    goals: base.goals.map(({ name, successCriteria }) => ({ name, successCriteria })),
    periods: base.periods.map(({ label, startDate, endDate }) => ({ label, startDate, endDate })),
    people: base.people.map(({ role, capacityMinutesPerWeek }) => ({ role, capacityMinutesPerWeek })),
    milestones: base.milestones.map((m) => ({
      name: m.name,
      criteria: m.criteria,
      dueDate: m.dueDate,
      period: base.periods.findIndex((p) => p.id === m.periodId) + 1,
    })),
  }
}
