import {
  useCallback,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
  type KeyboardEvent,
  type ReactNode,
} from 'react'
import { Check } from 'lucide-react'
import { useLanguage } from '../Language'
import { activityColumns, activityLevels, moveInCalendar } from './activity-data'

// Colour encodes volume only. A tick is independent of the number of edits.
// In the reader a tick has a different meaning, and deadlines aren't disclosed.
export function ActivityKey({ kind }: { kind: 'project' | 'report' }) {
  const t = useLanguage()
  return (
    <div className="pg-heat-key">
      <span className="pg-heat-scale">
        {kind === 'project' ? t('Số thay đổi') : t('Số lần lưu')}
        <span dir="ltr">
          {activityLevels.map((level) => (
            <i key={level} className="pg-square" data-level={level}>
              {level}
              {level === activityLevels.length && '+'}
            </i>
          ))}
        </span>
      </span>
      <span>
        <Check size={15} strokeWidth={2.5} aria-hidden="true" />
        {kind === 'project' ? t('Đã xong') : t('Đã xác nhận')}
      </span>
      {kind === 'project' && (
        <>
          <span>
            <i className="pg-square" data-due="due" />
            {t('Đến hạn')}
          </span>
          <span>
            <i className="pg-square" data-due="late" />
            {t('Quá hạn')}
          </span>
        </>
      )}
    </div>
  )
}

// Board and read-only report share a single sizing rule.
export function useActivityColumns(target: RefObject<HTMLElement | null>) {
  const [count, setCount] = useState(28)
  useLayoutEffect(() => {
    const el = target.current
    if (!el) return
    const measure = () => {
      if (el.clientWidth) setCount(activityColumns(el.clientWidth))
    }
    const resize = new ResizeObserver(measure)
    resize.observe(el)
    measure()
    return () => resize.disconnect()
  }, [target])
  return count
}

type Preview = {
  date?: string
  keyboard: boolean
  label: string
  detail: string
  x: number
  y: number
  below: boolean
}

function stopOn(grid: HTMLElement, cell: HTMLButtonElement) {
  const last = grid.querySelector<HTMLButtonElement>('button[tabindex="0"]')
  if (last === cell) return
  if (last) last.tabIndex = -1
  cell.tabIndex = 0
}

