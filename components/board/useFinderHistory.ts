'use client'

import { browserStorage } from '@/lib/browser-storage'
import { useState, useSyncExternalStore } from 'react'
import type { PreferenceControls } from '../usePreferences'
import {
  changeStar, finderKeys, readRefs, recentLimit, remember, validStar,
} from '@/lib/finder-history'
import { readStorage } from '@/lib/preferences'

const event = 'purrgress:finder-changed'
function subscribe(refresh: () => void) {
  window.addEventListener('storage', refresh)
  window.addEventListener(event, refresh)
  return () => {
    window.removeEventListener('storage', refresh)
    window.removeEventListener(event, refresh)
  }
}

function useRefs(key: string | null, limit?: number) {
  const raw = useSyncExternalStore(subscribe, () => key ? readStorage(key) : null, () => null)
  return readRefs(raw, limit)
}

function write(key: string | null, refs: readonly string[]) {
  if (!key) return false
  try {
    const expected = refs.length ? JSON.stringify(refs) : null
    if (expected) browserStorage().setItem(key, expected)
    else browserStorage().removeItem(key)
    window.dispatchEvent(new Event(event))
    return browserStorage().getItem(key) === expected
  } catch {
    return false
  }
}

export function useFinderHistory(prefs: PreferenceControls | undefined, localId?: string) {
  const account = prefs?.userId
  const board = prefs?.project ?? (localId ? { id: localId, cloud: false } : undefined)
  const keys = finderKeys(account, board)
  const [issue, inform] = useState<'limit' | 'failed' | 'stale'>()
  const [saving, mark] = useState('')
  const localActions = useRefs(account ? null : keys.actions)
  const localTasks = useRefs(board?.cloud ? null : keys.tasks)
  const recent = useRefs(keys.recent, recentLimit)
  const actions = account ? prefs?.personal.finderStars ?? [] : localActions
  const tasks = board?.cloud ? prefs?.custom.finderStars ?? [] : localTasks
  const stars = new Set([...actions.filter((id) => validStar(id, true)), ...tasks.filter((id) => validStar(id, false))])

  async function toggle(ref: string, liveTasks: ReadonlySet<string>) {
    const personal = validStar(ref, true)
    if (saving || (!personal && !validStar(ref, false))) return
    const current = personal ? actions : tasks.filter((id) => liveTasks.has(id))
    const next = changeStar(ref, current)
    if (!next) return inform('limit')
    inform(undefined)
    if ((personal && account) || (!personal && board?.cloud)) {
      if (!prefs?.ready || !account) return inform('failed')
      const scope = personal ? 'account' : 'project'
      mark(ref)
      const result = await prefs.save(scope, { kind: 'finderStars', value: next }, prefs.revision(scope))
        .catch(() => 'failed')
      mark('')
      if (result !== 'ok') inform(result === 'stale' ? 'stale' : 'failed')
    } else if (!write(personal ? keys.actions : keys.tasks, next)) inform('failed')
  }
  function record(ref: string) {
    // Re-read at selection time in case another open tab also made a choice.
    if (keys.recent) write(keys.recent, remember(ref, readRefs(readStorage(keys.recent), recentLimit)))
  }
  function clear() {
    inform(write(keys.recent, []) ? undefined : 'failed')
  }
  return { stars, recent, toggle, record, clear, issue, saving, hasBoard: !!board }
}
