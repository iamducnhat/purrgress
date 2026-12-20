import type { Language } from './languages'
import type { ProjectPlan } from './types'
import en from './locales/examples/en.json' with { type: 'json' }
import es from './locales/examples/es.json' with { type: 'json' }
import fr from './locales/examples/fr.json' with { type: 'json' }
import ja from './locales/examples/ja.json' with { type: 'json' }
import ko from './locales/examples/ko.json' with { type: 'json' }
import pt from './locales/examples/pt.json' with { type: 'json' }
import vi from './locales/examples/vi.json' with { type: 'json' }
import zh from './locales/examples/zh-Hans.json' with { type: 'json' }

const examples: Record<Language, Record<string, string>> = { en, es, fr, ja, ko, pt, vi, 'zh-Hans': zh }

function term(language: Language, text: string) {
  const translations = examples[language]
  return Object.hasOwn(translations, text) ? translations[text] : text
}

// Only built-in examples reach this function. Match each field against the
// original so an edited demo keeps new names, added tasks and any progress.
export function examplePlan(original: ProjectPlan, language: Language, current = original): ProjectPlan {
  if (current.project.language === language) return current
  const previous = current.project.language
  function visit(source: unknown, value: unknown): unknown {
    if (typeof source === 'string' && typeof value === 'string')
      return value === term(previous, source) ? term(language, source) : value
    if (Array.isArray(source) && Array.isArray(value)) {
      const indexed = new Map(source.filter((item) => item?.id).map((item) => [item.id, item]))
      return value.map((item, i) => visit(item?.id ? indexed.get(item.id) : source[i], item))
    }
    if (source && value && typeof source === 'object' && typeof value === 'object') {
      const fields = source as Record<string, unknown>
      return Object.fromEntries(
        Object.entries(value).map(([key, item]) => [key, visit(fields[key], item)]),
      )
    }
    return value
  }
  const translated = visit(original, current) as ProjectPlan
  translated.project.language = language
  return translated
}
