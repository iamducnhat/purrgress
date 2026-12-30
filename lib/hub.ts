import { browserStorage } from './browser-storage.ts'
import type {Edition} from './template-locales.ts'
import { database, enabled } from './cloud/client.ts'
import { originals, libraryOriginals, type OriginalId } from './originals.ts'
import type { Language } from './languages.ts'
import {
  parseTemplate,
  readTemplate,
  type Category,
  type Template,
  type TemplateKind,
  type Values,
} from './templates.ts'

export type Visibility = 'private' | 'link' | 'public' | 'device'
export type Summary = {
  id: string
  builtIn: boolean
  mine: boolean
  visibility: Visibility
  byline: string
  author?: string | null
  revision: number
  updated: string
  held: boolean
  name: string
  description: string
  language: Language
  kind: TemplateKind
  category: Category
  steps: number
  variables: number
  uses: number
  used: boolean
  stars: number[]
  languages?:Edition[]
  accepting?:boolean
  contributed?:boolean
  pending?:number|null
  followed?:number|null
}
export type Rating = {
  id: string
  stars: number
  message: string
  revision: number
  updated: string
  held?: boolean
}
export type Listing = Summary & {
  document: Template
  reviews: Rating[]
  myReview: Rating | null
  more: boolean
}
export type Page = { items: Summary[]; more: boolean }
export type Scope = 'public' | 'originals' | 'mine' | 'used'
export type Query = {
  scope: Scope
  offset?: number
  kind?: TemplateKind
  category?: Category
  language?: Language
  sort?: 'recent' | 'rating' | 'uses'
  query?: string
}
export const localPrefix = 'purrgress:template:1:'
const original = (key: string): key is OriginalId => originals.some((x) => x === key)
export const publicId = (key: string) =>
  original(key) || /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(key)
export const templateId = (key: string) =>
  publicId(key) || (/^device-/.test(key) && publicId(key.slice(7)))
export const hostedHub = process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1'
export function hubPath(id = '', language?: Language) {
  const hash = id && templateId(id) ? '#template=' + id : ''
  const suffix = language ? '?lang=' + language : ''
  return (
    (hostedHub ? '/templates' + suffix : location.pathname + suffix) +
    (hash || (!hostedHub ? '#templates' : ''))
  )
}
// A pasted link is never used as a search term or fetched directly. Resolve
// its ID through the current catalogue and its normal access checks.
export function templateAddress(
  raw: string,
  site = 'https://www.purrgress.app/',
): { id?: string } | undefined {
  const text = raw.trim()
  if (!/^(?:[a-z][a-z\d+.-]*:|\/|#template=)/i.test(text)) return
  if (text.length > 2048) return {}
  try {
    const base = new URL(site)
    const target = new URL(text, base)
    if (!['https:', 'http:'].includes(target.protocol) || target.username || target.password)
      return {}
    const official = ['https://www.purrgress.app', 'https://purrgress.app'].includes(target.origin)
    const same = target.origin === base.origin
    if (!official && !same) return {}
    if (
      !['/', '/templates', '/templates/'].includes(target.pathname) &&
      !(same && target.pathname === base.pathname)
    )
      return {}
    const id = target.hash.startsWith('#template=') ? target.hash.slice(10) : ''
    return publicId(id) ? { id } : {}
  } catch {
    return {}
  }
}
export function shareUrl(id: string, language?: Language) {
  if (!publicId(id)) throw Error('private')
  return new URL(hubPath(id, language), location.href).href
}
export function score(row: Summary) {
  const count = row.stars.reduce((total, n) => total + n, 0)
  const average = count ? row.stars.reduce((total, n, i) => total + n * (i + 1), 0) / count : 0
  return { count, average }
}
export function brief(id: string, doc: Template): Summary {
  const builtIn = original(id)
  return {
    id,
    builtIn,
    mine: !builtIn,
    visibility: builtIn ? 'public' : 'device',
    revision: 1,
    byline: builtIn ? 'Purrgress' : '',
    author: builtIn ? 'purrgress' : null,
    updated: '',
    held: false,
    name: doc.name,
    description: doc.description,
    category: doc.category,
    language: doc.language,
    kind: doc.kind,
    steps: doc.kind === 'project' ? doc.plan.tasks.length : doc.procedure.workflow.nodes.length,
    variables: doc.fields.length,
    uses: 0,
    used: false,
    stars: [0, 0, 0, 0, 0],
  }
}
function localDoc(id: string, doc: Template, revision = 1, updated = ''): Listing {
  return {
    ...brief(id, doc),
    revision,
    updated,
    document: doc,
    reviews: [],
    myReview: null,
    more: false,
  }
}
export function readDevice(storage: Storage, id: string) {
  if (!id.startsWith('device-') || !templateId(id)) throw Error('not_available')
  const data = JSON.parse(storage.getItem(localPrefix + id) ?? 'null')
  if (!data || !Number.isSafeInteger(data.revision) || !Number.isFinite(Date.parse(data.updated)))
    throw Error('not_available')
  return localDoc(id, readTemplate(data.document), data.revision, data.updated)
}
export function deviceItems(storage: Storage) {
  const items: Listing[] = []
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i)
    if (key?.startsWith(localPrefix)) {
      try {
        items.push(readDevice(storage, key.slice(localPrefix.length)))
      } catch {
        /* Keep unreadable data intact. */
      }
    }
  }
  return items.sort((a, b) => b.updated.localeCompare(a.updated))
}
export function saveDevice(
  storage: Storage,
  document: Template,
  prior?: Pick<Summary, 'id' | 'revision'>,
) {
  const id = prior?.id ?? 'device-' + crypto.randomUUID()
  if (prior && readDevice(storage, id).revision !== prior.revision) throw Error('stale')
  const updated = new Date().toISOString()
  const revision = (prior?.revision ?? 0) + 1
  readTemplate(document)
  storage.setItem(localPrefix + id, JSON.stringify({ document, revision, updated }))
  return localDoc(id, document, revision, updated)
}
export function deleteDevice(storage: Storage, item: Summary) {
  if (readDevice(storage, item.id).revision !== item.revision) throw Error('stale')
  storage.removeItem(localPrefix + item.id)
  storage.removeItem(envKey(item.id))
}

