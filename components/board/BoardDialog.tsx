'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useBeforeLeave } from '../Navigation'

const focusable =
  'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), details > summary, a[href], [tabindex]:not([tabindex="-1"])'

// A proof request may be opened from another sheet. Keep focus and Escape
// with the top layer, including when a lower layer unmounts during a save.
const layers:HTMLElement[]=[]
let priorOverflow=''
let underlying:HTMLElement|null=null
let inertBefore=false
export default function BoardDialog({
  title,
  onClose,
  children,
  sheet = false,
}: {
  title: string
  onClose: () => void
  children: ReactNode
  sheet?: boolean
}) {
  const panel = useRef<HTMLElement>(null)
  const close = useRef(onClose)
  useBeforeLeave(() => {
    close.current()
    return false
  })
  useEffect(() => {
    close.current = onClose
  }, [onClose])

  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const current=panel.current
    if(!current)return
    if(!layers.length){
      priorOverflow=document.body.style.overflow
      underlying=document.querySelector<HTMLElement>('main.app-shell')
      inertBefore=!!underlying?.inert
      if(underlying)underlying.inert=true
      document.body.style.overflow='hidden'
    }
    const parent=layers.at(-1)
    if(parent)parent.inert=true
    layers.push(current)
    const initial = panel.current?.querySelector<HTMLElement>('[data-start-focus]') ?? panel.current
    initial?.focus({ preventScroll: true })
    const handleKey = (event: KeyboardEvent) => {
      if(layers.at(-1)!==current || event.defaultPrevented)return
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
      document.removeEventListener('keydown', handleKey)
      const top=layers.at(-1)===current
      const index=layers.indexOf(current)
      if(index!==-1)layers.splice(index,1)
      if (!top)return
      const app=underlying
      const older=layers.at(-1)
      if(older)older.inert=false
      else {
        document.body.style.overflow=priorOverflow
        if(app)app.inert=inertBefore
        underlying=null
      }
      if (previous?.isConnected && previous !== document.body) {
        previous.focus({ preventScroll: true })
      }
      // A tour link can open a sheet before there was a trigger on the board.
      if (document.activeElement === document.body) {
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
      <div className="task-editor-backdrop" onClick={onClose} aria-hidden="true" />
      <section
        ref={panel}
        className={'task-editor-modal board-dialog-panel' + (sheet ? ' pt-sheet' : '')}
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
