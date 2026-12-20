import { LocalizedError, type Message, type Translator } from './i18n.ts'
import { periodName, type Language } from './languages.ts'
import type { Cadence, PlanPeriod } from './types'

const DAY_MS = 86_400_000
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/
const ID_PATTERN = /^[a-z][a-z0-9_-]*$/
const CADENCES = new Set<Cadence>(['week', 'sprint', 'month', 'phase', 'custom'])

export type MakePeriodsOptions = {
  startDate: string
  endDate: string
  cadence: Cadence
  count?: number
  sprintDays?: number
  alignMonday?: boolean
  labels?: string[]
  custom?: PlanPeriod[]
  language?: Language
}

type DateParts = { value: string; day: number }

type Phrase = (tr: Translator) => string
function fail(message: Message | Phrase): never {
  throw new LocalizedError(typeof message === 'string' ? (tr) => tr(message) : message)
}

function parseDate(value: string, field: string | Phrase): DateParts {
  const label = (tr: Translator) => (typeof field === 'string' ? field : field(tr))
  if (typeof value !== 'string' || !DATE_PATTERN.test(value))
    fail((tr) => tr('{0} phải có dạng YYYY-MM-DD.', label(tr)))
  const timestamp = Date.parse(`${value}T00:00:00Z`)
  if (
    value.startsWith('0000-') ||
    !Number.isFinite(timestamp) ||
    new Date(timestamp).toISOString().slice(0, 10) !== value
  )
    fail((tr) => tr('{0} không phải ngày lịch hợp lệ.', label(tr)))
  return { value, day: Math.floor(timestamp / DAY_MS) }
}

function dateFromDay(day: number): string {
  return new Date(day * DAY_MS).toISOString().slice(0, 10)
}

function inclusiveDays(start: number, end: number): number {
  return end - start + 1
}

function validateProjectRange(options: MakePeriodsOptions): { start: DateParts; end: DateParts } {
  if (!CADENCES.has(options.cadence)) fail('Cách chia kỳ này chưa được hỗ trợ.')
  const start = parseDate(options.startDate, (tr) => tr('Ngày bắt đầu'))
  const end = parseDate(options.endDate, (tr) => tr('Ngày kết thúc'))
  if (start.day > end.day) fail('Ngày kết thúc không thể sớm hơn ngày bắt đầu.')
  if (
    options.count !== undefined &&
    (!Number.isInteger(options.count) || options.count < 1 || options.count > 200)
  )
    fail('Chọn từ 1 đến 200 kỳ.')
  if (options.labels !== undefined) {
    if (!Array.isArray(options.labels) || options.labels.length > 200)
      fail('labels phải có tối đa 200 phần tử.')
    options.labels.forEach((label, index) => {
      if (typeof label !== 'string' || label.trim().length === 0)
        fail((tr) => tr('labels[{0}] không được rỗng.', index))
    })
  }
  if (options.custom !== undefined && !Array.isArray(options.custom)) fail('custom phải là một mảng kỳ.')
  return { start, end }
}

function labelFor(cadence: Cadence, index: number, language: Language): string {
  return periodName(language, cadence, index + 1)
}

function withLabels(periods: PlanPeriod[], options: MakePeriodsOptions): PlanPeriod[] {
  if (options.labels && options.labels.length > periods.length)
    fail('labels không được dài hơn số kỳ được tạo.')
  const language = options.language ?? 'vi'
  return periods.map((period, index) => ({
    ...period,
    label: options.labels?.[index] ?? (period.label || labelFor(options.cadence, index, language)),
  }))
}

function buildFixedPeriods(
  start: DateParts,
  end: DateParts,
  cadence: 'week' | 'sprint',
  options: MakePeriodsOptions,
): PlanPeriod[] {
  const length = cadence === 'week' ? 7 : (options.sprintDays ?? 14)
  if (!Number.isInteger(length) || length < 1) fail('Mỗi sprint cần ít nhất một ngày.')
  const periods: PlanPeriod[] = []
  let cursor = start.day
  let index = 0
  while (cursor <= end.day) {
    if (index >= 200) fail('Lịch có hơn 200 kỳ. Hãy chọn kỳ dài hơn hoặc thu ngắn thời gian dự án.')
    let periodLength = length
    if (cadence === 'week' && options.alignMonday && index === 0) {
      const weekday = new Date(cursor * DAY_MS).getUTCDay()
      periodLength = (weekday === 0 ? 0 : 7 - weekday) + 1
    }
    const periodEnd = Math.min(end.day, cursor + periodLength - 1)
    periods.push({
      id: `p${index + 1}`,
      label: '',
      startDate: dateFromDay(cursor),
      endDate: dateFromDay(periodEnd),
    })
    cursor = periodEnd + 1
    index += 1
  }
  return periods
}

