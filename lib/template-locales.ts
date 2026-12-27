import {
  mapWords,
  readTemplate,
  replaceBody,
  templateBody,
  type Template,
  type Values,
} from './templates.ts'
import { isLanguage, type Language } from './languages.ts'

export type Credit = {
  id: string
  language: Language
  revision: number
  updated: string
  credit: string
  mine: boolean
}
export type Edition = Credit & { name: string; description: string }
export type TranslationDesk = {
  revision: number
  serial: number
  accepting: boolean
  entries: (Credit & { published: boolean })[]
  history: { revision: number; name: string; updated: string }[]
}
export type TranslationFile = {
  document: Template
  source?: Template | null
  language: Language
  revision: number
  credit: string
  mine: boolean
  published: boolean
}
export type Phrase = { key: string; text: string; path: string; fields: string[] }
const braces = /\{\{\s*([A-Za-z][\w.-]{0,47})\s*\}\}/g
const variables = (text: string) => Array.from(text.matchAll(braces), (match) => match[1]).sort()
export function preservesWords(from: string, to: string) {
  return (
    !!to.trim() &&
    !/[\u202a-\u202e\u2066-\u2069]/.test(to) &&
    !/\{\{|\}\}/.test(to.replace(braces, '')) &&
    JSON.stringify(variables(from)) === JSON.stringify(variables(to))
  )
}

// Translation files are not JSON patches. Only strings exposed by this
// walker are editable. IDs, variables, dependencies, dates and calculations
// are taken from the source template, including in imported translations.
function transform(
  doc: Template,
  language: Language,
  edit: (key: string, value: string) => string,
) {
  const read = (k: string, s: string) => (s.trim() && s.replace(braces, '').trim() ? edit(k, s) : s)
  const body = mapWords(templateBody(doc), (text, path) => read(path, text))
  if ('project' in body) body.project.language = language
  return replaceBody(
    {
      ...doc,
      language,
      name: read('name', doc.name),
      description: read('description', doc.description),
      fields: doc.fields.map((f) => {
        const key = 'field/' + f.key + '/'
        const next = { ...f, label: read(key + 'label', f.label) }
        if (f.type === 'choice' && f.options) {
          const options = f.options.map((v, i) => read(key + 'options/' + i, v))
          next.options = options
          if (f.default !== undefined) next.default = options[f.options.indexOf(f.default)]
        } else if (f.type === 'text' && f.default !== undefined)
          next.default = read(key + 'default', f.default)
        return next
      }),
    },
    body,
  )
}
export function phrases(doc: Template) {
  const list: Phrase[] = []
  transform(doc, doc.language, (key, text) => {
    list.push({ key, text, path: key.replace(/^\//, ''), fields: variables(text) })
    return text
  })
  const weight = (f: Phrase) =>
    f.key === 'name' ? 0 : f.key === 'description' ? 1 : f.key.startsWith('field/') ? 2 : 3
  return list.sort((a, b) => weight(a) - weight(b))
}
export function translateTemplate(doc: Template, locale: Language, words: Values) {
  if (!isLanguage(locale) || locale === doc.language) throw Error('invalid_translation')
  let changed = 0
  const next = transform(doc, locale, (key, value) => {
    if (!Object.hasOwn(words, key)) return value
    const text = words[key].trim()
    if (!text) return value
    if (!preservesWords(value, text)) throw Error('invalid_translation')
    if (value !== text) changed++
    return text
  })
  if (
    !changed ||
    next.fields.some((f) => f.options && new Set(f.options).size !== f.options.length)
  )
    throw Error('invalid_translation')
  try {
    return readTemplate(next)
  } catch {
    throw Error('invalid_translation')
  }
}
export function reuseWords(current: Template, original: Template, localized: Template) {
  const words: Values = {}
  const before = new Map(phrases(original).map((p) => [p.key, p.text]))
  const translated = new Map(phrases(localized).map((p) => [p.key, p.text]))
  for (const { key, text } of phrases(current)) {
    const value = translated.get(key)
    // Do not move an old sentence to a newly inserted task by array index.
    if (value && value !== text && text === before.get(key) && preservesWords(text, value))
      words[key] = value
  }
  return words
}
export function moveInputs(source: Template, next: Template, values: Values) {
  const moved: Values = {}
  for (const from of source.fields) {
    if (!Object.hasOwn(values, from.key)) continue
    const dest = next.fields.find((f) => f.key === from.key && f.type === from.type)
    if (!dest) continue
    const value = values[from.key]
    const option = from.options?.indexOf(value) ?? -1
    moved[from.key] =
      option >= 0
        ? (dest.options?.[option] ?? '')
        : value === from.default
          ? (dest.default ?? value)
          : value
  }
  return moved
}
export function editionDifferences(a: Template, b: Template) {
  const left = new Map(phrases(a).map((s) => [s.key, s.text]))
  const right = new Map(phrases(b).map((s) => [s.key, s.text]))
  const differences = [...new Set([...left.keys(), ...right.keys()])].filter(
    (key) => left.get(key) !== right.get(key),
  )
  return differences.map((key) => ({ key, from: left.get(key), to: right.get(key) }))
}
