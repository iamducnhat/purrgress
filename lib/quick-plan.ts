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

export function quickPlan(language: Language, name: string, lines: string): Result {
  const tr = translator(language)
  name = name.trim()
  if (!name) return { field: 'name', message: tr('Gõ tên dự án để bắt đầu.') }
  const titles = extractLines(lines).map(
    (line) => line.replace(/^(?:[-*•]\s+|\d+[.)]\s+)(?:\[ \]\s+)?/u, '').trim() || line,
  )
  if (!titles.length) return { field: 'tasks', message: tr('Thêm ít nhất một việc.') }
  if (titles.length > 2000) return { field: 'tasks', message: tr('Tối đa 2.000 việc mỗi dự án.') }
  const long = titles.findIndex((t) => [...t].length > 200)
  if (long >= 0) return { field: 'tasks', message: tr('Việc thứ {0} dài quá 200 ký tự.', long + 1) }
  const plan = basicPlan({
    ...newBrief(language),
    name,
    objective: name,
    criteria: tr('Hoàn thành tất cả công việc.'),
    cadence: 'phase',
    count: 1,
  })
  plan.tasks = titles.map((title, i) =>
    taskDefaults({
      id: 'task-' + (i + 1),
      title,
      description: '',
      definitionOfDone: '',
      periodId: plan.periods[0].id,
      goalId: plan.goals[0].id,
      priority: 'P1',
      status: 'todo',
      assigneeIds: [],
      dependsOn: [],
      inputs: [],
      outputs: [],
      dueDate: null,
      effortMinutes: null,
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
