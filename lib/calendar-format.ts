import type { Language } from './languages'

const formats = new Map<string, Intl.DateTimeFormat>()
function formatter(language: Language, year: boolean, month: 'short' | '2-digit' = 'short') {
  const key = language + (year ? '-full-' : '-short-') + month
  if (!formats.has(key)) {
    formats.set(
      key,
      new Intl.DateTimeFormat(language, {
        day: month === '2-digit' ? '2-digit' : 'numeric',
        month,
        year: year ? 'numeric' : undefined,
        timeZone: 'UTC',
      }),
    )
  }
  return formats.get(key)!
}

const asDate = (date: string) => new Date(date + 'T00:00:00Z')
export function timeLabel(value: string, language: Language = 'vi', year = true) {
  if (language !== 'vi') return formatter(language, year).format(asDate(value))
  const [y, month, day] = value.split('-')
  return day + '/' + month + (year ? '/' + y : '')
}

// In short schedule explanations a pair of dates has to fit in a line.
// Numeric day/month avoids double stops after abbreviations such as “mar.”.
// Keep the month name where a numeric date would be ambiguous in English.
export function dateInSentence(value: string, language: Language) {
  if (language === 'pt' || language === 'es') {
    return formatter(language, false, '2-digit').format(asDate(value))
  }
  return timeLabel(value, language, false)
}

export function periodLabel(start: string, end: string, language: Language = 'vi', full = true) {
  const [y, m, d] = start.split('-')
  const [ey, em] = end.split('-')
  const year = full || y !== ey
  if (start === end) return timeLabel(start, language, year)
  if (language !== 'vi') return formatter(language, year).formatRange(asDate(start), asDate(end))
  const first = y !== ey ? timeLabel(start) : m !== em ? d + '/' + m : d
  return first + ' – ' + timeLabel(end, language, year)
}

export function weekDays(language: Language) {
  if (language === 'vi') return ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']
  const formatter = new Intl.DateTimeFormat(language, { weekday: 'short', timeZone: 'UTC' })
  return Array.from({ length: 7 }, (_, i) => formatter.format(Date.UTC(2024, 0, 1 + i)))
}

export function monthName(year: number, month: number, language: Language) {
  const date = asDate(String(year).padStart(4, '0') + '-' + String(month).padStart(2, '0') + '-01')
  return new Intl.DateTimeFormat(language, {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date)
}

// Use the project's calendar for events that also appear on the activity
// graph. Account-level dates and calendar-only deadlines use other formats.
export function eventTime(value: string, language: Language, timeZone: string) {
  const key = language + ':event:' + timeZone
  if (!formats.has(key)) {
    formats.set(
      key,
      new Intl.DateTimeFormat(language, {
        timeZone,
        dateStyle: 'medium',
        timeStyle: 'short',
      }),
    )
  }
  return formats.get(key)!.format(new Date(value))
}

// Show the UTC offset at the time of the save, including summer time.
export function eventOffset(value: string, language: Language, timeZone: string) {
  const key = language + ':offset:' + timeZone
  if (!formats.has(key)) {
    formats.set(key, new Intl.DateTimeFormat(language, { timeZone, timeZoneName: 'shortOffset' }))
  }
  return formats
    .get(key)!
    .formatToParts(new Date(value))
    .find((v) => v.type === 'timeZoneName')?.value
}

// Keep both years across New Year. Some locales spell out the month,
// prepositions and two years, which wraps a single range across several lines.
export function shortPeriod(start:string,end:string,language:Language,full=true) {
  const label=periodLabel(start,end,language,full)
  if([...label].length<=23)return label
  const fmt=new Intl.DateTimeFormat(language,{day:'2-digit',month:'2-digit',year:'numeric',timeZone:'UTC'})
  return fmt.format(asDate(start))+' – '+fmt.format(asDate(end))
}

export function dayHeads(language:Language) {
  const names=weekDays(language).map(day=>day.replace(/\.$/,''))
  // In Portuguese both quarta and quinta start with qu. Keep the full short names.
  const pairs=names.map(name=>[...name].slice(0,2).join(''))
  return new Set(pairs).size===7 ? pairs : names
}
