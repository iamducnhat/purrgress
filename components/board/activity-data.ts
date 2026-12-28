import type { Translator } from '../../lib/i18n'
import type { BoardIndex } from './board-logic'
import { affected, type TaskEvent } from '../../lib/task-history.ts'
import { todayInZone } from '../../lib/schedule.ts'
import { offsetDate } from '../../lib/planner-tools.ts'
import type { PlanTask, PlanPeriod } from '../../lib/types.ts'

export type Change = TaskEvent & { owners: string[]; day: string; task: PlanTask }
type Day = { changes: Change[]; due: PlanTask[]; finished: number }

// The project's change log and the reader's saved revisions use the same scale.
export const activityLevels = [1, 2, 3] as const
export function activityLevel(count: number) {
  return Math.min(count, activityLevels.length)
}

// A day with a single change and the history row should name the same event.
export function activityLabels(tr: Translator, lookup: BoardIndex) {
  const names = (people: string[]) =>
    people.length
      ? people
          .map((id) => lookup.people.get(id)?.name)
          .filter(Boolean)
          .join(', ')
      : tr('Chưa phân công')
  const verbs = {
    added: tr('Đã thêm việc'),
    logged: tr('Ghi nhận việc đã xong'),
    done: tr('Đã xong'),
    moved: tr('Đã đổi người phụ trách'),
    reopened: tr('Đã mở lại'),
    started: tr('Đã bắt đầu'),
    progress: tr('Cập nhật tiến độ'),
    dates: tr('Đã đổi lịch'),
    edited: tr('Đã sửa việc'),
  }
  return (item: TaskEvent, compact = false) => {
    const range = item.range
    const part = range && lookup.byId.get(item.id)?.subtasks?.find((p) => p.id === range.partId)
    const change =
      part && range
        ? part.title +
          ' · ' +
          range.before +
          ' → ' +
          range.after +
          '/' +
          range.steps +
          (part.unit ? ' ' + part.unit : '')
        : ''
    const verb =
      change && item.kind === 'progress'
        ? change
        : [verbs[item.kind], change].filter(Boolean).join(' · ')
    if (!lookup.people.size || (compact && !item.from)) return verb
    const handoff = (item.from ? names(item.from) + ' → ' : '') + names(item.people)
    return compact ? handoff : verb + ' · ' + handoff
  }
}

// The assignment is the unit of display. A handoff belongs to both rows, but
// is one change in the feed. It says nothing about who clicked or hours spent.
export function activityData(tasks: PlanTask[], events: TaskEvent[], zone: string) {
  const byId = new Map(tasks.map((task) => [task.id, task]))
  const rows = new Map<string, Map<string, Day>>()
  const days = new Map<number, string>()
  function cell(owner: string, day: string) {
    let row = rows.get(owner)
    if (!row) rows.set(owner, (row = new Map()))
    let value = row.get(day)
    if (!value) row.set(day, (value = { changes: [], due: [], finished: 0 }))
    return value
  }
  for (const t of tasks) {
    if (t.status === 'done' || !t.dueDate) continue
    for (const id of t.assigneeIds.length ? t.assigneeIds : ['']) cell(id, t.dueDate).due.push(t)
  }
  const changes: Change[] = []
  for (const item of events) {
    const task = byId.get(item.id)
    if (!task) continue
    let day = days.get(item.at)
    if (!day) days.set(item.at, (day = todayInZone(zone, new Date(item.at))))
    const entry = { ...item, task, day, owners: affected(item) }
    // Saves store a handoff before its status update. The feed reads newest
    // first, so a simultaneous completion must rejoin the project *after* it.
    const prior = changes.at(-1)
    if (
      prior?.kind === 'moved' &&
      prior.at === item.at &&
      prior.id === item.id &&
      item.kind !== 'moved'
    )
      changes.splice(changes.length - 1, 0, entry)
    else changes.push(entry)
    for (const id of entry.owners) {
      const value = cell(id, day)
      value.changes.push(entry)
      if (entry.kind === 'done' || entry.kind === 'logged') value.finished++
    }
  }
  return { rows, changes }
}

// A task can change assignee and finish in a single save. The two events
// have the same task and time. Neither identity depends on its row number.
export const eventKey = (item: TaskEvent) => item.at + '-' + item.kind + '-' + item.id

// Leave the last opened row mounted so the task sheet can restore focus
// after the edit inserts one or more changes above it.
export function historyPage<T extends TaskEvent>(changes: T[], size: number, anchor?: string) {
  const end = anchor ? changes.findIndex((item) => eventKey(item) === anchor) + 1 : 0
  return changes.slice(0, Math.max(size, end))
}

