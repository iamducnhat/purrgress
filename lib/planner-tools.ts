import type { ProjectPlan, PlanTask } from './types'
import { todayInZone } from './schedule.ts'
import { validateProjectPlan } from './plan-validation.ts'

const day = 86400000
function epoch(stamp: string) {
  const n = Date.parse(stamp + 'T00:00:00Z')
  if (
    !Number.isFinite(n) ||
    new Date(n).toISOString().slice(0, 10) !== stamp ||
    stamp.startsWith('0000')
  )
    throw new RangeError('date')
  return n
}
export function offsetDate(stamp: string, days: number) {
  const shifted = new Date(epoch(stamp) + day * days).toISOString()
  if (shifted[10] !== 'T' || shifted.startsWith('0000')) throw new RangeError('date')
  return shifted.slice(0, 10)
}

function reset(task: PlanTask): PlanTask {
  return {
    ...task,
    status: 'todo',
    ...(task.subtasks ? { subtasks: task.subtasks.map((p) => ({ ...p, value: 0 })) } : {}),
  }
}

export function fromTemplate(source: ProjectPlan, name: string, start: string) {
  const delta = (epoch(start) - epoch(source.project.startDate)) / day
  const shift = (stamp: string) => offsetDate(stamp, delta)
  const plan: ProjectPlan = {
    ...source,
    project: {
      ...source.project,
      name: name.trim(),
      objective:
        source.project.objective === source.project.name ? name.trim() : source.project.objective,
      startDate: start,
      endDate: shift(source.project.endDate),
    },
    periods: source.periods.map((p) => ({
      ...p,
      startDate: shift(p.startDate),
      endDate: shift(p.endDate),
    })),
    tasks: source.tasks.map((t) => ({
      ...reset(t),
      ...(t.startDate ? { startDate: shift(t.startDate) } : {}),
      dueDate: t.dueDate && shift(t.dueDate),
    })),
    milestones: source.milestones.map((m) => ({ ...m, dueDate: m.dueDate && shift(m.dueDate) })),
  }
  const result = validateProjectPlan(plan)
  if (!result.plan) throw new RangeError('template')
  return structuredClone(result.plan)
}

// Moving the recurrence to the new task makes completion followed by reopen/redo idempotent.
export function withNextOccurrence(
  before: ProjectPlan,
  after: ProjectPlan,
  id = () => 'repeat-' + crypto.randomUUID(),
): ProjectPlan {
  if (!after.tasks.some((t) => t.repeat && t.status === 'done')) return after
  const old = new Map(before.tasks.map((t) => [t.id, t]))
  const created: PlanTask[] = []
  const tasks = after.tasks.map((t) => {
    if (!t.repeat || t.status !== 'done' || !t.dueDate || old.get(t.id)?.status === 'done') return t
    const { repeat, ...finished } = t
    const distance = repeat === 'weekly' ? 7 : 1
    if (epoch(t.dueDate) + distance * day <= epoch(after.project.endDate)) {
      const dueDate = offsetDate(t.dueDate, distance)
      const current = after.periods.findIndex((p) => p.id === t.periodId)
      // A project may have unallocated days after its last named period.
      // Keep that deadline in the last column instead of dropping the occurrence.
      const next =
        after.periods.find((p, i) => i >= current && p.endDate >= dueDate) ?? after.periods.at(-1)
      if (next)
        created.push({
          ...reset(t),
          ...(t.startDate ? { startDate: offsetDate(t.startDate, distance) } : {}),
          id: id(),
          dueDate,
          periodId: next.id,
        })
    }
    return finished
  })
  return { ...after, tasks: [...tasks, ...created] }
}

export function dueWork(plan: ProjectPlan, now = new Date()) {
  const today = todayInZone(plan.project.timeZone, now)
  const done = new Set(plan.tasks.filter((t) => t.status === 'done').map((t) => t.id))
  return plan.tasks
    .filter((t) => t.dueDate && t.dueDate <= today && !done.has(t.id))
    .map((t) => ({
      task: t,
      late: t.dueDate! < today,
      blocked: t.dependsOn.some((key) => !done.has(key)),
    }))
}

export function restoreDeleted(plan: ProjectPlan, task: PlanTask, index: number) {
  if (plan.tasks.some((t) => t.id === task.id)) return null
  const tasks = plan.tasks.slice()
  tasks.splice(index, 0, task)
  return validateProjectPlan({ ...plan, tasks }).plan
}

// RFC 5545 uses CRLF, and folds lines by UTF-8 octets, never by UTF-16 code unit.
const escapeText = (s: string) =>
  s
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\n|\r/g, '\\n')
    .replace(/[;,]/g, '\\$&')
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '')
function fold(line: string) {
  const encoder = new TextEncoder()
  let size = 0,
    out = ''
  for (const ch of line) {
    const n = encoder.encode(ch).length
    if (size + n > 75) {
      out += '\r\n '
      size = 1
    }
    out += ch
    size += n
  }
  return out
}
export function calendarFile(plan: ProjectPlan, key: string, now = new Date()) {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Purrgress//Project calendar//EN',
    'CALSCALE:GREGORIAN',
  ]
  const stamp = now
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '')
  const event = (id: string, title: string, date: string | null, kind: 'task' | 'milestone') => {
    if (!date) return
    epoch(date)
    lines.push(
      'BEGIN:VEVENT',
      'UID:' +
        encodeURIComponent(key) +
        '.' +
        kind +
        '.' +
        encodeURIComponent(id) +
        '@purrgress.app',
      'DTSTAMP:' + stamp,
      'DTSTART;VALUE=DATE:' + date.replaceAll('-', ''),
      'SUMMARY:' + escapeText((kind === 'milestone' ? '⚑ ' : '') + title),
      'DESCRIPTION:' + escapeText(plan.project.name),
      'TRANSP:TRANSPARENT',
      'END:VEVENT',
    )
  }
  for (const t of plan.tasks) event(t.id, t.title, t.dueDate, 'task')
  for (const m of plan.milestones) event(m.id, m.name, m.dueDate, 'milestone')
  lines.push('END:VCALENDAR')
  return lines.map(fold).join('\r\n') + '\r\n'
}
