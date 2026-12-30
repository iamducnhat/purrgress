'use client'

import { browserStorage } from '@/lib/browser-storage'
import { useEffect, useState, useMemo, useSyncExternalStore } from 'react'
import { rpc } from '@/lib/cloud/client'
import { PreferenceStore } from '@/lib/cloud/preference-store'
import { displayKey, oldSidebarKey, savedDisplay } from '@/lib/display'
import { saveThemeChoice, type ThemeChoice } from '@/lib/theme-settings'
import { THEME_KEY, overrideKey } from '@/lib/library'
import { APPEARANCE_KEY } from '@/lib/themes'
import {
  baseCoat,
  emptyAuthor,
  noCustom,
  preferenceRevision,
  readLocalOverride,
  readStorage,
  resolveLayout,
  saveBrowserLayout,
  saveLocalOverride,
  seedPreferences,
  signalKey,
  themeOf,
  updateValues,
  type Author,
  type Change,
  type Personal,
  type PreferenceProject,
  type Preferences,
  type Result,
  type Scope,
} from '@/lib/preferences'

const localUpdate = 'purrgress:display-change'
function subscribe(refresh: () => void) {
  window.addEventListener('storage', refresh)
  window.addEventListener(localUpdate, refresh)
  return () => {
    window.removeEventListener('storage', refresh)
    window.removeEventListener(localUpdate, refresh)
  }
}
const noServer = () => null
function useLocal(key?: string) {
  return useSyncExternalStore(subscribe, () => (key ? readStorage(key) : null), noServer)
}
function notify() {
  // Wake other tabs without leaving an account identifier or preference data behind.
  try {
    browserStorage().setItem(signalKey, String(Date.now()))
  } catch {
    /* The focus refresh still works. */
  }
}
function inactive() {
  return () => {}
}
const empty: ReturnType<PreferenceStore['snapshot']> = {}
const noAccount = () => empty

export function usePreferences(
  hydrated: boolean,
  userId?: string,
  project?: PreferenceProject,
  browser: ThemeChoice = baseCoat,
) {
  const projectId = project?.cloud ? project.id : undefined
  const [demo, trySettings] = useState<Personal>({})
  const key = project && !project.cloud && !project.sample ? overrideKey(project.id) : undefined
  const raw = useLocal(displayKey)
  const rail = useLocal(oldSidebarKey)
  const rawProject = useLocal(key)
  const rawTheme = useLocal(THEME_KEY)
  const rawMode = useLocal(APPEARANCE_KEY)
  const local = useMemo(() => readLocalOverride(rawProject), [rawProject])
  const store = useMemo(
    () =>
      userId
        ? new PreferenceStore(
            userId,
            (op, body) => rpc<Preferences>(op, body),
            seedPreferences,
            notify,
          )
        : null,
    [userId],
  )
  const state = useSyncExternalStore(
    store?.subscribe ?? inactive,
    store?.snapshot ?? noAccount,
    noAccount,
  )
  useEffect(() => {
    if (!store || !hydrated) return
    const release = store.connect(projectId)
    const check = () => {
      if (!document.hidden) void store.refresh()
    }
    const signal = (e: StorageEvent) => {
      if (e.key === signalKey) check()
    }
    window.addEventListener('focus', check)
    window.addEventListener('online', check)
    document.addEventListener('visibilitychange', check)
    window.addEventListener('storage', signal)
    return () => {
      release()
      window.removeEventListener('focus', check)
      window.removeEventListener('online', check)
      document.removeEventListener('visibilitychange', check)
      window.removeEventListener('storage', signal)
    }
  }, [store, projectId, hydrated])
  const profile = state.profile
  const ready = hydrated && (!userId || (!!profile && state.projectId === projectId))
  const personal: Personal = useMemo(
    () => profile?.account.values ?? { layout: savedDisplay(raw, rail) },
    [profile, raw, rail],
  )
  const custom = project?.sample
    ? demo
    : projectId
      ? ready
        ? (profile?.project.values ?? noCustom)
        : noCustom
      : key
        ? local
        : noCustom
  const base = useMemo(() => resolveLayout(personal), [personal])
  const current = useMemo(() => resolveLayout(personal, custom), [personal, custom])
  const defaultTheme = themeOf(personal, browser)
  const currentTheme = themeOf(custom, defaultTheme)
  const accountStamp = userId
    ? userId + ':' + (profile?.account.revision ?? 'pending')
    : JSON.stringify([raw, rail, rawTheme, rawMode])
  function revision(scope: Scope) {
    if (scope === 'account') return accountStamp
    if (project?.sample) return JSON.stringify([accountStamp, 'sample', demo])
    if (projectId && profile)
      return JSON.stringify([userId, projectId, preferenceRevision(profile, scope)])
    return JSON.stringify([accountStamp, key, rawProject])
  }
  async function save(scope: Scope, change: Change, expected: string): Promise<Result> {
    if (!ready || expected !== revision(scope) || (scope === 'project' && !project)) return 'stale'
    const next = updateValues(scope, scope === 'account' ? personal : custom, change, personal)
    if (project?.sample && scope === 'project') {
      trySettings(next)
      return 'ok'
    }
    if (key && scope === 'project') {
      try {
        const status = saveLocalOverride(browserStorage(), key, rawProject, next)
        if (status === 'ok') window.dispatchEvent(new Event(localUpdate))
        return status
      } catch {
        return 'failed'
      }
    }
    if (userId) {
      if (!store || !profile) return 'offline'
      return store.save(profile, projectId, scope, next)
    }
    try {
      if (
        scope !== 'account' ||
        readStorage(displayKey) !== raw ||
        readStorage(oldSidebarKey) !== rail ||
        readStorage(THEME_KEY) !== rawTheme ||
        readStorage(APPEARANCE_KEY) !== rawMode
      )
        return 'stale'
      if (change.kind === 'layout' && change.value) saveBrowserLayout(browserStorage(), change.value)
      else if (change.kind === 'theme' && change.value) saveThemeChoice(browserStorage(), change.value)
      else return 'failed'
      window.dispatchEvent(new Event(localUpdate))
      return 'ok'
    } catch {
      return 'failed'
    }
  }
  async function saveAuthor(
    values: Pick<Author, 'name' | 'bio'>,
    revision: number,
  ): Promise<Result> {
    if (!profile || !store || !ready || profile.author.revision !== revision) return 'stale'
    return store.save(profile, projectId, 'author', values)
  }
  return {
    ready,
    saving: !!state.writing,
    offline: !!state.offline,
    userId,
    project,
    base,
    current,
    defaultTheme,
    currentTheme,
    personal,
    custom,
    revision,
    save,
    author: profile?.author ?? emptyAuthor,
    saveAuthor,
    refresh: store?.refresh ?? (() => {}),
  }
}
export type PreferenceControls = ReturnType<typeof usePreferences>
