import { browserStorage } from './browser-storage.ts'
import {
  checkedPatch,
  changedFields,
  defaults,
  displayKey,
  oldSidebarKey,
  displayText,
  mergeDisplay,
  savedDisplay,
  type Display,
  type DisplayPatch,
} from './display.ts'
import { browserLanguage, isLanguage, type Language } from './languages.ts'
import { THEME_KEY } from './library.ts'
import {
  APPEARANCE_KEY,
  DEFAULT_APPEARANCE,
  DEFAULT_THEME,
  isAppearance,
  isThemeId,
} from './themes.ts'
import type { ThemeChoice } from './theme-settings.ts'
import { starLimit, validStar } from './finder-history.ts'

export type Scope = 'account' | 'project'
export type Personal = Partial<ThemeChoice> & {
  language?: Language
  layout?: DisplayPatch
  drexActions?: boolean
  finderStars?: string[]
}
export type Saved = { revision: number; values: Personal }
export type Author = {
  name: string
  bio: string
  id: string | null
  revision: number
  count: number
}
export type Preferences = { account: Saved; project: Saved; author: Author }
export type PreferenceProject = { id: string; name: string; cloud: boolean; sample?: boolean }
export type Result = 'ok' | 'stale' | 'failed' | 'offline' | 'busy' | 'invalid_author'
export type Change =
  | { kind: 'layout'; value: Display | null }
  | { kind: 'theme'; value: ThemeChoice | null }
  | { kind: 'language'; value: Language }
  | { kind: 'drexActions'; value: boolean }
  | { kind: 'finderStars'; value: string[] }
  | { kind: 'reset' }
export const emptyAuthor: Author = { id: null, name: '', bio: '', revision: 0, count: 0 }
export const signalKey = 'purrgress:preferences:changed'
export const noCustom: Personal = {}
export const baseCoat: ThemeChoice = { theme: DEFAULT_THEME, mode: DEFAULT_APPEARANCE }

export function themeOf(p: Personal, fallback = baseCoat): ThemeChoice {
  return p.theme && p.mode ? { theme: p.theme, mode: p.mode } : fallback
}

export function resolveLayout(account: Personal, project: Personal = noCustom) {
  const personal = mergeDisplay(defaults, account.layout ?? {})
  return mergeDisplay(personal, project.layout ?? {})
}

// Keep inherited choices live. Editing density in a project must not freeze
// that project's columns or future tools at their current account values.
export function updateValues(
  scope: Scope,
  current: Personal,
  change: Change,
  personal: Personal,
): Personal {
  const next = { ...current }
  if (change.kind === 'reset') {
    if (scope !== 'project') throw Error('invalid_settings')
    return current.finderStars?.length ? { finderStars: current.finderStars } : {}
  }
  if (change.kind === 'language') {
    if (scope !== 'account' || !isLanguage(change.value)) throw Error('invalid_settings')
    next.language = change.value
  }
  if (change.kind === 'drexActions') {
    if (scope !== 'account' || typeof change.value !== 'boolean') throw Error('invalid_settings')
    next.drexActions = change.value
  }
  if (change.kind === 'finderStars') {
    const refs = change.value
    if (!Array.isArray(refs) || refs.length > starLimit || new Set(refs).size !== refs.length ||
      !refs.every((id) => validStar(id, scope === 'account'))) throw Error('invalid_settings')
    if (refs.length) next.finderStars = refs.slice()
    else delete next.finderStars
  }
  if (change.kind === 'theme') {
    if (change.value === null) {
      delete next.theme
      delete next.mode
    } else {
      if (!isThemeId(change.value.theme) || !isAppearance(change.value.mode))
        throw Error('invalid_settings')
      next.theme = change.value.theme
      next.mode = change.value.mode
    }
  }
  if (change.kind === 'layout') {
    const value = change.value
    if (!value) delete next.layout
    else if (scope === 'account') next.layout = checkedPatch(value)
    else {
      const base = resolveLayout(personal)
      const layout = { ...current.layout }
      // A default can temporarily match a deliberate project choice. Preserve
      // that choice when editing a different field, including the sidebar.
      for (const key of changedFields(resolveLayout(personal, current), value)) {
        if (base[key] === value[key]) delete layout[key]
        else Object.assign(layout, { [key]: value[key] })
      }
      // A hidden view can force "auto" even when the account opens there.
      // When that view becomes available again, keep the starting view that
      // was shown in the preview. The same applies to implicitly enabled views.
      for (const key of changedFields(mergeDisplay(base, layout), value)) {
        Object.assign(layout, { [key]: value[key] })
      }
      if (Object.keys(layout).length) next.layout = checkedPatch(layout)
      else delete next.layout
    }
  }
  return next
}

export function readLocalOverride(raw: string | null): Personal {
  if (!raw) return {}
  try {
    const parsed = JSON.parse(raw)
    const result: Personal = {}
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      if (parsed.layout) result.layout = checkedPatch(parsed.layout)
      if (isThemeId(parsed.theme) && isAppearance(parsed.mode)) {
        result.theme = parsed.theme
        result.mode = parsed.mode
      }
    }
    return result
  } catch {
    return {}
  }
}

// Only these display values can seed an account. No identifier from the local
// library, document, draft, task, analytics choice or invitation is included.
export function initialPreferences(
  read: (key: string) => string | null,
  language: Language,
): Personal {
  const theme = read(THEME_KEY)
  const mode = read(APPEARANCE_KEY)
  return {
    layout: savedDisplay(read(displayKey), read(oldSidebarKey)),
    theme: isThemeId(theme) ? theme : DEFAULT_THEME,
    mode: isAppearance(mode) ? mode : DEFAULT_APPEARANCE,
    language,
  }
}
export function readStorage(key: string) {
  try {
    return browserStorage().getItem(key)
  } catch {
    return null
  }
}
export function seedPreferences() {
  return initialPreferences(readStorage, browserLanguage())
}
export function saveBrowserLayout(storage: Storage, value: Display) {
  const raw = displayText(value)
  storage.setItem(displayKey, raw)
  if (storage.getItem(displayKey) !== raw) throw Error('failed')
}
export function saveLocalOverride(
  storage: Storage,
  key: string,
  expected: string | null,
  next: Personal,
): Result {
  try {
    if (storage.getItem(key) !== expected) return 'stale'
    const text = Object.keys(next).length ? JSON.stringify(next) : null
    if (text === null) storage.removeItem(key)
    else storage.setItem(key, text)
    return storage.getItem(key) === text ? 'ok' : 'failed'
  } catch {
    return 'failed'
  }
}
export const preferenceRevision = (profile: Preferences, scope: Scope | 'author') =>
  scope === 'project'
    ? profile.account.revision + '.' + profile.project.revision
    : String(profile[scope].revision)

export function scopedWrite(
  userId: string,
  projectId: string | undefined,
  current: Preferences,
  scope: Scope | 'author',
  values: Personal | Pick<Author, 'name' | 'bio'>,
) {
  if (scope === 'project' && !projectId) throw Error('invalid_settings')
  return {
    userId,
    ...(projectId ? { projectId } : {}),
    scope,
    revision: current[scope].revision,
    ...(scope === 'project' ? { accountRevision: current.account.revision } : {}),
    values,
  }
}