// Leave enough space to hit a day even at high zoom. The first track absorbs
// rounding, so each week always has seven equal, square units.
export function activityColumns(width: number) {
  const names =
    width <= 500
      ? Math.min(120, Math.max(74, width * 0.28))
      : width <= 675
        ? 104
        : Math.min(180, Math.max(115, width * 0.17))
  // Match .pg-heat in overview.css. The leading gap is part of each day's pitch.
  const pitch = 24 + (width <= 500 ? 3 : 4)
  const available = Math.max(0, width - names)
  return Math.min(112, Math.max(7, Math.floor(available / (pitch * 7)) * 7))
}

// Each row lists only the available columns. Column zero is the member filter,
// the remaining columns are dates. Empty days never become extra Tab stops.
export function moveInCalendar(
  rows: number[][],
  row: number,
  col: number,
  key: string,
  whole = false,
): [number, number] | undefined {
  const line = rows[row]
  if (!line?.includes(col)) return
  if (key === 'Home' || key === 'End') {
    const atStart = key === 'Home'
    if (whole) {
      row = atStart ? rows.findIndex((r) => r.length > 0) : rows.findLastIndex((r) => r.length > 0)
    }
    return [row, atStart ? rows[row][0] : rows[row].at(-1)!]
  }
  if (key === 'ArrowLeft' || key === 'ArrowRight') {
    const next = line[line.indexOf(col) + (key === 'ArrowLeft' ? -1 : 1)]
    return [row, next ?? col]
  }
  if (key !== 'ArrowUp' && key !== 'ArrowDown') return
  const step = key === 'ArrowUp' ? -1 : 1
  for (let i = row + step; i >= 0 && i < rows.length; i += step) {
    if (!rows[i].length) continue
    if (col === 0) return [i, rows[i][0]]
    const dates = rows[i].filter((c) => c > 0)
    if (!dates.length) return [i, rows[i][0]]
    return [i, dates.reduce((best, c) => (Math.abs(c - col) < Math.abs(best - col) ? c : best))]
  }
  return [row, col]
}

// Use real events and outstanding deadlines instead of projecting future activity.
// When paging over gaps, land on the nearest populated week. Keep a selected day
// visible when the number of columns changes (orientation, sidebar or zoom).
const earliest = '0001-01-01'
const latest = '9999-12-31'
function shift(date: string, delta: number) {
  if (delta < 0 && date < offsetDate(earliest, -delta)) return earliest
  if (delta > 0 && date > offsetDate(latest, -delta)) return latest
  return offsetDate(date, delta)
}
export function calendarWindow(
  today: string,
  count: number,
  period: PlanPeriod | undefined,
  rows: ReadonlyMap<string, ReadonlyMap<string, unknown>>,
  requested?: string,
  selected?: string,
  anchor: 'today' | 'last-update' = 'today',
) {
  const dates = [...new Set([...rows.values()].flatMap((row) => [...row.keys()]))].sort()
  const end = (first: string) => shift(first, count - 1)
  const ending = (last: string) => shift(last, 1 - count)
  const fit = (first: string) => (first > ending(latest) ? ending(latest) : first)
  const left = Math.floor(count * 0.62)
  const recent = dates.findLast((d) => d <= today)
  const future = dates.find((d) => d > today)
  const pivot =
    recent && recent < shift(today, -left)
      ? recent
      : !recent && future && future > end(today)
        ? future
        : today
  let start = shift(pivot, -left)
  if (period && (!recent || (recent >= period.startDate && recent <= period.endDate))) {
    if (start > ending(period.endDate)) start = ending(period.endDate)
    if (start < period.startDate) start = period.startDate
  }
  // Make full use of a short project. Leave room for the next open deadline
  // if it would otherwise fall just beyond the last displayed day.
  if (!period && dates.length && dates[0] > start && dates[0] < today && end(dates[0]) >= today)
    start = shift(dates[0], -Math.max(1, Math.floor(count * 0.08)))
  if (future && future > end(start) && ending(future) <= (recent ?? today)) start = ending(future)
  if (!period && dates.length) {
    // A future-only import should not open on several weeks of empty space.
    // Likewise, keep the last active day of a finished project on screen.
    const from = dates[0],
      through = dates.at(-1)!
    if (from > end(today)) start = from
    if (through < shift(today, -left)) start = ending(through)
    if (end(from) >= through) {
      if (start > from) start = from
      if (end(start) < through) start = ending(through)
    }
  }
  // A read-only snapshot has no upcoming changes. Even a seven-day screen
  // should open on the latest save, regardless of when the link is read.
  if (anchor === 'last-update' && dates.length) start = ending(dates.at(-1)!)
  let first = fit(requested ?? start)
  if (selected && (selected < first || selected > end(first)))
    first = fit(shift(selected, -Math.floor(count / 2)))
  const last = end(first)
  const before = dates.findLast((d) => d < first)
  const after = dates.find((d) => d > last)
  const previous = before && ending(shift(first, -count) > before ? before : shift(first, -1))
  const next = after && (after > end(shift(last, 1)) ? after : shift(last, 1))
  return { first, last, previous, next: next && fit(next) }
}

