import type { Translator } from '../../lib/i18n'
import type { PlanTask, ProjectPlan, TaskStatus } from '@/lib/types'
import { score } from '../../lib/priority.ts'
import { searchText, type BoardIndex } from './board-logic.ts'

export const taskStateLabels = {
  ready: 'Sẵn sàng',
  in_progress: 'Đang làm',
  blocked: 'Đang chờ',
  done: 'Đã xong',
}
export const statusLabel = { todo: 'Chưa làm', in_progress: 'Đang làm', done: 'Đã xong' }
export const priorityLabel = { P0: 'P0 · Cao', P1: 'P1 · Vừa', P2: 'P2 · Thấp' }
export type StatusFilter = TaskStatus | 'all' | 'blocked' | 'ready' | 'late' | 'missing'
export const filterNames: Record<StatusFilter, string> = {
  all: 'Tất cả',
  ready: 'Làm được ngay',
  in_progress: statusLabel.in_progress,
  blocked: 'Đang chờ',
  done: statusLabel.done,
  todo: statusLabel.todo,
  late: 'Quá hạn',
  missing: 'Chưa ước lượng',
}
export const pct = (done: number, total: number) =>
  !total || !done ? 0 : done >= total ? 100 : Math.max(1, Math.min(99, Math.round((done * 100) / total)))
export const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(-2)
    .map((word) => Array.from(word)[0]?.toLocaleUpperCase('vi') ?? '')
    .join('')

export function waitingFor(t: PlanTask, index: BoardIndex) {
  return t.dependsOn.filter((id) => index.byId.get(id)?.status !== 'done')
}

export function isLate(t: PlanTask, today: string) {
  return t.status !== 'done' && !!t.dueDate && t.dueDate < today
}

export function taskState(t: PlanTask, index: BoardIndex) {
  if (t.status !== 'todo') return t.status
  return t.dependsOn.some((id) => index.byId.get(id)?.status !== 'done') ? 'blocked' : 'ready'
}

export function matches(t: PlanTask, index: BoardIndex, filter: StatusFilter, today: string) {
  switch (filter) {
    case 'all':
      return true
    case 'ready':
      return taskState(t, index) === 'ready'
    case 'blocked':
      return taskState(t, index) === 'blocked'
    case 'late':
      return isLate(t, today)
    case 'missing':
      return t.effortMinutes === null
    default:
      return t.status === filter
  }
}

export function taskText(t: PlanTask, lookup: BoardIndex, tr?: Translator) {
  const label = (value: string) => (tr ? tr.message(value) : value)
  return searchText(
    [
      t.id,
      t.title,
      t.description,
      t.definitionOfDone,
      t.priority,
      label(statusLabel[t.status]),
      label(filterNames[taskState(t, lookup)]),
      lookup.goals.get(t.goalId)?.name ?? '',
      lookup.periods.get(t.periodId)?.label ?? '',
      String(score(t.priority)),
      typeof t.priority === 'number' ? '' : label(priorityLabel[t.priority]),
      ...(t.subtasks ?? []).flatMap((x) => [x.title, x.unit ?? '', x.group ?? '']),
      t.workflow?.title ?? '',
      ...(t.workflow?.chains ?? []).map((c) => c.title),
      ...(t.workflow?.nodes ?? []).flatMap((n) => [
        n.title,
        n.instructions,
        n.input ?? '',
        n.output ?? '',
        n.criteria ?? '',
      ]),
      ...t.inputs.flatMap((i) => [i.title, i.details]),
      ...t.outputs.flatMap((i) => [i.title, i.details]),
      ...t.dependsOn.flatMap((id) => [id, lookup.byId.get(id)?.title ?? '']),
      ...t.assigneeIds.map((id) => lookup.people.get(id)?.name ?? ''),
    ].join(' '),
  )
}

const rank = { in_progress: 0, ready: 1, blocked: 2, done: 3 }
export type SortField = 'title' | 'status' | 'priority' | 'estimate' | 'owner' | 'due'
export type TaskOrder = { field: SortField; descending: boolean } | null

export function nextOrder(current: TaskOrder, field: SortField): TaskOrder {
  if (current?.field !== field) return { field, descending: false }
  return current.descending ? null : { field, descending: true }
}

// Sort the filtered view, never the project. Keep missing values at the end
// in either direction and retain the original order for equivalent values.
export function orderTasks(tasks: PlanTask[], lookup: BoardIndex, order: TaskOrder, locale: string) {
  if (!order) return tasks
  const { field, descending } = order
  const collator = new Intl.Collator(locale, { numeric: true, sensitivity: 'accent' })
  function value(task: PlanTask) {
    switch (field) {
      case 'title':
        return task.title
      case 'status':
        return rank[taskState(task, lookup)]
      case 'priority':
        return -score(task.priority)
      case 'estimate':
        return task.effortMinutes
      case 'due':
        return task.dueDate
      case 'owner':
        return (
          task.assigneeIds
            .map((id) => lookup.people.get(id)?.name)
            .filter(Boolean)
            .join(', ') || null
        )
    }
  }
  return tasks.map(task => ({ task, key: value(task) })).sort(({ key: a }, { key: b }) => {
    if (a === null || b === null) return Number(a === null) - Number(b === null)
    const result = typeof a === 'number' && typeof b === 'number'
      ? a - b
      : collator.compare(String(a), String(b))
    return descending ? -result : result
  }).map(({ task }) => task)
}

export function byAction(tasks: PlanTask[], index: BoardIndex, groupByPeriod = false) {
  const states = new Map(tasks.map((t) => [t.id, rank[taskState(t, index)]]))
  const periodOrder = (a: PlanTask, b: PlanTask) =>
    index.periods.get(a.periodId)!.index - index.periods.get(b.periodId)!.index
  return [...tasks].sort(
    (a, b) =>
      (groupByPeriod ? periodOrder(a, b) : 0) ||
      states.get(a.id)! - states.get(b.id)! ||
      periodOrder(a, b) ||
      (a.dueDate ?? '9999-99-99').localeCompare(b.dueDate ?? '9999-99-99') ||
      score(b.priority) - score(a.priority),
  )
}

export function groupSummary(tasks: PlanTask[]) {
  const goals = new Map<string, { total: number; done: number }>()
  const people = new Map<string, number>()
  for (const t of tasks) {
    const n = goals.get(t.goalId) ?? { total: 0, done: 0 }
    n.total++
    if (t.status === 'done') n.done++
    goals.set(t.goalId, n)
    for (const id of t.assigneeIds.length ? t.assigneeIds : [''])
      people.set(id, (people.get(id) ?? 0) + 1)
  }
  return { goals, people }
}

export function nextTask(plan: ProjectPlan, index: BoardIndex) {
  return byAction(plan.tasks, index).find((t) => t.status !== 'done' && !waitingFor(t, index).length)
}
