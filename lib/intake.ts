import { LocalizedError } from './i18n.ts'
import { briefHeadings, briefInstructions } from './brief-instructions.ts'
import type { Language } from './languages'
import type { Cadence, PlanGoal, PlanMilestone, PlanPeriod, PlanPerson, ProjectPlan } from './types'
import { makePeriods, todayInZone } from './schedule.ts'

export type Brief = {
  name: string
  objective: string
  criteria: string
  language: Language
  timeZone: string
  startDate: string
  endDate: string
  cadence: Cadence
  count: number
  sprintDays: number
  alignMonday: boolean
  labels: string[]
  retained?: string[]
  custom: PlanPeriod[]
  people: PlanPerson[]
  goals: PlanGoal[]
  milestones: PlanMilestone[]
  documents: string
  constraints: string
}

export function blankMember(): PlanPerson {
  return {
    id: 'person-' + crypto.randomUUID().slice(0, 12),
    name: '',
    role: '',
    capacityMinutesPerWeek: null,
  }
}

export function blankMilestone(periodId: string): PlanMilestone {
  return {
    id: 'm-' + crypto.randomUUID().slice(0, 12),
    periodId,
    name: '',
    criteria: '',
    dueDate: null,
    taskIds: [],
  }
}

export function newBrief(language: Language = 'vi'): Brief {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const timeZone = !zone || zone === 'Asia/Saigon' ? 'Asia/Ho_Chi_Minh' : zone
  const startDate = todayInZone(timeZone)
  const endDate = new Date(Date.parse(startDate + 'T00:00:00Z') + 27 * 86400000)
    .toISOString()
    .slice(0, 10)
  return {
    name: '',
    objective: '',
    criteria: '',
    language,
    timeZone,
    startDate,
    endDate,
    cadence: 'week',
    count: 3,
    sprintDays: 14,
    alignMonday: false,
    labels: [],
    custom: [],
    people: [],
    goals: [],
    milestones: [],
    documents: '',
    constraints: '',
  }
}

export function extractLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
}

export function periodsForBrief(brief: Brief) {
  const { startDate, endDate, language, cadence, custom, sprintDays, count, alignMonday, labels } =
    brief
  const options = { startDate, endDate, language, cadence }
  if (cadence === 'custom') return makePeriods({ ...options, custom })
  const periods = makePeriods({
    ...options,
    ...(cadence === 'week' ? { alignMonday } : {}),
    ...(cadence === 'sprint' ? { sprintDays } : {}),
    ...(cadence === 'phase' ? { count } : {}),
  })
  const reserved = new Set(brief.retained ?? [])
  return periods.map((item, i) => {
    let id = brief.retained?.[i]
    if (!id) {
      id = item.id
      let suffix = 0
      while (reserved.has(id)) id = item.id + '-' + ++suffix
    }
    reserved.add(id)
    return { ...item, id, label: labels[i]?.trim() || item.label }
  })
}

export function basicPlan(brief: Brief): ProjectPlan {
  const successCriteria = extractLines(brief.criteria)
  const project = {
    name: brief.name.trim(),
    objective: brief.objective.trim(),
    successCriteria,
    language: brief.language,
    timeZone: brief.timeZone.trim(),
    startDate: brief.startDate,
    endDate: brief.endDate,
    cadence: brief.cadence,
  }
  return {
    schemaVersion: '1.0',
    project,
    periods: periodsForBrief(brief),
    people: brief.people,
    goals: brief.goals.length
      ? brief.goals
      : [{ id: 'goal-1', name: project.name, successCriteria: successCriteria[0] ?? '' }],
    milestones: brief.milestones,
    tasks: [],
  }
}

export function promptForPlan(
  prompt: string,
  plan: ProjectPlan,
  brief: Brief,
  shareNotes: boolean,
) {
  // Replace the fill-in line only. Retain all schema and tracking rules, even
  // in an older prompt that has the tracking section below that line.
  const field = new RegExp(
    '^(' + Object.values(briefHeadings).join('|') + ')\\r?\\n\\[[^\\r\\n]*\\]\\s*',
    'm',
  )
  const base = prompt.replace(field, '').trim()
  const selected = {
    plan,
    constraints: brief.constraints.trim(),
    ...(shareNotes ? { sourceExcerpts: [{ id: 'D1', text: brief.documents }] } : {}),
  }
  return [
    base,
    '',
    briefHeadings[brief.language],
    briefInstructions[brief.language],
    JSON.stringify(selected, null, 2),
  ].join('\n')
}

