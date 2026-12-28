import type { TaskEvent } from './task-history.ts'
import type { PlanTask } from './types.ts'
import { todayInZone } from './schedule.ts'
import { dayNumber, dayStamp } from './timeline.ts'
import { complete, inspectFlow } from './workflow.ts'

export type Pace = {
  part?: string
  // A named step has a finish estimate of its own, not a delivery date.
  stepTitle?: string
  unit?: string
  done: number
  total: number
  dates: string[]
  daily: number[]
  remaining: number
  days: number
  gain: number
  finish: string
  target?: string
}
// Only use retained activity for the current tasks. Inactive dates are counted,
// corrections subtract from the rate, and no forecast is a perfectly valid outcome.
export function pace(
  tasks: PlanTask[],
  events: TaskEvent[],
  zone: string,
  today: string,
  target?: string,
  part?: string,
): Pace | null {
  const end = dayNumber(today)
  if (!Number.isSafeInteger(end) || !tasks.length || !events.length) return null
  const ids = new Set(tasks.map((task) => task.id))
  const task = tasks[0]
  const counter =
    part && tasks.length === 1
      ? task.subtasks?.find((p) => p.id === part && p.kind === 'slider')
      : undefined
  if (part && !counter) return null
  if (counter && task.workflow && task.subtasks) {
    const state = inspectFlow(task.workflow, task.subtasks)
    const step = task.workflow.nodes.find((n) => n.partIds.includes(counter.id))
    if (step && (state.skipped.has(step.id) || state.waiting(step.id).length)) return null
  }
  const done = counter ? counter.value : tasks.filter((t) => t.status === 'done').length
  const total = counter ? counter.steps : tasks.length
  const remaining = total - done
  if (done <= 0 || remaining <= 0) return null
  const gains = new Map<number, number>()
  let previous = counter?.value
  const now = end * 86400000
  for (const e of events
    .filter((e) => ids.has(e.id) && e.at >= now - 30 * 86400000)
    .sort((a, b) => b.at - a.at)) {
    const day = dayNumber(todayInZone(zone, new Date(e.at)))
    if (day > end || day < end - 27) continue
    let change = 0
    if (counter) {
      const range = e.range
      if (!range || range.partId !== part) continue
      // Stop at a slider reset or change in scale. Older values are incomparable.
      if (range.steps !== counter.steps || range.after !== previous) break
      previous = range.before
      change = range.after - range.before
    } else if (e.kind === 'done' || e.kind === 'logged') change = 1
    else if (e.kind === 'reopened') change = -1
    if (change) gains.set(day, (gains.get(day) ?? 0) + change)
  }
  const positive = [...gains.keys()].filter((d) => gains.get(d)! > 0)
  if (positive.length < 3 || end - Math.max(...positive) > 6) return null
  const start = Math.min(...gains.keys())
  const days = 1 + end - start
  const daily = Array.from({ length: days }, (_, i) => gains.get(start + i) ?? 0)
  const gain = daily.reduce((a, b) => a + b, 0)
  if (gain <= 0 || gain > done) return null
  const span = Math.ceil((remaining * days) / gain)
  if (span > 365) return null
  const finish = dayStamp(end + span)
  return {
    done,
    total,
    dates: daily.map((_, i) => dayStamp(start + i)),
    daily,
    remaining,
    days,
    gain,
    finish,
    target,
    ...(counter ? { part, unit: counter.unit } : {}),
    ...(counter && (task.workflow || (task.subtasks?.length ?? 0) > 1)
      ? { stepTitle: counter.title }
      : {}),
  }
}

export type PaceTrial = {
  end: string
  step?: { part: string; title: string; finish: string }
}

// A forecast covers just one counter. Keep parallel work, unmade decisions
// and optional revisions visible without assigning them an imaginary duration.
export function remainingSteps(task: PlanTask, estimated: string) {
  const parts = task.subtasks ?? []
  const flow = task.workflow
  const state = flow && inspectFlow(flow, parts)
  const pending = (item: typeof parts[number]) => item.id !== estimated && !complete(item)
  const steps = (state?.independent ?? parts)
    .filter(pending).map(part => ({ title: part.title, conditional: false }))
  if (!flow || !state) return steps
  for (const node of flow.nodes) {
    if (state.skipped.has(node.id)) continue
    const rest = state.parts(node).filter(pending)
    if (!rest.length) continue
    const conditional = !!node.when && !state.done.has(node.when.step)
    if (node.partIds.includes(estimated)) {
      steps.push(...rest.map(part => ({ title: part.title, conditional })))
    } else steps.push({ title: node.title, conditional })
  }
  return steps
}

// A single counter covers the entire task. For a workflow, keep the original
// deadline until the user budgets time for the other steps. A step finishing
// on the deadline itself may already leave no time for review.
export function paceTrial(forecast?: Pace | null): PaceTrial | undefined {
  if (!forecast?.part || !forecast.target || forecast.finish < forecast.target) return
  if (forecast.stepTitle !== undefined) {
    return {
      end: forecast.target,
      step: { part: forecast.part, title: forecast.stepTitle, finish: forecast.finish },
    }
  }
  if (forecast.finish > forecast.target) return { end: forecast.finish }
}

export function taskPace(task: PlanTask, events: TaskEvent[], zone: string, today: string) {
  if (task.status !== 'in_progress' || !task.subtasks?.length) return null
  const ids = new Set(
    events
      .filter((e) => e.id === task.id && e.range)
      .sort((a, b) => b.at - a.at)
      .map((e) => e.range!.partId),
  )
  for (const id of ids) {
    const item = pace([task], events, zone, today, task.dueDate ?? undefined, id)
    if (item) return item
  }
  return null
}

// Build once per update, not once per task on every keystroke. A forecast
// describes a single counter. A date beside a multi-step task would sound
// like a promise about the entire workflow, including any future review.
export function counterForecasts(
  tasks: PlanTask[], events: TaskEvent[], zone: string, today: string,
) {
  const forecasts = new Map<string, Pace>()
  if (events.length < 3) return forecasts
  const history = new Map<string, TaskEvent[]>()
  for (const task of tasks) {
    if (task.status === 'in_progress' && !task.workflow && task.subtasks?.length === 1 &&
        task.subtasks[0].kind === 'slider') history.set(task.id, [])
  }
  if (!history.size) return forecasts
  for (const event of events) if (event.range) history.get(event.id)?.push(event)
  for (const task of tasks) {
    const changes = history.get(task.id)
    if (!changes || changes.length < 3) continue
    const prediction = taskPace(task, changes, zone, today)
    if (prediction) forecasts.set(task.id, prediction)
  }
  return forecasts
}
