import type { Translator } from '../../lib/i18n'
import { replaceTask } from '../../lib/subtasks.ts'
import type { ProjectPlan, PlanTask } from '@/lib/types'

// Rebuild once per immutable plan. Querying one card must not traverse every task.
export function indexPlan(plan: ProjectPlan) {
  const byId = new Map(plan.tasks.map((t) => [t.id, t]))
  const next = new Map<string, PlanTask[]>()
  const periods = new Map(plan.periods.map((p, index) => [p.id, { ...p, index }]))
  const goals = new Map(plan.goals.map((g, index) => [g.id, { ...g, index }]))
  const people = new Map(plan.people.map((p, index) => [p.id, { ...p, index }]))
  const counts = new Map(plan.periods.map((p) => [p.id, { count: 0, done: 0 }]))
  for (const task of plan.tasks) {
    const counter = counts.get(task.periodId)
    if (counter) {
      counter.count++
      if (task.status === 'done') counter.done++
    }
    for (const id of task.dependsOn) {
      const list = next.get(id) ?? []
      list.push(task)
      next.set(id, list)
    }
  }
  return { byId, next, periods, goals, people, counts }
}

export type BoardIndex = ReturnType<typeof indexPlan>

export function cardAction(task: PlanTask, index: BoardIndex, tr?: Translator) {
  if (task.status === 'done') {
    // Committed plans are DAGs. An active descendant must have an active direct parent.
    const lockedBy = (index.next.get(task.id) ?? []).filter((t) => t.status !== 'todo')
    if (!lockedBy.length) return null
    return tr
      ? tr('Mở lại “{0}” trước.', lockedBy[0].title)
      : 'Mở lại “' + lockedBy[0].title + '” trước.'
  }
  const waiting = task.dependsOn.filter((id) => index.byId.get(id)?.status !== 'done')
  if (!waiting.length) return null
  const names = waiting.map((id) => '“' + (index.byId.get(id)?.title ?? id) + '”').join(', ')
  return tr ? tr('Đang chờ {0}', names) : 'Đang chờ ' + names
}

export function moveTask(plan: ProjectPlan, task: PlanTask, milestones: string[]): ProjectPlan {
  const links = new Set(milestones)
  return {
    ...replaceTask(plan, task),
    milestones: plan.milestones.map((m) => {
      const linked = m.taskIds.includes(task.id)
      if (linked === links.has(m.id)) return m
      return {
        ...m,
        taskIds: linked ? m.taskIds.filter((id) => id !== task.id) : [...m.taskIds, task.id],
      }
    }),
  }
}

export function searchText(text: string) {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('vi')
    .replaceAll('đ', 'd')
}

export { timeLabel, periodLabel } from '../../lib/calendar-format.ts'

export function blockingTasks(plan: ProjectPlan, task: PlanTask): PlanTask[] {
  return task.dependsOn
    .map((id) => plan.tasks.find((candidate) => candidate.id === id))
    .filter((candidate): candidate is PlanTask => !!candidate && candidate.status !== 'done')
}

export function activeDependents(plan: ProjectPlan, id: string): PlanTask[] {
  const reverse = new Map<string, PlanTask[]>()
  for (const task of plan.tasks) {
    for (const dependency of task.dependsOn) {
      const list = reverse.get(dependency) ?? []
      list.push(task)
      reverse.set(dependency, list)
    }
  }
  const visited = new Set<string>([id])
  const queue = [id]
  const found: PlanTask[] = []
  while (queue.length) {
    const current = queue.shift()!
    for (const task of reverse.get(current) ?? []) {
      if (visited.has(task.id)) continue
      visited.add(task.id)
      queue.push(task.id)
      if (task.status !== 'todo') found.push(task)
    }
  }
  return found
}

export function toggleProblem(plan: ProjectPlan, task: PlanTask): string | null {
  if (task.status === 'done') {
    if (activeDependents(plan, task.id).length)
      return 'Có công việc tiếp theo đang làm hoặc đã xong. Hãy mở lại các việc đó trước.'
  } else {
    if (task.dependsOn.some((id) => !plan.tasks.some((candidate) => candidate.id === id)))
      return 'Có công việc tiền đề không còn tồn tại.'
    if (blockingTasks(plan, task).length) return 'Hoàn thành các công việc tiền đề trước.'
  }
  return null
}

export function taskEditProblem(plan: ProjectPlan, task: PlanTask): string | null {
  if (task.subtasks?.some(p=>[p.weight,p.minutes].some(n=>n!==undefined && (!Number.isInteger(n)||n<1||n>10000)))) return 'Nhập số nguyên từ 1 đến 10.000.'
  if (task.subtasks?.some((x) => !x.title.trim())) return 'Điền tên cho từng việc con.'
  if (
    task.subtasks?.some(
      (x) =>
        x.kind === 'slider' &&
        (!Number.isInteger(x.steps) || x.steps < 2 || x.steps > 10000 || x.steps < x.value),
    )
  )
    return 'Chọn từ 2 đến 10.000 nấc. Tổng số nấc cần bằng hoặc lớn hơn số đã làm.'
  if (!task.title.trim() || !task.description.trim() || !task.definitionOfDone.trim())
    return 'Cần tên, mô tả và tiêu chí hoàn thành công việc.'
  if (!plan.periods.some((p) => p.id === task.periodId) || !plan.goals.some((g) => g.id === task.goalId))
    return 'Kỳ hoặc mục tiêu không còn tồn tại.'
  if (task.assigneeIds.some((id) => !plan.people.some((p) => p.id === id)))
    return 'Có người phụ trách không còn tồn tại.'
  if (task.dependsOn.includes(task.id)) return 'Công việc không thể phụ thuộc chính nó.'
  const periodIndex = plan.periods.findIndex((p) => p.id === task.periodId)
  for (const id of task.dependsOn) {
    const dependency = plan.tasks.find((t) => t.id === id)
    if (!dependency) return 'Có công việc tiền đề không còn tồn tại.'
    if (plan.periods.findIndex((p) => p.id === dependency.periodId) > periodIndex)
      return 'Không thể phụ thuộc vào kỳ sau.'
  }
  const next = { ...plan, tasks: [...plan.tasks.filter((t) => t.id !== task.id), task] }
  const seen = new Set<string>()
  const pending = [...task.dependsOn]
  while (pending.length) {
    const id = pending.pop()!
    if (id === task.id) return 'Quan hệ phụ thuộc tạo thành chu trình.'
    if (seen.has(id)) continue
    seen.add(id)
    pending.push(...(next.tasks.find((t) => t.id === id)?.dependsOn ?? []))
  }
  if (
    task.status !== 'todo' &&
    (blockingTasks(next, task).length ||
      task.dependsOn.some((id) => !next.tasks.some((t) => t.id === id)))
  )
    return 'Việc đang làm hoặc đã xong cần tất cả tiền đề hoàn thành.'
  if (task.status !== 'done' && activeDependents(next, task.id).length)
    return 'Có việc tiếp theo đang làm hoặc đã xong. Hãy mở lại các việc đó trước.'
  const dependent = next.tasks.find(
    (t) =>
      t.dependsOn.includes(task.id) && next.periods.findIndex((p) => p.id === t.periodId) < periodIndex,
  )
  if (dependent) return 'Đổi kỳ sẽ khiến một việc tiếp theo phụ thuộc vào kỳ sau.'
  return null
}