// A file can supply arbitrary period IDs and calendars. Match calendar dates
// before choosing a generation method so editing a name never moves tasks.
export function briefForEditing(plan: ProjectPlan): Brief {
  const p = plan.project
  const first = plan.periods[0]
  const brief: Brief = {
    ...newBrief(),
    name: p.name,
    objective: p.objective,
    criteria: p.successCriteria.join('\n'),
    language: p.language,
    timeZone: p.timeZone,
    startDate: p.startDate,
    endDate: p.endDate,
    cadence: p.cadence,
    labels: plan.periods.map((period) => period.label),
    count: plan.periods.length,
    retained: plan.periods.map((t) => t.id),
    people: plan.people,
    goals: plan.goals,
    milestones: plan.milestones,
    custom: [],
  }
  if (p.cadence === 'sprint')
    brief.sprintDays = 1 + (Date.parse(first.endDate) - Date.parse(first.startDate)) / 86400000
  function matching() {
    try {
      const generated = periodsForBrief(brief)
      return (
        generated.length === plan.periods.length &&
        generated.every(
          (t, i) =>
            t.startDate === plan.periods[i].startDate && t.endDate === plan.periods[i].endDate,
        )
      )
    } catch {
      return false
    }
  }
  if (p.cadence === 'week' && !matching()) brief.alignMonday = true
  if (p.cadence === 'custom' || !matching()) {
    brief.cadence = 'custom'
    brief.custom = plan.periods
  }
  return brief
}

export function revisePlan(before: ProjectPlan, brief: Brief): ProjectPlan {
  const next = basicPlan(brief)
  if (before.project.successCriteria.join('\n') === brief.criteria)
    next.project.successCriteria = before.project.successCriteria
  if (
    next.periods.length === before.periods.length &&
    next.periods.every(
      (t, i) =>
        t.id === before.periods[i].id &&
        t.startDate === before.periods[i].startDate &&
        t.endDate === before.periods[i].endDate,
    )
  ) {
    if (brief.cadence === 'custom') next.project.cadence = before.project.cadence
  }
  for (const key of ['objective', 'name'] as const)
    if (before.project[key] === brief[key]) next.project[key] = brief[key]
  const people = new Set(next.people.map((p) => p.id))
  const goals = new Set(next.goals.map((g) => g.id))
  const periods = new Set(next.periods.map((p) => p.id))
  for (const task of before.tasks) {
    const missing = task.assigneeIds.find((id) => !people.has(id))
    if (missing) {
      const name = before.people.find((p) => p.id === missing)?.name
      throw new LocalizedError((tr) =>
        tr('“{0}” vẫn được giao cho {1}. Hãy đổi người phụ trách trước.', task.title, name),
      )
    }
    if (!goals.has(task.goalId))
      throw new LocalizedError((tr) =>
        tr(
          '“{0}” vẫn thuộc mục tiêu vừa bỏ. Hãy chuyển việc này sang mục tiêu khác trước.',
          task.title,
        ),
      )
    if (!periods.has(task.periodId))
      throw new LocalizedError((tr) =>
        tr('“{0}” nằm trong kỳ vừa bỏ. Hãy chuyển việc này sang kỳ khác trước.', task.title),
      )
    if (
      task.dueDate &&
      (task.dueDate < next.project.startDate || task.dueDate > next.project.endDate)
    )
      throw new LocalizedError((tr) => tr('Hạn của “{0}” nằm ngoài lịch mới.', task.title))
  }
  for (const gate of next.milestones) {
    if (!periods.has(gate.periodId))
      throw new LocalizedError((tr) => tr('Chọn lại kỳ cho mốc “{0}”.', gate.name))
    if (
      gate.dueDate &&
      (gate.dueDate < next.project.startDate || gate.dueDate > next.project.endDate)
    )
      throw new LocalizedError((tr) => tr('Hạn của mốc “{0}” nằm ngoài lịch mới.', gate.name))
  }
  return { ...next, schemaVersion: before.schemaVersion, tasks: before.tasks }
}
