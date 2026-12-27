import type { PlanTask, ProjectPlan, Subtask, TaskStatus } from './types'

import { flowIssue } from './workflow.ts'

export function rollup(items: Subtask[]): TaskStatus {
  if (items.length && items.every((item) => item.value === item.steps)) return 'done'
  return items.some((item) => item.value > 0) ? 'in_progress' : 'todo'
}

// Each child gets one vote. A 60-page translation and a 4-step proofread are
// parallel deliverables, not 64 interchangeable steps.
export function metrics(items: Subtask[]) {
  const done = items.filter((item) => item.value === item.steps).length
  const fraction =
    items.reduce((sum, item) => sum + item.value / item.steps, 0) / (items.length || 1)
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

export function replaceTask(plan: ProjectPlan, item: PlanTask): ProjectPlan {
  const tasks = plan.tasks.some((t) => t.id === item.id)
    ? plan.tasks.map((t) => (t.id === item.id ? item : t))
    : [...plan.tasks, item]
  return {
    ...plan,
    schemaVersion:
      plan.schemaVersion === '1.3' || typeof item.priority === 'number' || item.urgency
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
  return { ...task, subtasks, status: rollup(subtasks) }
}