const envKey = (id: string) => 'purrgress:values:1:' + id
export type Environment = { name: string; values: Values }
export const environmentLimit = 20
export function readEnvironments(storage: Storage, id: string): Environment[] {
  const saved = JSON.parse(storage.getItem(envKey(id)) ?? '[]')
  if (!Array.isArray(saved)) return []
  return saved
    .filter(
      (x) =>
        x &&
        typeof x.name === 'string' &&
        x.name.trim() &&
        x.name.length <= 60 &&
        x.values &&
        typeof x.values === 'object' &&
        !Array.isArray(x.values) &&
        Object.values(x.values).every((v) => typeof v === 'string'),
    )
    .slice(0, environmentLimit)
}
export function saveEnvironment(
  storage: Storage,
  id: string,
  name: string,
  values?: Values,
  expected?: Values | null,
) {
  const saved = readEnvironments(storage, id)
  // Compare just the selected set, so edits to a different one can coexist.
  if (
    expected !== undefined &&
    JSON.stringify(saved.find((s) => s.name === name)?.values ?? null) !== JSON.stringify(expected)
  )
    throw Error('stale')
  const rest = saved.filter((x) => x.name !== name)
  const next = values ? [{ name, values }, ...rest] : rest
  if (!name.trim() || name.length > 60 || next.length > environmentLimit || !templateId(id))
    throw Error('limit')
  if (next.length) storage.setItem(envKey(id), JSON.stringify(next))
  else storage.removeItem(envKey(id))
  return next
}
export type HubAction =
  | 'translation' | 'translation_desk' | 'translation_mode' | 'propose' | 'approve' | 'withdraw' | 'edition_source' |
  'author' | 'list' | 'reviews' | 'save' | 'get' | 'remove' | 'use' | 'rate' | 'unrate' | 'flag'
export async function hubRpc<T>(op: HubAction, body: object): Promise<T> {
  if (!enabled) throw Error('offline')
  const db = await database()
  const { data, error } = await db
    .rpc('purrgress_templates', { op, body })
    .abortSignal(AbortSignal.timeout(15000))
  if (error) throw Error(error.message)
  if (!data || typeof data !== 'object') throw Error('not_available')
  return data as T
}
export function starterCards(language: Language, stats: Summary[] = []): Summary[] {
  const docs = libraryOriginals(language)
  return originals.map((id) => ({
    ...stats.find((s) => s.id === id),
    ...brief(id, docs[id]),
    ...counters(stats.find((s) => s.id === id)),
  }))
}
function counters(row?: Summary) {
  return row ? { stars: row.stars, uses: row.uses, used: row.used, held: row.held } : {}
}
export function deviceOrOriginal(id: string, language: Language): Listing | undefined {
  if (original(id)) return localDoc(id, libraryOriginals(language)[id])
  if (id.startsWith('device-')) return readDevice(browserStorage(), id)
}
export async function getListing(id: string, language: Language, offset = 0): Promise<Listing> {
  if (!templateId(id)) throw Error('not_available')
  const local = deviceOrOriginal(id, language)
  if (local?.visibility === 'device' || (!enabled && local)) return local
  const row = await hubRpc<Listing>('get', { id, offset })
  if (row.id !== id) throw Error('not_available')
  if (row.builtIn && local)
    return { ...row, ...brief(id, local.document), ...counters(row), document: local.document }
  return { ...row, document: readTemplate(row.document) }
}
export function matchCard(row: Summary, query: Query) {
  const norm = (s: string) =>
    s.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase().replaceAll('đ', 'd')
  return (
    (!query.kind || row.kind === query.kind) &&
    (!query.category || row.category === query.category) &&
    (!query.language || row.language === query.language || row.languages?.some(l=>l.language===query.language)) &&
    (!query.query ||
      norm([row.name, row.description, row.byline,...(row.languages??[]).flatMap(l=>[l.name,l.description])].join(' ')).includes(norm(query.query.trim())))
  )
}
export function readTemplateFile(source: string) {
  return parseTemplate(source.replace(/^\uFEFF/, ''))
}
