import type { Language } from './languages'

const units: Record<Language, [string, string, string]> = {
  vi: [' giờ', ' phút', ' '],
  en: [' hr', ' min', ' '],
  ja: ['時間', '分', ''],
  ko: ['시간', '분', ' '],
  'zh-Hans': [' 小时', ' 分钟', ' '],
  fr: [' h', ' min', ' '],
  es: [' h', ' min', ' '],
  pt: [' h', ' min', ' '],
}
const formats = new Map<Language, Intl.NumberFormat>()
export function duration(n: number, language: Language = 'vi') {
  const [hours, minutes, space] = units[language]
  if (n >= 60 && Number.isInteger(n)) {
    const rest = n % 60
    return Math.floor(n / 60) + hours + (rest ? space + rest + minutes : '')
  }
  if (!formats.has(language))
    formats.set(language, new Intl.NumberFormat(language, { maximumFractionDigits: 1 }))
  const number = formats.get(language)!
  if (n > 0 && n < 0.1) return '< ' + number.format(0.1) + minutes
  return number.format(n) + minutes
}
