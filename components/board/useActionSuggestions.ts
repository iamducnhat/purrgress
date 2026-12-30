'use client'

import { browserStorage } from '@/lib/browser-storage'
import { useLayoutEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { eligibleQuery, type FinderAccess } from '@/lib/action-suggestions'
import { getSuggestions } from '@/lib/cloud/action-suggestions'
import type { PreferenceControls } from '../usePreferences'

// If an opt-out cannot sync, fail closed across Finder sessions on this
// browser. This holds one bit, never an account ID, project ID or a query.
const key = 'purrgress:drex-paused'
let pausedHere = false
function paused() {
  try { return pausedHere || browserStorage().getItem(key) === '1' } catch { return pausedHere }
}
function pause(value: boolean) {
  pausedHere = value
  try {
    if (value) browserStorage().setItem(key, '1')
    else browserStorage().removeItem(key)
  } catch { /* The in-memory pause still applies. */ }
  window.dispatchEvent(new Event(key))
}
function subscribe(refresh: () => void) {
  window.addEventListener(key, refresh)
  window.addEventListener('storage', refresh)
  return () => {
    window.removeEventListener(key, refresh)
    window.removeEventListener('storage', refresh)
  }
}

type Reply = Awaited<ReturnType<typeof getSuggestions>>

export function useActionSuggestions(
  access: FinderAccess | undefined,
  prefs: PreferenceControls | undefined,
  query: string,
  localOnly: boolean,
) {
  const [answer, setAnswer] = useState<{ identity: object; value: Reply }>()
  const [saving, save] = useState(false)
  const [failed, fail] = useState(false)
  const stopped = useSyncExternalStore(subscribe, paused, () => false)
  const { account, project } = access ?? {}
  const visible = !!account && prefs?.userId === account && prefs.ready
  const checked = visible && prefs.personal.drexActions === true && !stopped
  const enabled = checked && !prefs.offline && !saving && !failed
  const allowed = enabled && !localOnly && eligibleQuery(query)
  // Identity is scoped to this open dialog. Stale responses, including
  // results for a different seat or query, can never become selectable.
  // Retyping the same words after an error starts a fresh request.
  const identity = useMemo(
    () => allowed ? { account, project, query } : null,
    [allowed, account, project, query],
  )
  const value = identity && answer?.identity === identity ? answer.value : undefined
  const waiting = !!identity && value === undefined

  useLayoutEffect(() => {
    if (!waiting || !identity || !account) return
    const controller = new AbortController()
    const finish = (value: Reply) => {
      if (!controller.signal.aborted) setAnswer({ identity, value })
    }
    const timer = window.setTimeout(() => {
      if (paused() || document.hidden || !navigator.onLine) return finish('unavailable')
      void getSuggestions({ account, project }, query, controller.signal)
        .then(finish, () => finish('unavailable'))
    }, 500)
    const deadline = window.setTimeout(() => {
      finish('unavailable')
      controller.abort()
    }, 7100)
    return () => {
      clearTimeout(timer)
      clearTimeout(deadline)
      controller.abort()
    }
  }, [identity, account, project, query, waiting])

  async function toggle() {
    if (!visible || saving) return
    const next = !checked
    if (!next) pause(true)
    save(true)
    fail(false)
    setAnswer(undefined)
    const result = await prefs.save(
      'account', { kind: 'drexActions', value: next }, prefs.revision('account'),
    ).catch(() => 'failed')
    if (result === 'ok') pause(false)
    else {
      pause(true)
      fail(true)
    }
    save(false)
  }
  return {
    visible, checked, waiting, toggle, saving, failed,
    localOnly: enabled && !!query && !allowed,
    limited: value === 'limited',
    unavailable: value === 'unavailable' || (checked && prefs.offline),
    suggestions: Array.isArray(value) ? value : undefined,
  }
}
