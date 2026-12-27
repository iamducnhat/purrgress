'use client'

import { useLanguage } from '@/components/Language'
import CatSticker, { portraitUrl } from '@/components/CatSticker'
import { Check } from 'lucide-react'
import { useBeforeLeave } from './Navigation'
import { createPortal } from 'react-dom'
import { useEffect, useRef, useState } from 'react'
import {
  THEMES,
  DARK_SWATCHES,
  colorScheme,
  dualCoat,
  type Appearance,
  type ThemeId,
} from '@/lib/themes'
import AppearanceSwitcher, { useSystemDark } from './AppearanceSwitcher'

export default function ThemePicker({
  theme,
  mode,
  onModeChange,
  onChange,
  onSave,
  onClose,
  location,
  sample,
  synced,
  reset,
  error,
  saving = false,
}: {
  location?: string
  sample?: boolean
  synced?: boolean
  reset?: () => void
  error?: string
  saving?: boolean
  theme: ThemeId
  mode: Appearance
  onModeChange: (mode: Appearance) => void
  onChange: (id: ThemeId) => void
  onSave: () => void
  onClose: () => void
}) {
  const tr = useLanguage()
  const prefersDark = useSystemDark()
  const panel = useRef<HTMLElement>(null)
  const [first] = useState(theme)
  const close = useRef(onClose)
  const waiting = useRef(saving)
  useEffect(() => {
    close.current = onClose
    waiting.current = saving
  }, [onClose, saving])
  const [dismiss] = useState(() => () => {
    if (!waiting.current) close.current()
  })
  useBeforeLeave(() => {
    dismiss()
    return false
  })
  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const root = document.querySelector('main')
    const previousInert = root?.inert ?? false
    if (root) root.inert = true
    panel.current?.querySelector<HTMLButtonElement>('[aria-pressed=true]')?.focus()
    function keydown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault()
        dismiss()
      }
      if (!panel.current) return
      const active = document.activeElement
      if (
        active instanceof HTMLButtonElement &&
        active.dataset.coat &&
        !e.altKey &&
        !e.metaKey &&
        !e.ctrlKey
      ) {
        const options = Array.from(panel.current.querySelectorAll<HTMLButtonElement>('[data-coat]'))
        const columns = options.filter((button) => button.offsetTop === options[0].offsetTop).length
        const index = options.indexOf(active)
        const next: Record<string, number> = {
          ArrowLeft: index - 1,
          ArrowRight: index + 1,
          ArrowUp: index - columns,
          ArrowDown: index + columns,
          Home: 0,
          End: options.length - 1,
        }
        if (Object.hasOwn(next, e.key)) {
          e.preventDefault()
          const target = options[next[e.key]]
          if (target) {
            target.focus()
            target.click()
          }
        }
      }
      if (e.key !== 'Tab') return
      const items = panel.current.querySelectorAll<HTMLButtonElement>('button:not([tabindex="-1"])')
      if (e.shiftKey && document.activeElement === items[0]) {
        e.preventDefault()
        items[items.length - 1].focus()
      } else if (!e.shiftKey && document.activeElement === items[items.length - 1]) {
        e.preventDefault()
        items[0].focus()
      }
    }
    document.addEventListener('keydown', keydown)
    return () => {
      document.body.style.overflow = overflow
      if (root) root.inert = previousInert
      document.removeEventListener('keydown', keydown)
      previous?.focus({ preventScroll: true })
    }
  }, [dismiss])
  return createPortal(
    <>
      <div className="theme-onboarding-backdrop" onClick={dismiss} aria-hidden="true" />
      <section
        ref={panel}
        className="theme-onboarding-modal pt-picker"
        role="dialog"
        aria-label={tr('Chọn giao diện')}
        aria-modal="true"
      >
        <div className="pt-picker-title">
          <h2>{tr('Chọn giao diện')}</h2>
          {dualCoat(theme) && <AppearanceSwitcher mode={mode} onChange={onModeChange} />}
        </div>
        {(location || synced) && (
          <div className="pg-coat-scope">
            <span>
              {sample
                ? tr('Tải lại để khôi phục bảng mẫu')
                : location
                  ? tr('Dự án · {0}', location)
                  : tr('Mặc định của tài khoản')}
            </span>
            {reset && (
              <button type="button" disabled={saving} className="pt-link" onClick={reset}>
                {tr('Dùng mặc định')}
              </button>
            )}
          </div>
        )}
        <div className="theme-onboarding-grid" inert={saving}>
          {THEMES.map((item) => {
            const scheme = colorScheme(item.id, mode, prefersDark)
            const swatches =
              dualCoat(item.id) && scheme === 'dark' ? DARK_SWATCHES[item.id] : item.swatches
            return (
              <button
                key={item.id}
                data-coat={item.id}
                data-scheme={scheme}
                type="button"
                className={'theme-onboarding-card' + (theme === item.id ? ' active' : '')}
                aria-label={item.name}
                title={tr(item.avatarAlt)}
                aria-pressed={theme === item.id}
                onClick={() => onChange(item.id)}
              >
                <span
                  className="theme-onboarding-thumb-blur"
                  aria-hidden="true"
                  style={{ backgroundImage: 'url(' + portraitUrl(item) + ')' }}
                />
                <CatSticker cat={item} className="theme-onboarding-thumb-cat" />
                <strong>{item.name}</strong>
                <span className="pt-colors" aria-hidden="true">
                  {swatches.map((color) => (
                    <i key={color} style={{ backgroundColor: color }} />
                  ))}
                </span>
                {theme === item.id && (
                  <span className="pt-picked">
                    <Check size={14} />
                  </span>
                )}
              </button>
            )
          })}
        </div>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="theme-actions">
          <button className="pt-quiet" disabled={saving} type="button" onClick={dismiss}>
            {tr('Hủy')}
          </button>
          <button
            className="primary-action theme-onboarding-confirm"
            type="button"
            disabled={saving}
            onClick={onSave}
          >
            {saving ? tr('Đang lưu…') : sample ? tr('Áp dụng') : tr('Lưu giao diện')}
          </button>
          <span className="visually-hidden" role="status">
            {theme === first ? '' : THEMES.find((t) => t.id === theme)?.name}
          </span>
        </div>
      </section>
    </>,
    document.body,
  )
}
