import type { PlanPeriod } from './types.ts'

export function monthIndex(iso: string) {
  return Number(iso.slice(0, 4)) * 12 + Number(iso.slice(5, 7)) - 1
}

// Layout uses date-only values. Midnight or a DST shift on the device must
// never move a deadline or change which period a day belongs to.
export function calendarPage(periods: PlanPeriod[], requested: number, start: string, end: string) {
  const low = monthIndex(start),
    high = monthIndex(end)
  const selected = Math.min(high, Math.max(low, requested))
  const year = Math.floor(selected / 12)
  const month = (selected % 12) + 1
  const prefix = String(year).padStart(4, '0') + '-' + String(month).padStart(2, '0') + '-'
  const first = new Date(prefix + '01T00:00:00Z')
  const offset = (first.getUTCDay() + 6) % 7
  first.setUTCMonth(first.getUTCMonth() + 1, 0)
  const length = first.getUTCDate()
  let period = 0
  const days = Array.from({ length }, (_, i) => {
    const date = prefix + String(i + 1).padStart(2, '0')
    while (periods[period] && periods[period].endDate < date) period++
    const value = periods[period]
    const match = value && value.startDate <= date ? period : -1
    return { date, number: i + 1, index: match, within: date >= start && date <= end }
  })
  return { days, offset, selected, year, month, low, high }
}