function monthEnd(day: number): number {
  const date = new Date(day * DAY_MS)
  date.setUTCDate(1)
  date.setUTCMonth(date.getUTCMonth() + 1)
  return Math.floor(date.getTime() / DAY_MS) - 1
}

function buildMonthPeriods(start: DateParts, end: DateParts): PlanPeriod[] {
  const periods: PlanPeriod[] = []
  let cursor = start.day
  let index = 0
  while (cursor <= end.day) {
    if (index >= 200) fail('Lịch có hơn 200 kỳ. Hãy chọn kỳ dài hơn hoặc thu ngắn thời gian dự án.')
    const periodEnd = Math.min(end.day, monthEnd(cursor))
    periods.push({
      id: `p${index + 1}`,
      label: '',
      startDate: dateFromDay(cursor),
      endDate: dateFromDay(periodEnd),
    })
    cursor = periodEnd + 1
    index += 1
  }
  return periods
}

function buildPhasePeriods(start: DateParts, end: DateParts, count: number): PlanPeriod[] {
  const totalDays = inclusiveDays(start.day, end.day)
  if (count > totalDays) fail('Số kỳ không thể lớn hơn số ngày của dự án.')
  const baseDays = Math.floor(totalDays / count)
  const remainder = totalDays % count
  const periods: PlanPeriod[] = []
  let cursor = start.day
  for (let index = 0; index < count; index += 1) {
    const periodLength = baseDays + (index < remainder ? 1 : 0)
    const periodEnd = cursor + periodLength - 1
    periods.push({
      id: `p${index + 1}`,
      label: '',
      startDate: dateFromDay(cursor),
      endDate: dateFromDay(periodEnd),
    })
    cursor = periodEnd + 1
  }
  return periods
}

function validateGeneratedCount(periods: PlanPeriod[], count: number | undefined): void {
  if (periods.length < 1 || periods.length > 200) fail('Số kỳ phải nằm trong giới hạn 1 đến 200.')
  if (count !== undefined && count !== periods.length)
    fail((tr) => tr('Khoảng ngày này tạo ra {0} kỳ, không phải {1} kỳ.', periods.length, count))
}

function validateCustomPeriods(
  custom: PlanPeriod[],
  start: DateParts,
  end: DateParts,
  count: number | undefined,
): PlanPeriod[] {
  if (custom.length < 1 || custom.length > 200) fail('Hãy chia dự án thành ít nhất 1 và tối đa 200 kỳ.')
  if (count !== undefined && count !== custom.length) fail('count phải bằng số kỳ trong custom.')
  let previousEnd = Number.NEGATIVE_INFINITY
  return custom.map((period, index) => {
    if (!period || typeof period !== 'object') fail((tr) => tr('Kỳ {0} phải là một kỳ.', index + 1))
    if (typeof period.id !== 'string' || !ID_PATTERN.test(period.id))
      fail((tr) => tr('Mã kỳ {0} không hợp lệ.', index + 1))
    if (typeof period.label !== 'string' || period.label.trim().length === 0)
      fail((tr) => tr('Nhập tên cho kỳ {0}.', index + 1))
    const periodStart = parseDate(period.startDate, (tr) => tr('Ngày bắt đầu kỳ {0}', index + 1))
    const periodEnd = parseDate(period.endDate, (tr) => tr('Ngày kết thúc kỳ {0}', index + 1))
    if (periodStart.day > periodEnd.day)
      fail((tr) => tr('Kỳ {0} có ngày bắt đầu sau ngày kết thúc.', index + 1))
    if (periodStart.day < start.day || periodEnd.day > end.day)
      fail((tr) => tr('Kỳ {0} phải nằm trong khoảng dự án.', index + 1))
    if (periodStart.day <= previousEnd)
      fail((tr) => tr('Kỳ {0} cần bắt đầu sau ngày kết thúc của kỳ trước.', index + 1))
    previousEnd = periodEnd.day
    return { id: period.id, label: period.label, startDate: period.startDate, endDate: period.endDate }
  })
}

