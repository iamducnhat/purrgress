import { parseData } from './plan-validation.ts'
import type { PlanTask } from './types'

export const oldSidebarKey = 'progress-tracker:compact-sidebar'
export const displayKey = 'purrgress:display:1'
export const format = 'purrgress.display/1'
export const views = ['list', 'eisenhower', 'gantt', 'map', 'io'] as const
export const columns = ['priority', 'due', 'owner', 'estimate'] as const
export const levels = ['auto', 'show', 'hide'] as const
export const presetNames = ['simple', 'balanced', 'full'] as const
export const switches = ['eisenhower', 'gantt', 'map', 'io', 'assistant', 'workflows'] as const
export type View = (typeof views)[number]
export type Column = (typeof columns)[number]
export type Level = (typeof levels)[number]
export type Switch = (typeof switches)[number]
export type Preset = (typeof presetNames)[number]
export type Display = Record<Column, Level> &
  Record<Switch, boolean> & {
    start: 'auto' | View
    compactSidebar: boolean
    density: 'regular' | 'compact'
  }
export type DisplayPatch = Partial<Display>
const allViews = {
  eisenhower: true,
  gantt: true,
  map: true,
  io: true,
  assistant: true,
  workflows: true,
}
export const presets: Record<Preset, Display> = {
  simple: {
    start: 'auto',
    compactSidebar: false,
    density: 'compact',
    priority: 'auto',
    due: 'auto',
    owner: 'auto',
    estimate: 'hide',
    eisenhower: true,
    gantt: false,
    map: false,
    io: false,
    assistant: false,
    workflows: false,
  },
  balanced: {
    start: 'auto',
    compactSidebar: false,
    density: 'regular',
    priority: 'auto',
    due: 'auto',
    owner: 'auto',
    estimate: 'auto',
    ...allViews,
  },
  full: {
    start: 'list',
    compactSidebar: false,
    density: 'regular',
    priority: 'show',
    due: 'show',
    owner: 'show',
    estimate: 'show',
    ...allViews,
  },
}
export const defaults = presets.balanced
export const displayFields = [
  'start',
  'density',
  'compactSidebar',
  ...columns,
  ...switches,
] as const
export const available = (config: Display, view: View) => view === 'list' || config[view]

export function mergeDisplay(base: Display, patch: DisplayPatch): Display {
  const next = { ...base, ...patch }
  const { start } = next
  if (start !== 'auto' && start !== 'list' && !next[start]) {
    if (patch.start === start) next[start] = true
    else next.start = 'auto'
  }
  return next
}
export function changedFields(base: Display, next: Display) {
  return displayFields.filter((k) => base[k] !== next[k])
}
export function matchingPreset(settings: Display) {
  return presetNames.find((k) => !changedFields(presets[k], settings).length)
}

function object(v: unknown): v is Record<string, unknown> {
  return (
    !!v &&
    typeof v === 'object' &&
    !Array.isArray(v) &&
    (Object.getPrototypeOf(v) === Object.prototype || Object.getPrototypeOf(v) === null)
  )
}
// Validate suggestions independently in both the client and the MCP server.
// Stick to a closed vocabulary of booleans and short enums. Never follow a
// redirect, run actions or take project/storage/account settings from a link.
export function checkedPatch(value: unknown): DisplayPatch {
  if (!object(value) || Object.keys(value).length === 0) throw Error('invalid_settings')
  for (const [key, v] of Object.entries(value)) {
    const valid =
      key === 'start'
        ? ['auto', ...views].includes(v as string)
        : key === 'density'
          ? v === 'regular' || v === 'compact'
          : (columns as readonly string[]).includes(key)
            ? levels.includes(v as Level)
            : (key === 'compactSidebar' || (switches as readonly string[]).includes(key)) &&
              typeof v === 'boolean'
    if (!valid) throw Error('invalid_settings')
  }
  const p = value as DisplayPatch
  if (p.start && p.start !== 'auto' && p.start !== 'list' && p[p.start] === false)
    throw Error('invalid_settings')
  return { ...p }
}
export function displayText(patch: DisplayPatch) {
  return JSON.stringify({ format, settings: checkedPatch(patch) })
}
export function displayLink(patch: DisplayPatch) {
  return '#display=' + encodeURIComponent(displayText(patch))
}
export function readDisplay(input: string): DisplayPatch {
  let source = input.trim()
  if (source.length > 4096) throw Error('invalid_settings')
  if (/^https?:\/\//.test(source)) {
    const url = new URL(source)
    const loopback = url.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(url.hostname)
    if (
      url.username ||
      url.password ||
      (!loopback &&
        ![
          'https://purrgress.app',
          'https://www.purrgress.app',
          'https://iamducnhat.github.io',
        ].includes(url.origin))
    )
      throw Error('invalid_settings')
    source = url.hash
  }
  if (source.startsWith('#display=')) source = decodeURIComponent(source.slice(9))
  const doc = parseData(source, 2048)
  if (!object(doc) || doc.format !== format || Object.keys(doc).length !== 2)
    throw Error('invalid_settings')
  return checkedPatch(doc.settings)
}
export function savedDisplay(text: string | null, legacySidebar?: string | null): Display {
  const fallback = legacySidebar === '1' ? { ...defaults, compactSidebar: true } : defaults
  if (text) {
    try {
      return mergeDisplay(fallback, readDisplay(text))
    } catch {
      /* Ignore invalid preferences only. */
    }
  }
  return fallback
}

export type VisibleColumns = Record<Column, boolean>
export const allColumns: VisibleColumns = { priority: true, owner: true, due: true, estimate: true }
export function visibleColumns(config: Display, tasks: PlanTask[]): VisibleColumns {
  const show = (key: Column, present: boolean) =>
    config[key] === 'show' || (config[key] === 'auto' && present)
  return {
    priority: show(
      'priority',
      tasks.some((t) => t.priority !== 'P1' || !!t.urgency),
    ),
    owner: show(
      'owner',
      tasks.some((t) => t.assigneeIds.length > 0),
    ),
    due: show(
      'due',
      tasks.some((t) => !!t.dueDate || !!t.startDate),
    ),
    estimate: show(
      'estimate',
      tasks.some((t) => t.effortMinutes !== null),
    ),
  }
}
