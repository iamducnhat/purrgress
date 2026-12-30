import type { Language } from './languages'
import en from './locales/en.json' with { type: 'json' }
import es from './locales/es.json' with { type: 'json' }
import fr from './locales/fr.json' with { type: 'json' }
import ja from './locales/ja.json' with { type: 'json' }
import ko from './locales/ko.json' with { type: 'json' }
import pt from './locales/pt.json' with { type: 'json' }
import zh from './locales/zh-Hans.json' with { type: 'json' }

export type Message = keyof typeof en
export const catalogs: Record<Exclude<Language, 'vi'>, Record<Message, string>> = {
  en,
  es,
  fr,
  ja,
  ko,
  pt,
  'zh-Hans': zh,
}

type Value = string | number | null | undefined
// Notifications can outlive the language in which an action was performed.
// Keep the key and values in state until the next render.
export type Feedback = string | { key: Message; values: Value[] }

export function feedback(key: Message, ...values: Value[]): Feedback {
  return values.length ? { key, values } : key
}

export function translator(language: Language, labels?: ReadonlyMap<Message, Message>) {
  const dictionary = language === 'vi' ? undefined : catalogs[language]
  const plurals = new Intl.PluralRules(language)
  const numbers = new Intl.NumberFormat(language)

  // A key is a whole phrase in the original language. {0} inserts a value,
  // [0:task/tasks] inflects the noun for that number. Substitute values last
  // and only once so braces in task names are always literal text.
  function format(key: string, ...values: Value[]) {
    key = labels?.get(key as Message) ?? key
    const pattern = dictionary && Object.hasOwn(dictionary, key) ? dictionary[key as Message] : key
    if (!values.length) return pattern
    return pattern
      .replace(/\[(\d+):([^/\]]+)\/([^\]]+)\]/g, (_, n, one, other) =>
        plurals.select(Number(values[Number(n)])) === 'one' ? one : other,
      )
      .replace(/\{(\d+)\}/g, (_, n) => String(values[Number(n)] ?? ''))
  }
  function tr(message: Message, ...values: Value[]) {
    return format(message, ...values)
  }
  // JSON status values are part of the file format and must stay literal.
  function issue(message: string) {
    const status = /^Trạng thái phải là (todo|in_progress|done) theo tiến độ việc con\.$/.exec(message)
    return status ? tr('Trạng thái phải là {0} theo tiến độ việc con.', status[1]) : format(message)
  }
  // Only for application-owned lookup tables and validation messages.
  // Project fields, user text and filenames go through unchanged.
  function message(text: Feedback) {
    return typeof text === 'string' ? format(text) : format(text.key, ...text.values)
  }
  return Object.assign(tr, { language, message, issue, number: numbers.format })
}

export type Translator = ReturnType<typeof translator>

// Keep errors raised outside React readable to Vietnamese CLI callers. Views
// can render the same error in their own locale without parsing the message.
export class LocalizedError extends Error {
  readonly render: (tr: Translator) => string
  constructor(render: (tr: Translator) => string) {
    super(render(translator('vi')))
    this.render = render
  }
}

export function errorText(error: unknown, tr: Translator, fallback: Message) {
  if (error instanceof LocalizedError) return error.render(tr)
  return error instanceof Error ? tr.issue(error.message) : tr(fallback)
}
