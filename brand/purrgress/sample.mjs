// The board can show either end of the sample without knowing period IDs.
export function targetPeriod(plan, mode) {
  return plan.periods.at(mode === 'project' ? -1 : 0)?.id
}

// A preview always starts with exactly one open task in the chosen period.
// Neither the imported demo fixture nor the user's library is ever changed.
export function sample(plan, mode) {
  const chosen = targetPeriod(plan, mode)
  const remaining = plan.tasks.findLast((t) => t.periodId === chosen && t.status !== 'done')
  return {
    ...plan,
    tasks: plan.tasks.map((item) => {
      if (item === remaining || (mode !== 'project' && item.periodId !== chosen)) return item
      const next = { ...item, status: 'done' }
      if (item.subtasks) next.subtasks = item.subtasks.map((part) => ({ ...part, value: part.steps }))
      return next
    }),
  }
}

// The caller is responsible for saving the edit before triggering a response.
// A deletion, new project, unblocking event, or repeat save is not a completion.
export function completion(before, after, taskId) {
  if (!taskId) return null
  const prev = before.tasks.find((t) => t.id === taskId)
  const changed = after.tasks.find((t) => t.id === taskId)
  if (!prev || prev.status === 'done' || changed?.status !== 'done') return null
  if (after.tasks.every((t) => t.status === 'done')) return 'project'
  return after.tasks.every((t) => t.periodId !== changed.periodId || t.status === 'done')
    ? 'period'
    : null
}
