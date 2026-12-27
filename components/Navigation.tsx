'use client'

import { authorEntry, authorKey } from '@/lib/author-links'
import { createContext, useContext, useEffect, useEffectEvent, useRef, type RefObject } from 'react'

export type Stage =
  'home' | 'brief' | 'import' | 'review' | 'demo' | 'board' | 'cloud' | 'templates'
export type Screen = Stage | 'account'
export type Place = { screen: Screen; step?: number; entry?: string; epoch?: number }
type Check = () => boolean
type Guards = Set<Check>

export const Navigation = createContext<RefObject<Guards> | null>(null)

// The topmost sheet gets first refusal. A form may ask the person to save
// changes or finish an outstanding request before letting them navigate away.
export function useBeforeLeave(check: Check, active = true) {
  const guards = useContext(Navigation)
  const checkNow = useEffectEvent(check)
  useEffect(() => {
    if (!active || !guards) return
    const stack = guards.current
    const listener = () => checkNow()
    stack.add(listener)
    return () => {
      stack.delete(listener)
    }
  }, [guards, active])
}

export function hubEntry(hash: string) {
  if (hash === '#my-templates') return 'my-templates'
  if (hash === '#used-templates') return 'used-templates'
  if (hash.startsWith('#author=')) return authorEntry(hash.slice(8))
  return /^#template=([a-z0-9-]{1,64})$/.exec(hash)?.[1]
}
export function directScreen(hash: string, pathname = ''): Screen | null {
  if (
    hash === '#templates' ||
    hubEntry(hash) ||
    (!hash && /\/templates(?:\.html)?$/.test(pathname))
  )
    return 'templates'
  if (!/^#(home|brief|import|review|demo|board|account)$/.test(hash)) return null
  return hash.slice(1) as Screen
}

function url(screen: Screen, entry?: string) {
  const hosted = process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1'
  const path = window.location.pathname.replace(/\/templates(?:\.html)?$/, '/')
  const prefix = path + window.location.search
  if (screen === 'templates') {
    const author = authorKey(entry)
    const marker = author
      ? '#author=' + author
      : entry === 'my-templates' || entry === 'used-templates'
        ? '#' + entry
        : entry
          ? '#template=' + entry
          : hosted
            ? ''
            : '#templates'
    return (hosted ? path + 'templates' + window.location.search : prefix) + marker
  }
  if (screen === 'home') return prefix
  return prefix + '#' + (screen === 'cloud' ? 'board' : screen)
}

export function useTrackerHistory(
  ready: boolean,
  place: Place,
  visit: (place: Place, fromHistory: boolean) => void,
  busy = false,
) {
  const guards = useRef<Guards>(new Set())
  const last = useRef<Place | null>(null)
  const replacing = useRef(true)
  const epoch = useRef(0)

  function allow() {
    const check = [...guards.current].at(-1)
    return !check || check()
  }
  function freshDraft() {
    epoch.current++
  }
  function replaceNext() {
    replacing.current = true
  }

  const restore = useEffectEvent((state: { pt?: Place } | null) => {
    const hash = window.location.hash
    if (/^#(?:review|changes|recipe)=[\w-]{43}$/.test(hash)) return
    const direct = directScreen(hash, window.location.pathname)
    if (hash && !direct) return
    const old = last.current
    if (!old) return
    if (busy || !allow()) {
      window.history.pushState({ pt: old }, '', url(old.screen, old.entry))
      return
    }
    const saved = state?.pt
    const fromHistory =
      !!saved &&
      url(saved.screen, saved.entry) === window.location.pathname + window.location.search + hash
    const target: Place = fromHistory ? saved : { screen: direct ?? 'home', entry: hubEntry(hash) }
    if (target.epoch !== undefined && target.epoch !== epoch.current) target.screen = 'home'
    // Rewrite this exact slot if its project or draft no longer exists.
    replacing.current = true
    last.current = null
    visit(target, fromHistory)
  })
  useEffect(() => {
    if (!ready) return
    const pop = (event: PopStateEvent) => restore(event.state)
    window.addEventListener('popstate', pop)
    return () => window.removeEventListener('popstate', pop)
  }, [ready])
  const { screen, step, entry } = place
  // No titles, goals, pasted JSON, file excerpts, emails or tickets in the URL
  // or the browser history. Only an opaque id can identify a board to reopen.
  useEffect(() => {
    if (!ready) return
    const here: Place = { screen }
    if (screen === 'brief') here.step = step
    if (screen === 'board' || screen === 'cloud' || screen === 'templates') here.entry = entry
    if (screen === 'brief' || screen === 'import' || screen === 'review') here.epoch = epoch.current
    if (JSON.stringify(here) === JSON.stringify(last.current)) return
    const method = replacing.current ? 'replaceState' : 'pushState'
    window.history[method]({ pt: here }, '', url(here.screen, here.entry))
    last.current = here
    replacing.current = false
  }, [ready, screen, step, entry, place])
  return { guards, allow, freshDraft, replaceNext }
}
