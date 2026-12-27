import { basicPlan, extractLines, newBrief } from './intake.ts'
import { translator } from './i18n.ts'
import { validateProjectPlan } from './plan-validation.ts'
import type { Language } from './languages'
import type { PlanTask, ProjectPlan } from './types'

export function taskDefaults(task: PlanTask): PlanTask {
  const title = task.title.trim()
  return {
    ...task,
    title,
    description: task.description.trim() ? task.description : title,
    definitionOfDone: task.definitionOfDone.trim() ? task.definitionOfDone : title,
  }
}

type Result = { plan: ProjectPlan } | { field: 'name' | 'tasks'; message: string }
type Placement = Pick<PlanTask, 'periodId' | 'goalId'> & { memberId?: string | null }

export function newTask({ periodId, goalId, memberId }: Placement, after?: PlanTask): PlanTask {
  return {
    id: 'task-' + crypto.randomUUID().replaceAll('-', ''),
    title: '',
    description: '',
    definitionOfDone: '',
    periodId: after?.periodId ?? periodId,
    goalId: after?.goalId ?? goalId,
    priority: 'P1',
    status: 'todo',
    assigneeIds: memberId && !after ? [memberId] : [],
    dependsOn: after ? [after.id] : [],
    inputs: [],
    outputs: [],
    dueDate: null,
    effortMinutes: null,
  }
}

// A pasted checklist can include work already done. Explicit boxes take
// precedence over the default for a plain line, including an unchecked box.
export function readTasks(
  language: Language,
  text: string,
  done = false,
  existing = 0,
): { items: Pick<PlanTask, 'title' | 'status'>[] } | { message: string } {
  const tr = translator(language)
  const lines = extractLines(text.replace(/\r\n?/g, '\n'))
  if (lines.length + existing > 2000) return { message: tr('Tối đa 2.000 việc mỗi dự án.') }
  const items: Pick<PlanTask, 'title' | 'status'>[] = []
  for (const [i, line] of lines.entries()) {
    const bullet = line.replace(/^(?:[-*•+]\s+|\d+[.)]\s+)/u, '')
    const marker = /^\[([ xX])\]\s+(.+)$/u.exec(bullet)
    const title = (marker?.[2] ?? bullet).trim()
    if ([...title].length > 200) return { message: tr('Việc thứ {0} dài quá 200 ký tự.', i + 1) }
    items.push({ title, status: (marker ? marker[1] !== ' ' : done) ? 'done' : 'todo' })
  }
  return { items }
}

export function appendTasks(
  plan: ProjectPlan,
  language: Language,
  text: string,
  placement: Placement,
  done: boolean,
): { plan: ProjectPlan; added: PlanTask[] } | { message: string } {
  const input = readTasks(language, text, done, plan.tasks.length)
  if ('message' in input) return input
  if (!input.items.length) return { message: translator(language)('Thêm ít nhất một việc.') }
  const added = input.items.map((item) => taskDefaults({ ...newTask(placement), ...item }))
  const next = { ...plan, tasks: [...plan.tasks, ...added] }
  const checked = validateProjectPlan(next)
  if (!checked.plan) {
    const tr = translator(language)
    const issue = checked.issues.find((i) => i.severity === 'error')
    return { message: issue ? tr.issue(issue.message) : tr('Không thể lưu kế hoạch.') }
  }
  return { plan: next, added }
}

export function quickPlan(language: Language, name: string, lines: string): Result {
  const tr = translator(language)
  name = name.trim()
  if (!name) return { field: 'name', message: tr('Gõ tên dự án để bắt đầu.') }
  const input = readTasks(language, lines)
  if ('message' in input) return { field: 'tasks', message: input.message }
  const plan = basicPlan({
    ...newBrief(language),
    name,
    objective: name,
    criteria: tr('Hoàn thành tất cả công việc.'),
    cadence: 'phase',
    count: 1,
  })
  plan.tasks = input.items.map((item, i) =>
    taskDefaults({
      ...newTask({ periodId: plan.periods[0].id, goalId: plan.goals[0].id }),
      ...item,
      id: 'task-' + (i + 1),
    }),
  )
  const checked = validateProjectPlan(plan)
  if (checked.plan) return { plan: checked.plan }
  const issue = checked.issues.find((i) => i.severity === 'error')
  return {
    field: issue?.path === '/project/name' ? 'name' : 'tasks',
    message: issue ? tr.issue(issue.message) : tr('Không thể lưu kế hoạch.'),
  }
}
