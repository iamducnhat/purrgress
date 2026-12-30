'use client'

import { useLanguage } from '@/components/Language'
import CatSticker, { portraitUrl } from '@/components/CatSticker'
import { Check } from 'lucide-react'
import { BackButton } from './Navigation'
import BoardDialog from './board/BoardDialog'
import { useState, type KeyboardEvent } from 'react'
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
  const [first] = useState(theme)
  const dismiss = () => {
    if (!saving) onClose()
  }
  function choose(e: KeyboardEvent<HTMLElement>) {
    const active = e.target
    if (saving || e.altKey || e.metaKey || e.ctrlKey ||
      !(active instanceof HTMLButtonElement) || !active.dataset.coat) return
    const options = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('[data-coat]'))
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
  return (
    <BoardDialog title={tr('Chọn giao diện')} onClose={dismiss} coatPicker={choose}>
      <div className="pt-picker-title">
        <BackButton nested onBack={dismiss} disabled={saving} />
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
              data-start-focus={theme === item.id || undefined}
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
    </BoardDialog>
  )
}
