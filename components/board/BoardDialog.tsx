'use client'

import { useLayoutEffect, useRef, type KeyboardEvent as KeyEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useLanguage } from '../Language'
import { useBeforeLeave } from '../Navigation'

const focusable =
  'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), details > summary, a[href], [tabindex]:not([tabindex="-1"])'

// A proof request may be opened from another sheet. Keep focus and Escape
// with the top layer, including when a lower layer unmounts during a save.
const layers: { panel: HTMLElement; origin: HTMLElement | null }[] = []
let priorOverflow = ''
let underlying: HTMLElement | null = null
let inertBefore = false
let hiddenBefore: string | null = null
export default function BoardDialog({
  title,
  onClose,
  children,
  sheet = false,
  settings = false,
  onBack,
  coatPicker,
}: {
  title: string
  onClose: () => void
  children: ReactNode
  sheet?: boolean
  settings?: boolean
  onBack?: () => void
  coatPicker?: (event: KeyEvent<HTMLElement>) => void
}) {
  const panel = useRef<HTMLElement>(null)
  const close = useRef(onBack ?? onClose)
  useBeforeLeave(
    () => {
      close.current()
      return false
    },
    true,
    settings,
  )
  useLayoutEffect(() => {
    close.current = onBack ?? onClose
  }, [onClose, onBack])

  useLayoutEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const current = panel.current
    if (!current) return
    if (!layers.length) {
      priorOverflow = document.body.style.overflow
      underlying = document.querySelector<HTMLElement>('main.app-shell')
      inertBefore = !!underlying?.inert
      hiddenBefore = underlying?.getAttribute('aria-hidden') ?? null
      if (underlying) underlying.inert = true
      document.body.style.overflow = 'hidden'
    }
    const parent = layers.at(-1)?.panel
    if (parent) {
      parent.inert = true
      current.dataset.subdialog = 'true'
    } else delete current.dataset.subdialog
    const layer = { panel: current, origin: previous }
    layers.push(layer)
    const initial = current.querySelector<HTMLElement>('[data-start-focus]') ?? current
    const loading = initial !== current && initial.matches(':disabled')
    ;(loading ? current : initial).focus({ preventScroll: true })
    // Back can reopen a control before a request (e.g. loading contacts)
    // makes it available. Keep keyboard focus in the dialog in the meantime.
    const ready = loading ? new MutationObserver(() => {
      if (initial.matches(':disabled')) return
      ready?.disconnect()
      if (layers.at(-1) !== layer || document.activeElement !== current || !current.contains(initial)) return
      initial.focus({ preventScroll: true })
      initial.scrollIntoView({ block: 'nearest' })
    }) : null
    ready?.observe(initial, { attributes: true, attributeFilter: ['disabled'] })
    // Some accessibility trees still enumerate role=dialog on inert siblings.
    // Move focus out before hiding the older dialog from those trees.
    const previousLayer = parent ?? underlying
    previousLayer?.setAttribute('aria-hidden', 'true')
    if (initial !== current && !loading) initial.scrollIntoView({ block: 'nearest' })
    const handleKey = (event: KeyboardEvent) => {
      if (layers.at(-1) !== layer || event.defaultPrevented || event.isComposing) return
      if (event.key === 'Escape') {
        event.preventDefault()
        close.current()
      }
      if (event.key !== 'Tab' || !panel.current) return
      const elements = Array.from(panel.current.querySelectorAll<HTMLElement>(focusable)).filter(
        (element) => !element.closest('[inert]') && element.getClientRects().length > 0,
      )
      if (!elements.length) {
        event.preventDefault()
        panel.current.focus()
        return
      }
      const first = elements[0]
      const last = elements[elements.length - 1]
      if (
        event.shiftKey &&
        (document.activeElement === first || document.activeElement === panel.current)
      ) {
        event.preventDefault()
        last.focus()
      } else if (
        !event.shiftKey &&
        (document.activeElement === last || document.activeElement === panel.current)
      ) {
        event.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', handleKey)
    return () => {
      ready?.disconnect()
      document.removeEventListener('keydown', handleKey)
      const index = layers.indexOf(layer)
      if (index < 0) return
      layers.splice(index, 1)
      const child = layers[index]
      if (child) {
        // A confirmation can close both layers in a single render. Restore
        // the surviving trigger, not the button in the disappearing editor.
        child.origin = layer.origin
        if (index === 0) delete child.panel.dataset.subdialog
        return
      }
      const app = underlying
      const older = layers.at(-1)?.panel
      if (older) {
        older.removeAttribute('aria-hidden')
        older.inert = false
      } else {
        document.body.style.overflow = priorOverflow
        if (app) {
          if (hiddenBefore === null) app.removeAttribute('aria-hidden')
          else app.setAttribute('aria-hidden', hiddenBefore)
          app.inert = inertBefore
        }
        underlying = null
      }
      if (layer.origin?.isConnected && layer.origin !== document.body) {
        layer.origin.focus({ preventScroll: true })
      }
      // Linking a role or publishing a report can remove the trigger after
      // React has restored focus. Never steal it from a new dialog or input.
      if (older && layer.origin && document.activeElement === layer.origin) {
        requestAnimationFrame(() => {
          if (layers.at(-1)?.panel === older && older.isConnected &&
              document.activeElement === document.body && !layer.origin?.isConnected) {
            older.focus({ preventScroll: true })
          }
        })
      }
      // A tour link can open a sheet before there was a trigger on the board.
      if (document.activeElement === document.body || current.contains(document.activeElement)) {
        const heading = older ?? app?.querySelector<HTMLElement>('h1')
        if (heading) {
          heading.tabIndex = -1
          heading.focus({ preventScroll: true })
        }
      }
    }
  }, [])

  if (typeof document === 'undefined') return null
  return createPortal(
    <div className="board-dialog-layer">
      <div
        className={coatPicker ? 'theme-onboarding-backdrop' : 'task-editor-backdrop'}
        onClick={onClose}
        aria-hidden="true"
      />
      <section
        ref={panel}
        className={
          coatPicker
            ? 'theme-onboarding-modal pt-picker'
            : 'task-editor-modal board-dialog-panel' + (sheet ? ' pt-sheet' : '')
        }
        onKeyDown={coatPicker}
        onClickCapture={(event) => {
          // Safari doesn't always focus a clicked button before opening the next dialog.
          const button = event.target instanceof Element ? event.target.closest('button') : null
          if (button && event.currentTarget.contains(button) && button !== document.activeElement)
            button.focus({ preventScroll: true })
        }}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
      >
        {children}
      </section>
    </div>,
    document.body,
  )
}

// The same two choices protect unsaved changes in settings and editors.
// The safe action receives focus, so Enter cannot silently discard work.
export function DiscardChanges({
  onKeep,
  onDiscard,
  detail,
}: {
  onKeep: () => void
  onDiscard: () => void
  detail?: string
}) {
  const tr = useLanguage()
  return (
    <BoardDialog title={tr('Bỏ thay đổi?')} onClose={onKeep}>
      <div className="pt-modal-head pg-discard">
        <h2>{tr('Bỏ thay đổi?')}</h2>
      </div>
      <p className="pt-hint">{detail ?? tr('Bạn còn thay đổi chưa lưu. Bỏ phần vừa sửa?')}</p>
      <div className="pt-actions">
        <button type="button" className="pt-quiet pt-remove" onClick={onDiscard}>
          {tr('Bỏ thay đổi')}
        </button>
        <button type="button" data-start-focus className="primary-action" onClick={onKeep}>
          {tr('Tiếp tục sửa')}
        </button>
      </div>
    </BoardDialog>
  )
}
