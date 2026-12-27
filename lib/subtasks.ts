import type { PlanTask, ProjectPlan, Subtask, TaskStatus, Workflow } from './types'

import { flowIssue, complete, activeItems } from './workflow.ts'

export function rollup(all: Subtask[], flow?: Workflow): TaskStatus {
  const items = activeItems(all, flow)
  if (items.length && items.every(complete)) return 'done'
  return items.some((item) => item.value > 0) ? 'in_progress' : 'todo'
}

// A 60-page translation and a four-step proofread count equally by default.
// Keep estimates fixed while progress changes, including on mixed templates.
export function weightOf(part: Subtask) {
  return part.weight ?? part.minutes ?? 1
}
export function metrics(all: Subtask[], flow?: Workflow) {
  const items = activeItems(all, flow)
  const done = items.filter(complete).length
  const totalWeight = items.reduce((sum, p) => sum + weightOf(p), 0)
  const fraction =
    items.reduce((sum, p) => sum + weightOf(p) * (complete(p) ? 1 : p.value / p.steps), 0) /
    (totalWeight || 1)
  const percent =
    done === items.length && items.length
      ? 100
      : !fraction
        ? 0
        : Math.max(1, Math.min(99, Math.round(fraction * 100)))
  return { done, total: items.length, fraction, percent }
}

export function sections(items: Subtask[]) {
  const groups = new Map<string, Subtask[]>()
  for (const item of items) {
    const key = item.group ?? ''
    const group = groups.get(key)
    if (group) group.push(item)
    else groups.set(key, [item])
  }
  return Array.from(groups, ([label, parts]) => ({ label, parts }))
}

export function needsV14(task: Pick<PlanTask, 'workflow' | 'subtasks'>) {
  return (
    task.subtasks?.some((p) => p.weight || p.minutes || p.kind === 'choice') ||
    task.workflow?.nodes.some((n) => n.when)
  )
}

export function replaceTask(plan: ProjectPlan, item: PlanTask): ProjectPlan {
  const tasks = plan.tasks.some((t) => t.id === item.id)
    ? plan.tasks.map((t) => (t.id === item.id ? item : t))
    : [...plan.tasks, item]
  return {
    ...plan,
    schemaVersion:
      plan.schemaVersion === '1.4' || needsV14(item)
        ? '1.4'
        : plan.schemaVersion === '1.3' || typeof item.priority === 'number' || item.urgency
          ? '1.3'
          : plan.schemaVersion === '1.2' || item.workflow || item.startDate
            ? '1.2'
            : item.subtasks || item.repeat
              ? '1.1'
              : plan.schemaVersion,
    tasks,
  }
}

export function advance(task: PlanTask, id: string, value: number): PlanTask {
  const parts = task.subtasks
  const found = parts?.find((part) => part.id === id)
  if (!parts || !found || !Number.isSafeInteger(value) || value < 0 || value > found.steps)
    throw new Error('Mốc tiến độ không hợp lệ.')
  if (found.value === value) return task
  const subtasks = parts.map((part) => (part.id === id ? { ...part, value } : part))
  if (task.workflow && flowIssue(task.workflow, subtasks)) throw new Error('workflow_blocked')
  return { ...task, subtasks, status: rollup(subtasks, task.workflow) }
}

// A whole task contributes at most one unit, even with several assignees.
// A plain "in progress" status never implies an arbitrary half-completed task.
export function progressUnits(
  tasks: readonly Pick<PlanTask, 'status' | 'subtasks' | 'workflow'>[],
) {
  return tasks.reduce(
    (sum, t) =>
      sum +
      (t.status === 'done'
        ? 1
        : t.status === 'in_progress' && t.subtasks?.length
          ? metrics(t.subtasks, t.workflow).fraction
          : 0),
    0,
  )
}
