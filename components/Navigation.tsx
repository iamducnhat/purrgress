'use client'

import { ArrowLeft } from 'lucide-react'
import { useLanguage } from './Language'
import { authorEntry, authorKey } from '@/lib/author-links'
import { homeSection, pageAt, pagePath, routeSearch, type SitePage } from '@/lib/site-navigation'
import { createContext, useContext, useEffect, useEffectEvent, useRef, useSyncExternalStore, type ComponentProps, type RefObject } from 'react'

export type Stage =
  SitePage | 'brief' | 'import' | 'review' | 'demo' | 'board' | 'cloud'
export type Screen = Stage | 'account'
export type Place = { screen: Screen; step?: number; entry?: string; epoch?: number }
type Check = () => boolean
type Guards = Set<{ check: Check; settings: boolean }>

// Use for a child sheet or an editor with a real return destination.
// Nested buttons also work in screens launched directly, where there is no parent.
export function BackButton({
  onBack, disabled, label, nested, className = '', ref,
}: {
  onBack: () => void
  ref?: ComponentProps<'button'>['ref']
  disabled?: boolean
  label?: string
  nested?: boolean
  className?: string
}) {
  const tr = useLanguage()
  const text = label ?? tr('Quay lại')
  return (
    <button ref={ref} type="button" className={'pg-back pt-link ' + className}
      data-nested={nested || undefined} title={text} aria-label={text}
      disabled={disabled} onClick={onBack}>
      <ArrowLeft size={17} aria-hidden="true" />
      <span>{text}</span>
    </button>
  )
}

export const Navigation = createContext<RefObject<Guards> | null>(null)

// The topmost sheet gets first refusal. A form may ask the person to save
// changes or finish an outstanding request before letting them navigate away.
export function useBeforeLeave(check: Check, active = true, settings = false) {
  const guards = useContext(Navigation)
  const checkNow = useEffectEvent(check)
  useEffect(() => {
    if (!active || !guards) return
    const stack = guards.current
    const listener = { check: () => checkNow(), settings }
    stack.add(listener)
    return () => {
      stack.delete(listener)
    }
  }, [guards, active, settings])
}

export function hubEntry(hash: string) {
  if (hash === '#my-templates') return 'my-templates'
  if (hash === '#used-templates') return 'used-templates'
  if (hash.startsWith('#author=')) return authorEntry(hash.slice(8))
  return /^#template=([a-z0-9-]{1,64})$/.exec(hash)?.[1]
}
export function directScreen(hash: string, pathname = ''): Screen | null {
  if (!hash) return pageAt(pathname)
  if (homeSection(hash)) return 'home'
  if (
    hash === '#templates' ||
    hubEntry(hash)
  )
    return 'templates'
  if (!/^#(home|projects|pricing|brief|import|review|demo|board|account)$/.test(hash)) return null
  return hash.slice(1) as Screen
}

const noChanges = () => () => {}

// Use real links for the public pages. Plain clicks keep the current tab's
// draft and run its leave guards. Open-in-new-tab never copies a private URL.
export function SiteLink({ page, visit, children, ...props }: Omit<ComponentProps<'a'>, 'href' | 'onClick'> & {
  page: 'home' | 'projects' | 'pricing'
  visit: () => void
}) {
  const hydrated = useSyncExternalStore(noChanges, () => true, () => false)
  const here = hydrated ? location : null
  const files = process.env.NEXT_PUBLIC_PURRGRESS_STATIC === '1' &&
    process.env.NEXT_PUBLIC_PURRGRESS_HOSTED !== '1'
  const path = pagePath(page, here?.pathname ?? '/', files, here?.protocol === 'file:')
  const search = routeSearch('link',here?.search ?? '')
  return <a {...props} href={path + search} onClick={event=>{
    if (event.defaultPrevented || event.button !== 0 || event.altKey || event.shiftKey ||
      event.metaKey || event.ctrlKey) return
    event.preventDefault()
    visit()
  }}>{children}</a>
}

function url(screen: Screen, entry?: string) {
  const hosted = process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1'
  const files = process.env.NEXT_PUBLIC_PURRGRESS_STATIC === '1' && !hosted
  const route = (page: SitePage) => pagePath(page, window.location.pathname, files, location.protocol==='file:') + routeSearch(screen, window.location.search)
  const prefix = route('home')
  if (screen === 'projects' || screen === 'pricing') return route(screen)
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
    return (hosted ? route('templates') : prefix) + marker
  }
  if (screen === 'home') return prefix + (homeSection(window.location.hash) ? window.location.hash : '')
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
    const guard = [...guards.current].at(-1)
    return !guard || guard.check()
  }
  // Opening the storage chooser is a child action, not a request to leave
  // Settings. Still ask the board about pending edits before any transfer.
  function allowStorage() {
    const guard = [...guards.current].reverse().find((item) => !item.settings)
    return !guard || guard.check()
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
    if (old.screen === 'home' && direct === 'home' && !state?.pt?.entry) return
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
  return { guards, allow, allowStorage, freshDraft, replaceNext }
}
