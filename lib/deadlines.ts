import { validDate } from './plan-validation.ts'
export type Source = { name: string; text: string }
export type DateOrder = 'dmy' | 'mdy'
export type Citation = {
  source: number
  line: number
  quote: string
  raw: string
  date: string
  ambiguous: boolean
}
function iso(y: number, m: number, d: number) {
  const s =
    String(y).padStart(4, '0') + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0')
  return validDate(s) ? s : null
}
const YMD = /(?:^|[^0-9])(\d{4})[-/.年년]\s*(\d{1,2})[-/.月월]\s*(\d{1,2})(?:日|일)?(?![0-9])/gu
const pattern = /(?:^|[^\d./-])(\d{1,2})[/.\-](\d{1,2})(?:[/.\-](\d{4}))?(?![0-9]|[./-][0-9])/gu
const vi = /\b(?:ngày\s+)?(\d{1,2})\s+tháng\s+(\d{1,2})(?:\s+(?:năm\s+)?(\d{4}))?(?!\d)/giu
const en = /\b([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?\b/gi
const latin =
  /(?:^|[^\p{L}0-9])(\d{1,2})\s+(?:de\s+)?([\p{L}]{3,12})\.?(?:\s+(?:de\s+)?(\d{4}))?(?![\p{L}0-9])/giu
const monthNames = new Map<string, number>()
for (const language of ['en', 'fr', 'es', 'pt'])
  for (const style of ['short', 'long'] as const) {
    const fmt = new Intl.DateTimeFormat(language, { month: style, timeZone: 'UTC' })
    for (let i = 0; i < 12; i++)
      monthNames.set(
        fmt
          .format(new Date(Date.UTC(2024, i, 1)))
          .toLowerCase()
          .replace('.', ''),
        i + 1,
      )
  }
// Keep the excerpt and line number. Never silently choose a date or infer an
// omitted year across a multi-year project.
export function scanDeadlines(sources: Source[], order: DateOrder, year?: number) {
  if (
    !Array.isArray(sources) ||
    !sources.length ||
    sources.length > 8 ||
    !['mdy', 'dmy'].includes(order) ||
    sources.some(
      (s) =>
        !s ||
        typeof s.name !== 'string' ||
        s.name.length > 256 ||
        typeof s.text !== 'string' ||
        s.text.length > 102400,
    ) ||
    (year !== undefined && (!Number.isInteger(year) || year < 1 || year > 9999))
  )
    throw Error('invalid_sources')
  const matches: Citation[] = []
  let truncated = false,
    needsYear = false
  sources.forEach(({ text }, source) => {
    const lines = text.normalize('NFC').split(/\r\n?|\n/)
    for (let i = 0; i < lines.length; i++) {
      if (matches.length >= 160) {
        truncated = true
        break
      }
      const line = lines[i]
      const push = (hit: RegExpMatchArray, d: number, m: number, y?: string, ambiguous = false) => {
        if (!m || m > 12 || d < 1 || d > 31) return
        if (!y && !year) {
          needsYear = true
          return
        }
        const date = iso(y ? Number(y) : year!, m, d)
        if (!date) return
        if (matches.length >= 160) {
          truncated = true
          return
        }
        const at = hit.index ?? 0
        const quote = line.slice(Math.max(0, at - 64), at + hit[0].length + 80).trim()
        matches.push({
          date,
          quote,
          source,
          line: i + 1,
          raw: hit[0].trim().replace(/^[^\p{L}0-9]+/u, ''),
          ambiguous,
        })
      }
      for (const hit of line.matchAll(YMD)) push(hit, +hit[3], +hit[2], hit[1])
      for (const hit of line.matchAll(pattern)) {
        const a = +hit[1],
          b = +hit[2]
        const firstMonth = b > 12 || (a <= 12 && order === 'mdy')
        push(hit, firstMonth ? b : a, firstMonth ? a : b, hit[3], a !== b && a <= 12 && b <= 12)
      }
      for (const hit of line.matchAll(vi)) push(hit, +hit[1], +hit[2], hit[3])
      for (const hit of line.matchAll(en))
        push(hit, +hit[2], monthNames.get(hit[1].toLowerCase()) ?? 0, hit[3])
      for (const hit of line.matchAll(latin))
        push(hit, +hit[1], monthNames.get(hit[2].toLowerCase()) ?? 0, hit[3])
    }
  })
  const unique = [
    ...new Map(matches.map((hit) => [[hit.source, hit.line, hit.date].join('-'), hit])).values(),
  ]
  const dates = [...new Set(unique.map((hit) => hit.date))].sort()
  return {
    matches: unique,
    dates,
    truncated,
    needsYear,
    conflict: dates.length > 1 && new Set(unique.map((hit) => hit.source)).size > 1,
  }
}
