import { useId, useEffect, useRef, useState } from 'react'
import { ArrowUpRight, Check, Plus, X } from 'lucide-react'
import { useLanguage } from '../Language'
import { extractLines } from '@/lib/intake'

export type Note = { text: string; done: boolean }
export const emptyNote: Note = { text: '', done: false }

type Props = {
  value: Note
  change: (note: Note) => void
  pending: boolean
  context: string
  first: boolean
  close?: () => void
  more: () => string | null
  save: () => Promise<string | null>
}

export default function QuickEntry({
  value,
  change,
  pending,
  context,
  first,
  close,
  more,
  save,
}: Props) {
  const tr = useLanguage()
  const input = useRef<HTMLTextAreaElement>(null)
  const submitting = useRef(false)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [focusOnMount] = useState(() => (close ? 'always' : first ? 'desktop' : 'never'))
  const help = useId()
  const count = extractLines(value.text).length
  const busy = pending || saving

  useEffect(() => {
    const field = input.current
    if (!field) return
    if (
      focusOnMount === 'always' ||
      (focusOnMount === 'desktop' && window.matchMedia('(pointer: fine)').matches)
    ) {
      field.focus({ preventScroll: true })
      field.scrollIntoView({ block: 'nearest' })
    }
  }, [focusOnMount])

  async function submit() {
    if (!count || busy || submitting.current) return
    submitting.current = true
    setSaving(true)
    try {
      const issue = await save()
      setError(issue)
      if (!issue) change(emptyNote)
      input.current?.focus({ preventScroll: true })
    } catch {
      setError(tr('Không thể lưu kế hoạch.'))
    } finally {
      submitting.current = false
      setSaving(false)
    }
  }
  const placeholder = first
    ? tr('Bạn muốn làm gì trước?')
    : tr('Gõ việc tiếp theo hoặc dán danh sách')
  return (
    <form
      className="pg-capture"
      aria-label={tr('Thêm nhanh')}
      aria-busy={busy}
      onSubmit={(e) => {
        e.preventDefault()
        void submit()
      }}
    >
      <div className="pg-capture-line">
        <Plus size={17} aria-hidden="true" />
        <textarea
          ref={input}
          rows={Math.min(5, value.text.split('\n').length)}
          aria-label={tr('Tên công việc')}
          aria-describedby={help}
          aria-invalid={!!error}
          placeholder={placeholder}
          value={value.text}
          readOnly={busy}
          onChange={(e) => {
            change({ ...value, text: e.target.value })
            setError(null)
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing || e.keyCode === 229) return
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              if (!e.repeat) void submit()
            }
            if (e.key === 'Escape' && !busy) {
              if (close) close()
              else e.currentTarget.blur()
            }
          }}
        />
        <button className="primary-action" type="submit" disabled={busy || !count}>
          {saving ? tr('Đang lưu…') : count > 1 ? tr('Thêm {0} việc', count) : tr('Thêm')}
        </button>
        {close && (
          <button
            className="pt-ghost"
            type="button"
            disabled={busy}
            aria-label={tr('Đóng')}
            onClick={close}
          >
            <X size={16} />
          </button>
        )}
      </div>
      <div className="pg-capture-tools">
        <button
          type="button"
          aria-pressed={value.done}
          disabled={busy}
          onClick={() => change({ ...value, done: !value.done })}
        >
          <span>{value.done && <Check size={12} strokeWidth={3} />}</span>
          {tr('Đã làm xong')}
        </button>
        {count <= 1 && (
          <button
            type="button"
            disabled={busy}
            aria-haspopup="dialog"
            onClick={() => setError(more())}
          >
            {tr('Thêm chi tiết')} <ArrowUpRight size={14} />
          </button>
        )}
        <small id={help}>
          {context && <span>{context}</span>}
          <span className="pg-entry-hint">
            {count > 1 ? tr('Mỗi dòng một việc') : tr('Nhấn Enter để thêm')}
          </span>
        </small>
      </div>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </form>
  )
}