export function makePeriods(options: MakePeriodsOptions): PlanPeriod[] {
  const { start, end } = validateProjectRange(options)
  if (options.cadence === 'custom') {
    if (!options.custom) fail('cadence custom cần có custom.')
    return withLabels(validateCustomPeriods(options.custom, start, end, options.count), options)
  }
  if (options.custom) fail('custom chỉ được dùng với cadence custom.')
  let periods: PlanPeriod[]
  if (options.cadence === 'week' || options.cadence === 'sprint')
    periods = buildFixedPeriods(start, end, options.cadence, options)
  else if (options.cadence === 'month') periods = buildMonthPeriods(start, end)
  else periods = buildPhasePeriods(start, end, options.count ?? 1)
  validateGeneratedCount(periods, options.cadence === 'phase' ? undefined : options.count)
  return withLabels(periods, options)
}

export function todayInZone(timeZone: string, now: Date = new Date()): string {
  if (typeof timeZone !== 'string' || timeZone.trim().length === 0) fail('timeZone không được rỗng.')
  if (!(now instanceof Date) || !Number.isFinite(now.getTime())) fail('now không phải thời điểm hợp lệ.')
  let formatter: Intl.DateTimeFormat
  try {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    })
  } catch {
    fail((tr) => tr('timeZone không hợp lệ: {0}.', timeZone))
  }
  const parts = formatter.formatToParts(now)
  const year = parts.find((part) => part.type === 'year')?.value
  const month = parts.find((part) => part.type === 'month')?.value
  const day = parts.find((part) => part.type === 'day')?.value
  if (!year || !month || !day) fail('Không thể tính ngày trong timeZone đã chọn.')
  return `${year.padStart(4, '0')}-${month}-${day}`
}

export function periodForDate(
  periods: PlanPeriod[],
  today: string,
): { periodId: string; outside: boolean } {
  if (!Array.isArray(periods) || periods.length === 0) fail('Cần ít nhất một kỳ để tìm ngày.')
  const target = parseDate(today, 'today')
  const parsed = periods
    .map((period, index) => {
      if (!period || typeof period.id !== 'string' || period.id.length === 0)
        fail((tr) => tr('periods[{0}].id không hợp lệ.', index))
      const start = parseDate(period.startDate, `periods[${index}].startDate`)
      const end = parseDate(period.endDate, `periods[${index}].endDate`)
      if (start.day > end.day) fail((tr) => tr('periods[{0}] có startDate sau endDate.', index))
      return { period, start: start.day, end: end.day }
    })
    .sort((left, right) => left.start - right.start)
  const containing = parsed.find((item) => target.day >= item.start && target.day <= item.end)
  if (containing) return { periodId: containing.period.id, outside: false }
  if (target.day < parsed[0].start) return { periodId: parsed[0].period.id, outside: true }
  if (target.day > parsed[parsed.length - 1].end)
    return { periodId: parsed[parsed.length - 1].period.id, outside: true }
  let previous = parsed[0]
  let next = parsed[parsed.length - 1]
  for (let index = 0; index < parsed.length; index += 1) {
    if (parsed[index].end < target.day) previous = parsed[index]
    if (parsed[index].start > target.day) {
      next = parsed[index]
      break
    }
  }
  const previousDistance = target.day - previous.end
  const nextDistance = next.start - target.day
  return {
    periodId: previousDistance <= nextDistance ? previous.period.id : next.period.id,
    outside: true,
  }
}

// When a generated calendar is opened for editing it usually already covers the
// entire project. Offer an explicit split instead of inserting overlapping dates.
export function extendCalendar(periods: PlanPeriod[], endDate: string, id: string, language: Language) {
  const prior = periods.at(-1)
  if (
    !prior ||
    periods.length >= 200 ||
    !prior.endDate ||
    !prior.startDate ||
    !endDate ||
    prior.startDate > prior.endDate ||
    prior.endDate > endDate
  )
    return null
  const next = { id, label: periodName(language, 'custom', periods.length + 1), endDate }
  if (prior.endDate < endDate) {
    const start = Date.parse(prior.endDate + 'T00:00:00Z')
    if (!Number.isFinite(start)) return null
    return [...periods, { ...next, startDate: new Date(start + DAY_MS).toISOString().slice(0, 10) }]
  }
  if (prior.startDate === prior.endDate) return null
  const start = Date.parse(prior.startDate + 'T00:00:00Z')
  const finish = Date.parse(prior.endDate + 'T00:00:00Z')
  if (!Number.isFinite(start + finish)) return null
  const split = Math.floor((start + finish) / (2 * DAY_MS))
  return [
    ...periods.slice(0, -1),
    { ...prior, endDate: dateFromDay(split) },
    { ...next, startDate: dateFromDay(split + 1) },
  ]
}
