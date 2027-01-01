import { useLanguage } from '@/components/Language'
import { useId, useLayoutEffect, useRef, useState, type ReactNode, type PointerEvent } from 'react'
import { Check } from 'lucide-react'
import type { Subtask } from '@/lib/types'
import { metrics, sections } from '@/lib/subtasks'

type Props = {
  heading?: string
  sectionName?: ReactNode
  compactTitle?: string
  countPartId?: string
  parts: Subtask[]
  shownPart?: string
  locked: boolean
  pending: boolean
  onProgress: (id: string, value: number) => void
}
type Control = Omit<Props, 'parts' | 'shownPart'> & { part: Subtask }

function Scale({ part, locked, pending, onProgress, heading, countPartId }: Control) {
  const tr = useLanguage()
  const [preview, setPreview] = useState<number | null>(null)
  const [editing, setEditing] = useState<string | null>(null)
  const [error, setError] = useState(false)
  const gesture = useRef<'pointer' | 'key' | null>(null)
  const value = preview ?? part.value
  const busy = locked || pending
  const count = useRef<HTMLInputElement>(null)
  const enterCount = part.id === countPartId
  useLayoutEffect(() => {
    if (enterCount) count.current?.scrollIntoView({ block: 'center' })
  }, [enterCount])
  const unit = part.unit || tr('nấc')
  const errorId = useId()
  const rangeId = useId()
  // Small counts have one segment per unit. A long measurement stays continuous.
  const segments = part.steps <= 24 ? part.steps : 0
  const filled = (100 * value) / part.steps + '%'
  function cancel() {
    gesture.current = null
    setPreview(null)
  }
  function position(event: PointerEvent<HTMLInputElement>) {
    // The visual endpoints are inset by half the handle. Read the actual size
    // so zoom and a different handle in forced-colors mode keep both ends reachable.
    const { left, width } = event.currentTarget.getBoundingClientRect()
    const radius =
      (event.currentTarget.parentElement?.querySelector('.pt-grip')?.clientWidth ?? 0) / 2
    const fraction = (event.clientX - left - radius) / Math.max(1, width - 2 * radius)
    return Math.round(part.steps * Math.min(1, Math.max(0, fraction)))
  }
  function valid(next: number) {
    return Number.isInteger(next) && next >= 0 && next <= part.steps
  }
  function discardEntry() {
    setEditing(null)
    setError(false)
  }
  function commit(next: number) {
    gesture.current = null
    setPreview(null)
    if (!busy && !valid(next)) {
      // Keep the unsaved entry visible for correction. Never mark a
      // restored valid number as invalid, or write a clamped value.
      setError(true)
      return
    }
    discardEntry()
    if (!busy && next !== part.value) onProgress(part.id, next)
  }
  return (
    <div className="pt-scale" data-complete={value === part.steps} data-sliding={preview !== null}>
      <div className="pt-scale-label">
        <span>{heading || part.title}</span>
        <label className="pt-reading">
          <input
            type="number"
            ref={count}
            data-start-focus={(enterCount && !busy) || undefined}
            enterKeyHint="done"
            inputMode="numeric"
            min={0}
            max={part.steps}
            step={1}
            value={editing ?? String(value)}
            aria-invalid={error}
            aria-errormessage={error ? errorId : undefined}
            aria-describedby={rangeId}
            aria-label={tr('Số đã làm · {0}', part.title)}
            style={{ width: Math.max(2, String(part.steps).length) + 0.75 + 'ch' }}
            readOnly={busy}
            onFocus={(e) => e.currentTarget.select()}
            onClick={(e) => {
              if (editing === null) e.currentTarget.select()
            }}
            onChange={(e) => {
              setEditing(e.currentTarget.value)
              setError(false)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                if (valid(e.currentTarget.valueAsNumber)) e.currentTarget.blur()
                else {
                  setError(true)
                  e.currentTarget.select()
                }
              }
              if (e.key === 'Escape' && editing !== null) {
                e.preventDefault()
                e.stopPropagation()
                discardEntry()
              }
            }}
            onBlur={(e) => {
              if (editing !== null && gesture.current !== 'pointer')
                commit(e.currentTarget.valueAsNumber)
            }}
          />
          <span aria-hidden="true">/</span>
          <span>
            {part.steps} {unit}
          </span>
        </label>
      </div>
      <span id={rangeId} hidden>
        {' '}
        {tr('Từ 0 đến {0} {1}', part.steps, unit)}{' '}
      </span>
      <div className="pt-scale-input">
        <div className="pt-scale-track" aria-hidden="true" data-stepped={!!segments}>
          {segments ? (
            Array.from({ length: segments }, (_, i) => <span key={i} data-done={i < value} />)
          ) : (
            <>
              <span style={{ width: filled }} />
              <i className="pt-ruler" />
            </>
          )}
          <i className="pt-grip" style={{ left: filled }} />
        </div>
        <input
          type="range"
          min={0}
          max={part.steps}
          step={1}
          value={value}
          aria-label={part.title}
          aria-valuetext={value + ' / ' + part.steps + ' ' + unit}
          disabled={locked}
          aria-disabled={busy}
          onPointerDown={(e) => {
            if (e.button !== 0 || !e.isPrimary) return
            e.preventDefault()
            if (busy) return
            gesture.current = 'pointer'
            discardEntry()
            e.currentTarget.focus({ preventScroll: true })
            e.currentTarget.setPointerCapture(e.pointerId)
            setPreview(position(e))
          }}
          onPointerMove={(e) => {
            if (gesture.current === 'pointer' && e.isPrimary) setPreview(position(e))
          }}
          onLostPointerCapture={() => {
            if (gesture.current === 'pointer') cancel()
          }}
          onPointerCancel={cancel}
          onPointerUp={(e) => {
            if (gesture.current === 'pointer' && e.isPrimary) commit(position(e))
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape' && gesture.current) {
              e.preventDefault()
              e.stopPropagation()
              cancel()
              return
            }
            if (gesture.current === 'pointer') {
              e.preventDefault()
              return
            }
            if (
              ![
                'ArrowLeft',
                'ArrowUp',
                'ArrowRight',
                'ArrowDown',
                'Home',
                'End',
                'PageUp',
                'PageDown',
              ].includes(e.key)
            )
              return
            if (busy) {
              e.preventDefault()
              return
            }
            discardEntry()
            gesture.current = 'key'
          }}
          onKeyUp={(e) => {
            if (gesture.current === 'key') commit(e.currentTarget.valueAsNumber)
          }}
          onBlur={(e) => {
            if (gesture.current === 'key') commit(e.currentTarget.valueAsNumber)
            else if (gesture.current === 'pointer') cancel()
          }}
          onChange={(e) => {
            if (busy) return
            if (gesture.current === null) commit(e.currentTarget.valueAsNumber)
            else setPreview(e.currentTarget.valueAsNumber)
          }}
        />
      </div>
      {error && (
        <p id={errorId} className="form-error" role="alert">
          {' '}
          {tr(
            'Nhập số nguyên từ 0 đến {0}. Tiến độ vẫn là {1}/{2} {3}.',
            part.steps,
            part.value,
            part.steps,
            unit,
          )}{' '}
        </p>
      )}
    </div>
  )
}

