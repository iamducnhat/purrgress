import type { PlanTask, Subtask, Workflow } from './types.ts'
import type { Translator } from './i18n.ts'
import { inspectFlow, activeItems, complete } from './workflow.ts'

// Project cards receive only the counts and unit, never workflow instructions.
export type PartCount = {
  done: number
  total: number
  slider?: { value: number; steps: number; unit?: string | null } | null
}
export function partCount(all?: Subtask[], flow?: Workflow): PartCount | undefined {
  if (!all?.length) return
  const parts = activeItems(all, flow)
  const sliders = parts.filter((p) => p.kind === 'slider')
  const item =
    sliders.find((p) => p.value > 0 && p.value < p.steps) ??
    (sliders.length === 1 && sliders[0].value < sliders[0].steps ? sliders[0] : null)
  return {
    done: parts.filter(complete).length,
    total: parts.length,
    slider: item ? { value: item.value, steps: item.steps, unit: item.unit } : null,
  }
}

export function remaining(parts: PartCount | undefined | null, tr: Translator) {
  if (!parts?.total) return
  const item = parts.slider
  if (item)
    return item.unit
      ? tr('Còn {0} {1}', item.steps - item.value, item.unit)
      : item.value + '/' + item.steps
  return tr('{0}/{1} việc con đã xong', parts.done, parts.total)
}

export function progressLabel(task: PlanTask, tr: Translator) {
  if (!task.subtasks?.length) return
  const parts = activeItems(task.subtasks, task.workflow)
  const sliders = parts.filter((part) => part.kind === 'slider')
  const rest = parts.filter((part) => !complete(part))
  const count = tr('{0}/{1} việc con đã xong', parts.length - rest.length, parts.length)
  if (
    !sliders.length ||
    (sliders.length > 1 && !sliders.some((p) => p.value > 0 && p.value < p.steps))
  )
    return { text: count }
  const flow = task.workflow && inspectFlow(task.workflow, task.subtasks)
  const blocked = new Set(
    task.workflow?.nodes.flatMap((n) => (flow?.waiting(n.id).length ? n.partIds : [])),
  )
  const available = sliders.filter((p) => p.value < p.steps && !blocked.has(p.id))
  const active =
    available.find((p) => p.value > 0) ??
    available[0] ??
    (sliders.length === 1 && sliders[0].value === sliders[0].steps ? sliders[0] : null)
  if (!active) return { text: count }
  const others = rest.filter((p) => p.id !== active.id)
  const text = active.value + '/' + active.steps + (active.unit ? ' ' + active.unit : '')
  if (others.length === 1 && others[0].kind === 'check' && !blocked.has(others[0].id))
    return { text, pending: others[0].title, detail: active.title }
  return {
    text: others.length ? text + ' · ' + tr('Còn {0} phần khác', others.length) : text,
    detail: active.title,
  }
}
