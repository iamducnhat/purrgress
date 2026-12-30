'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { ArrowRightLeft, ChevronDown, CircleHelp, Laptop, LogIn } from 'lucide-react'
import { useLanguage } from '../Language'

export default function StorageHint({
  signIn,
  compact = false,
}: {
  signIn?: () => void
  compact?: boolean
}) {
  const tr = useLanguage()
  const [open, setOpen] = useState(false)
  const id = useId()
  const container = useRef<HTMLDivElement>(null)
  const title = signIn ? tr('Đổi nơi lưu') : tr('Có thể đổi sau')
  useEffect(() => {
    if (!open || !compact) return
    function outside(event: Event) {
      if (event.target instanceof Node && !container.current?.contains(event.target)) setOpen(false)
    }
    function key(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      setOpen(false)
      container.current?.querySelector('button')?.focus()
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
      document.removeEventListener('keydown', key)
    }
  }, [open, compact])
  return (
    <div className="pg-place-hint" ref={container}>
      <div>
        {!compact &&
          (signIn ? (
            <span>
              <Laptop size={15} />
              {tr('Trình duyệt này')}
            </span>
          ) : (
            <strong>{tr('Nơi lưu')}</strong>
          ))}
        <button
          type="button"
          className="pt-link"
          aria-label={title}
          title={title}
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen(!open)}
        >
          {compact && !signIn ? <CircleHelp size={17} /> : <ArrowRightLeft size={14} />}
          <span>{title}</span>
          {!compact && <ChevronDown size={13} />}
        </button>
      </div>
      <div hidden={!open} id={id}>
        <p>
          {tr(
            'Để chuyển hoặc sao chép dự án, mở Cài đặt dự án rồi chọn Đổi nơi lưu.',
          )}
        </p>
        {signIn && (
          <button
            type="button"
            className="pt-link"
            aria-haspopup="dialog"
            onClick={() => {
              // The sign-in item disappears with this popover. Return focus to
              // its visible trigger when the account dialog closes.
              container.current?.querySelector('button')?.focus({ preventScroll: true })
              setOpen(false)
              signIn()
            }}
          >
            <LogIn size={15} />
            {tr('Đăng nhập để chọn nơi lưu')}
          </button>
        )}
      </div>
    </div>
  )
}