function Part(control: Control) {
  const { part, pending, locked, onProgress } = control
  const tr = useLanguage()
  if (part.kind === 'slider') return <Scale {...control} />
  if (part.kind === 'choice')
    return (
      <div className="pt-decision">
        <strong>{part.title}</strong>
        <div className="pt-choices" role="group" aria-label={part.title}>
          {part.options?.map((option, i) => (
            <button
              key={i}
              type="button"
              disabled={pending || locked}
              aria-pressed={part.value === i + 1}
              onClick={() => {
                if (part.value !== i + 1) onProgress(part.id, i + 1)
              }}
            >
              {option}
            </button>
          ))}
        </div>
        {part.value > 0 && !locked && (
          <button
            type="button"
            className="pt-link"
            disabled={pending}
            onClick={() => onProgress(part.id, 0)}
          >
            {tr('Bỏ lựa chọn')}
          </button>
        )}
      </div>
    )
  return (
    <label className="pt-part-check">
      <input
        type="checkbox"
        checked={part.value === 1}
        aria-disabled={locked || pending}
        disabled={locked}
        onChange={(e) => {
          if (!pending && !locked) onProgress(part.id, Number(e.currentTarget.checked))
        }}
      />
      <span aria-hidden="true">{part.value === 1 && <Check size={14} strokeWidth={2.8} />}</span>
      <span>{part.title}</span>
    </label>
  )
}
export default function Tracking({ parts, compactTitle, sectionName, shownPart, ...control }: Props) {
  const tr = useLanguage()
  const compact =
    parts.length === 1 &&
    parts[0].kind === 'slider' &&
    parts[0].title === control.heading &&
    !parts[0].group
  const info = metrics(parts)
  return (
    <section className="pt-parts" aria-label={tr('Tiến độ từng phần')} aria-busy={control.pending}>
      {!compact && !shownPart && (
        <h3>
          {sectionName ?? (parts.length === 1 ? tr('Tiến độ') : tr('Việc con'))}
          {parts.length > 1 && <small> {tr('Đã xong {0}/{1}', info.done, info.total)} </small>}
        </h3>
      )}
      {/* Limit the visible controls, never the denominator of a group. */}
      {sections(parts).filter(g=>!shownPart||g.parts.some(p=>p.id===shownPart)).map((group) => (
        <div className="pt-parts-group" key={group.label}>
          {group.label && (
            <h4>
              {group.label}
              <span>
                {group.parts.some((p) => p.kind === 'slider')
                  ? metrics(group.parts).percent + '%'
                  : metrics(group.parts).done + '/' + group.parts.length}
              </span>
            </h4>
          )}
          {group.parts.filter(p=>!shownPart||p.id===shownPart).map((part) => (
            <Part
              key={part.id}
              part={part}
              {...control}
              heading={compact ? (compactTitle ?? tr('Tiến độ')) : undefined}
            />
          ))}
        </div>
      ))}
    </section>
  )
}