// Keep transient hover state independent of the event list. The text is also
// provided on each button so it is available without a mouse or the preview.
export default function ActivityGrid({
  children,
  columns,
}: {
  children: ReactNode
  columns: number
}) {
  const tr = useLanguage()
  const help = useId()
  const grid = useRef<HTMLDivElement>(null)
  const [preview, show] = useState<Preview>()
  const current = useRef<HTMLButtonElement | null>(null)
  const hovering = useRef<HTMLButtonElement | null>(null)
  const keyboardMode = useRef(false)
  const pending = useRef<number | undefined>(undefined)
  const clear = useCallback(() => {
    window.clearTimeout(pending.current)
    current.current = null
    hovering.current = null
    keyboardMode.current = false
    show(undefined)
  }, [])

  useLayoutEffect(() => {
    const el = grid.current
    if (!el) return
    // A new date range can remove the last focused day.
    const entry =
      el.querySelector<HTMLButtonElement>('button:enabled[tabindex="0"]') ??
      el.querySelector<HTMLButtonElement>('button:enabled[aria-pressed="true"]') ??
      el.querySelector<HTMLButtonElement>('button.pg-square:enabled') ??
      el.querySelector<HTMLButtonElement>('button:enabled')
    if (entry) stopOn(el, entry)
  }, [children])

  const inspect = useCallback(
    (cell: HTMLButtonElement, keyboard: boolean) => {
      const holder = grid.current
      if (!holder || !holder.contains(cell) || !cell.dataset.preview || cell.disabled) {
        clear()
        return
      }
      const rect = cell.getBoundingClientRect()
      const outer = holder.getBoundingClientRect()
      // Keep all dates visible for small teams. A long roster can be taller
      // than the viewport, so pin the preview to the focused cell instead.
      const nav = holder.closest('main')?.querySelector('.topbar')?.getBoundingClientRect()
      const top = Math.max(0, nav?.bottom ?? 0)
      const viewport = window.visualViewport?.height ?? window.innerHeight
      const space = keyboard ? 138 : 116
      const aboveGrid = outer.top - top >= space
      const belowGrid = viewport - outer.bottom >= space
      const whole = outer.height <= 210 && (aboveGrid || belowGrid)
      const below = whole ? !aboveGrid : rect.top - top < space && viewport - rect.bottom >= space
      const anchor = whole ? outer : rect
      current.current = cell
      keyboardMode.current = keyboard
      if (keyboard) hovering.current = null
      show({
        date: cell.dataset.previewDate,
        keyboard,
        label: cell.dataset.preview,
        detail: cell.dataset.detail ?? '',
        x: rect.left - outer.left + rect.width / 2,
        y: (below ? anchor.bottom : anchor.top) - outer.top,
        below,
      })
    },
    [clear],
  )

  useLayoutEffect(() => {
    function adjust() {
      const cell = current.current
      // Arrow keys can scroll the board to keep the focused day in view.
      if (keyboardMode.current && cell && cell === document.activeElement) inspect(cell, true)
      else clear()
    }
    function dismiss(e: globalThis.KeyboardEvent) {
      if (e.key === 'Escape') clear()
    }
    window.addEventListener('keydown', dismiss)
    window.addEventListener('resize', adjust)
    window.addEventListener('scroll', adjust, { passive: true })
    return () => {
      window.clearTimeout(pending.current)
      window.removeEventListener('keydown', dismiss)
      window.removeEventListener('resize', adjust)
      window.removeEventListener('scroll', adjust)
    }
  }, [clear, inspect])

  function hover(cell: HTMLButtonElement | null) {
    if (cell === hovering.current) return
    hovering.current = cell
    window.clearTimeout(pending.current)
    if (cell === current.current && !keyboardMode.current) return
    if (!cell || cell.disabled) {
      // The small gaps between dates should not cause flicker.
      pending.current = window.setTimeout(clear, 75)
      return
    }
    if (current.current) inspect(cell, false)
    else pending.current = window.setTimeout(() => inspect(cell, false), 170)
  }

  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    if (event.altKey || event.shiftKey || !(event.target instanceof HTMLButtonElement)) return
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key))
      return
    const target = event.target
    const rows = Array.from(
      event.currentTarget.querySelectorAll<HTMLElement>('.pg-grid-row:not(.pg-dates)'),
    )
    const positions = rows.map((row) =>
      Array.from(
        row.querySelectorAll<HTMLButtonElement>('button:enabled'),
        (cell) => Number(cell.parentElement!.getAttribute('aria-colindex')) - 1,
      ),
    )
    const row = rows.findIndex((r) => r.contains(target))
    if (row < 0) return
    const col = Array.from(rows[row].children).findIndex((cell) => cell.contains(target))
    const next = moveInCalendar(positions, row, col, event.key, event.ctrlKey || event.metaKey)
    if (!next) return
    event.preventDefault()
    const button = rows[next[0]].children[next[1]].querySelector<HTMLButtonElement>('button')
    button?.focus()
    if (button) inspect(button, true)
  }
  return (
    <div className="pg-grid-scroll">
      <div
        ref={grid}
        role="grid"
        className="pg-heat"
        data-keyboard={preview?.keyboard || undefined}
        aria-label={tr('Hoạt động theo ngày')}
        aria-describedby={help}
        style={{ '--pg-cols': columns } as CSSProperties}
        onFocus={(e) => {
          const button = e.target
          if (!(button instanceof HTMLButtonElement)) return
          stopOn(e.currentTarget, button)
          window.clearTimeout(pending.current)
          if (button.matches(':focus-visible')) inspect(button, true)
        }}
        onBlur={clear}
        onKeyDown={navigate}
        onClickCapture={clear}
        onPointerMove={(e) => {
          if (e.pointerType === 'touch') return
          const cell = (e.target as Element).closest<HTMLButtonElement>('button[data-preview]')
          hover(cell)
        }}
        onPointerLeave={() => {
          // Scrolling with Ctrl+End can move the grid under a stationary mouse.
          // Only pointer previews should disappear in that case.
          if (!keyboardMode.current) clear()
        }}
        onPointerDown={clear}
      >
        {children}
      </div>
      <span id={help} className="visually-hidden">
        {tr('Dùng phím mũi tên để di chuyển. Nhấn Enter để xem chi tiết hoặc Tab để tới lịch sử.')}
      </span>
      {preview && (
        <div
          className="pg-day-preview"
          aria-hidden="true"
          data-below={preview.below}
          style={{ top: preview.y, '--pg-peek-x': preview.x + 'px' } as CSSProperties}
        >
          <strong>
            <b>{preview.label}</b>
            {preview.date && <time>{preview.date}</time>}
          </strong>
          <span>{preview.detail}</span>
          {preview.keyboard && <small>← ↑ ↓ → &nbsp; · &nbsp; Enter</small>}
        </div>
      )}
    </div>
  )
}