export type Point = { lane: number; owner: string; row: number }
export type Thread = {
  taskId: string
  start: Point
  end: Point
  owner: string
  type: 'open' | 'work' | 'transfer' | 'join'
}
export type Mark = Point & { kind: TaskEvent['kind']; previous?: boolean }

// Rows are newest first. The trunk is project state. A task's first work
// starts a branch, a reassignment changes lane and finishing rejoins the trunk.
// Never connect different task IDs solely because the same person owns both.
export type TimelineChange=Omit<Change,'task'> & {task:Pick<PlanTask,'title'>}
export function historyLayout(items: TimelineChange[], members: string[], capacity = 7) {
  const lines: Thread[] = []
  const marks: Mark[] = []
  const lanes = new Map<string, number>()
  const visible = new Set(items.flatMap((item) => item.owners))
  const roster = members.filter((id) => visible.has(id))
  // Give everyone a stable position when possible. On large teams the actual
  // task name, event and assignees remain visible even with limited lanes.
  roster.forEach((id, i) => lanes.set(id, (i % capacity) + 1))
  const active = new Map<string, Map<string, Point>>()
  const created = new Map<string, Point>()
  const occupied = new Map<number, string>()
  const orders = items.map((_, index) => index).reverse()
  const slot = (owner: string, task: string) => {
    const lane = lanes.get(owner) ?? 1
    if (!occupied.has(lane) || occupied.get(lane) === task) return lane
    for (let n = Math.min(capacity, roster.length) + 1; n <= capacity; n++)
      if (!occupied.has(n)) return n
    // Many parallel tasks on the same person can share their colour lane.
    return lane
  }
  for (const row of orders) {
    const event = items[row]
    const { id, kind, people } = event
    const connect = (start: Point, end: Point, owner: string, type: Thread['type']) => {
      lines.push({ taskId: id, start, end, owner, type })
    }
    const owners = people.length ? people : ['']
    const trunk = { lane: 0, owner: owners[0], row }
    const previous = active.get(id) ?? new Map<string, Point>()
    const root = created.get(id)
    if (kind === 'added') {
      created.set(id, trunk)
      marks.push({ ...trunk, kind })
      continue
    }
    if (kind === 'done' || kind === 'logged') {
      for (const point of previous.values()) {
        connect(point, trunk, point.owner, 'join')
        if (occupied.get(point.lane) === id) occupied.delete(point.lane)
      }
      if (kind === 'done' && root && !previous.size) {
        for (const owner of owners) {
          const middle = { owner, lane: slot(owner, id), row: (row + root.row) / 2 }
          connect(root, middle, owner, 'open')
          connect(middle, trunk, owner, 'join')
        }
      }
      marks.push({ ...trunk, kind })
      created.delete(id)
      active.delete(id)
      continue
    }
    if (kind === 'moved' && event.from) {
      for (const owner of event.from.length ? event.from : ['']) {
        if (!previous.has(owner) && !owners.includes(owner)) {
          const before = { owner, lane: slot(owner, id), row: row + 0.4 }
          if (root) connect(root, before, owner, 'open')
          previous.set(owner, before)
          marks.push({ ...before, kind, previous: true })
        }
      }
    }
    const next = new Map<string, Point>()
    const former = [...previous.values()].filter((p) => !owners.includes(p.owner))
    const added = owners.filter((owner) => !previous.has(owner))
    for (const owner of owners) {
      const prev = previous.get(owner)
      const lane = prev?.lane ?? slot(owner, id)
      const point = { lane, owner, row }
      if (prev) connect(prev, point, owner, 'work')
      else if (former.length) {
        const origin = former[Math.min(former.length - 1, added.indexOf(owner))]
        connect(origin, point, owner, 'transfer')
      } else if (kind === 'moved' && previous.size) {
        connect([...previous.values()][0], point, owner, 'transfer')
      } else {
        connect(root ?? { ...trunk, row: row + 0.42 }, point, owner, 'open')
      }
      next.set(owner, point)
      occupied.set(lane, id)
      marks.push({ ...point, kind })
    }
    for (const point of former) {
      if (added.length <= former.indexOf(point))
        connect(point, next.get(owners[0])!, owners[0], 'transfer')
      if (occupied.get(point.lane) === id && ![...next.values()].some((p) => p.lane === point.lane))
        occupied.delete(point.lane)
    }
    created.delete(id)
    active.set(id, next)
  }
  // A filtered view can contain just transfers between people. In that
  // case there is no intersection with the project lane to draw.
  const points = [...marks, ...lines.flatMap(({ start, end }) => [start, end])]
  const trunk = points.filter((p) => p.lane === 0).map((p) => p.row)
  const firstLane = points.length ? Math.min(...points.map((p) => p.lane)) : 0
  return {
    lines,
    marks,
    firstLane,
    width: Math.max(0, ...points.map((p) => p.lane)),
    trunk:
      trunk.length && Math.max(...trunk) > Math.min(...trunk)
        ? { from: Math.min(...trunk), to: Math.max(...trunk) }
        : null,
  }
}
