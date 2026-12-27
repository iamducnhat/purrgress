import type { PlanTask, Procedure, ProjectPlan } from './types.ts'
import { proposalLimit, stable, type Edit } from './changes.ts'

// A manually started task has no recorded units to carry into a new tracker.
// Keep it out of a batch instead of silently changing it to "to do". Its
// own task editor has a separate, explicit transition.
export function attachmentTargets(plan: ProjectPlan, scope: string[]) {
  const selected = new Set(scope)
  const tasks = plan.tasks.filter((task) => selected.has(task.id))
  const ready: PlanTask[] = [],
    manual: PlanTask[] = [],
    finished: PlanTask[] = []
  for (const task of tasks) {
    if (task.status === 'done') finished.push(task)
    else if (task.status === 'in_progress' && !task.subtasks?.length) manual.push(task)
    else ready.push(task)
  }
  return { ready, manual, finished }
}

export function periodTargets(plan: ProjectPlan, periodId: string) {
  return plan.tasks
    .filter((task) => (!periodId || task.periodId === periodId) && task.status !== 'done')
    .slice(0, 100)
    .map((task) => task.id)
}

// A repeated recipe describes separate edits. reviewChanges validates the
// whole draft and rekeys the steps, chains and controls once per task.
export function attachmentEdits(taskIds: string[], recipe: Procedure): Edit[] {
  if (!taskIds.length || new Set(taskIds).size !== taskIds.length) throw Error('invalid_patch')
  if (
    taskIds.length > 100 ||
    new TextEncoder().encode(JSON.stringify(recipe)).length * taskIds.length > proposalLimit
  )
    throw Error('size_limit')
  return taskIds.map((taskId) => ({ taskId, attach: recipe }))
}

// Only collapse the diff when all of its effects really are the same append.
// Never hide another change, a second append to the same task or a new task.
export function repeatedAttachment(edits: Edit[]): Procedure | undefined {
  if (edits.length < 2 || !('attach' in edits[0])) return
  const procedure = edits[0].attach
  const key = stable(procedure)
  const seen = new Set<string>()
  for (const e of edits) {
    if (
      !('attach' in e) ||
      seen.has(e.taskId) ||
      (e.attach !== procedure && stable(e.attach) !== key)
    )
      return
    seen.add(e.taskId)
  }
  return procedure
}
