import { browserStorage } from './browser-storage.ts'
import type { Cadence } from './types'

// Project files store a canonical tag. An interface preference belongs to the
// viewer and must never be written to someone else's project.
export const LANGUAGE_NAMES = {
  en: 'English',
  vi: 'Tiếng Việt',
  ja: '日本語',
  ko: '한국어',
  'zh-Hans': '简体中文',
  fr: 'Français',
  es: 'Español',
  pt: 'Português',
} as const
export type Language = keyof typeof LANGUAGE_NAMES
export const LANGUAGES = Object.keys(LANGUAGE_NAMES) as Language[]
export const LANGUAGE_KEY = 'purrgress:language'

export function isLanguage(value: unknown): value is Language {
  return typeof value === 'string' && Object.hasOwn(LANGUAGE_NAMES, value)
}

export function matchLanguage(value: unknown): Language | undefined {
  if (typeof value !== 'string' || !value || value.length > 80) return
  try {
    const locale = new Intl.Locale(value.replaceAll('_', '-'))
    if (locale.language === 'zh') {
      if (locale.maximize().script === 'Hans') return 'zh-Hans'
      return
    }
    return isLanguage(locale.language) ? locale.language : undefined
  } catch {
    return
  }
}

export function preferredLanguage(
  requested: string | null,
  saved: string | null,
  browsers: readonly string[],
): Language {
  return (
    matchLanguage(requested) ??
    matchLanguage(saved) ??
    browsers.map(matchLanguage).find((l) => l !== undefined) ??
    'en'
  )
}

export function browserLanguage(): Language {
  let saved = null
  try {
    saved = browserStorage().getItem(LANGUAGE_KEY)
  } catch {
    // Cookies and site storage may be disabled in this browser.
  }
  return preferredLanguage(
    new URLSearchParams(location.search).get('lang'),
    saved,
    navigator.languages?.length ? navigator.languages : [navigator.language],
  )
}

const periodNames: Record<Language, Record<Cadence, string>> = {
  en: { week: 'Week #', sprint: 'Sprint #', month: 'Month #', phase: 'Phase #', custom: 'Period #' },
  vi: { week: 'Tuần #', sprint: 'Sprint #', month: 'Tháng #', phase: 'Giai đoạn #', custom: 'Kỳ #' },
  ja: { week: '第#週', sprint: 'スプリント#', month: '#か月目', phase: 'フェーズ#', custom: '期間#' },
  ko: { week: '#주 차', sprint: '스프린트 #', month: '#개월 차', phase: '#단계', custom: '기간 #' },
  fr: { week: 'Semaine #', sprint: 'Sprint #', month: 'Mois #', phase: 'Phase #', custom: 'Période #' },
  es: { week: 'Semana #', sprint: 'Sprint #', month: 'Mes #', phase: 'Fase #', custom: 'Periodo #' },
  pt: { week: 'Semana #', sprint: 'Sprint #', month: 'Mês #', phase: 'Fase #', custom: 'Período #' },
  'zh-Hans': {
    week: '第 # 周',
    sprint: '迭代 #',
    month: '第 # 个月',
    phase: '阶段 #',
    custom: '周期 #',
  },
}

export function periodName(language: Language, cadence: Cadence, number: number) {
  return periodNames[language][cadence].replace('#', String(number))
}
