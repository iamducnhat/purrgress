import { useEffect, useLayoutEffect } from 'react'
import type { Scheme, ThemeId } from '@/lib/themes'

const lens = [
  '.pt-period',
  'button.primary-action',
  '.tour-primary',
  'button.choose-theme',
  '.pt-layout button',
  '.topbar .pg-signin',
  '.pt-filter-item[aria-pressed="true"]',
  '.tour-cats button',
].join(',')

// Track light on one control, never the whole pane. An animation frame reads
// one rect, then paints a small gradient. Nothing moves or resizes the target.
function usePearlLight(theme: ThemeId) {
  useEffect(() => {
    if (theme !== 'white-pearl') return
    const enabled = matchMedia(
      '(hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference) and (forced-colors:none)',
    )
    const reduce = matchMedia('(prefers-reduced-transparency:reduce)')
    let current: HTMLElement | null = null
    let frame = 0
    let x = 0,
      y = 0
    function clear() {
      cancelAnimationFrame(frame)
      frame = 0
      current?.style.removeProperty('--pearl-light')
      current = null
    }
    function paint() {
      frame = 0
      if (!current?.isConnected) return clear()
      const r = current.getBoundingClientRect()
      current.style.setProperty(
        '--pearl-light',
        Math.round(x - r.left) + 'px ' + Math.round(y - r.top) + 'px',
      )
    }
    function reflect(event: PointerEvent) {
      const next =
        enabled.matches &&
        !reduce.matches &&
        event.pointerType === 'mouse' &&
        event.target instanceof Element
          ? event.target.closest<HTMLElement>(lens)
          : null
      if (next !== current) clear()
      if (!next || next.matches(':disabled')) return
      current = next
      x = event.clientX
      y = event.clientY
      if (!frame) frame = requestAnimationFrame(paint)
    }
    document.addEventListener('pointermove', reflect, { passive: true })
    document.addEventListener('pointerleave', clear)
    document.addEventListener('scroll', clear, true)
    window.addEventListener('blur', clear)
    enabled.addEventListener('change', clear)
    reduce.addEventListener('change', clear)
    return () => {
      document.removeEventListener('pointermove', reflect)
      document.removeEventListener('pointerleave', clear)
      document.removeEventListener('scroll', clear, true)
      window.removeEventListener('blur', clear)
      enabled.removeEventListener('change', clear)
      reduce.removeEventListener('change', clear)
      clear()
    }
  }, [theme])
}

/** Apply foreground, chrome and background as one palette. Hover transitions
 * would otherwise interpolate a previous coat's colours through the new one. */
export function useThemeSurface(theme: ThemeId, scheme: Scheme, ready = true) {
  usePearlLight(theme)
  useLayoutEffect(() => {
    if (!ready) return
    const root = document.documentElement
    if (root.dataset.theme === theme && root.dataset.scheme === scheme) return
    root.dataset.changingCoat = ''
    root.dataset.theme = theme
    root.dataset.scheme = scheme
    const restore = () => {
      delete root.dataset.changingCoat
    }
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(restore)
    })
    return () => {
      cancelAnimationFrame(frame)
      restore()
    }
  }, [ready, theme, scheme])
}
