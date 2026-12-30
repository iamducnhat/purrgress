import { useEffect, useState } from 'react'
import { ArrowUpRight, ChevronDown, Monitor, LogOut } from 'lucide-react'
import { clearTemporaryWork, hasTemporaryWork, temporaryTab } from '@/lib/browser-storage'
import { pagePath } from '@/lib/site-navigation'
import type { Cloud } from '@/lib/cloud/use-cloud'
import { useLanguage } from './Language'
import BoardDialog from './board/BoardDialog'

function freshTab(language: string, intent: 'account' | 'start' | 'end') {
  const page = typeof location === 'undefined' ? new URL('https://www.purrgress.app/') : location
  const path = pagePath('home', page.pathname, true, page.protocol === 'file:')
  const clean = new URL(path, page.href)
  clean.searchParams.set('temporary', '1')
  clean.searchParams.set('lang', language)
  if (intent === 'start') clean.searchParams.set('start', '1')
  clean.hash = intent === 'account' ? 'account' : 'home'
  return clean.pathname + clean.search + clean.hash
}

// Sign-in and project creation use the same explicit, isolated entry point.
// A new tab intentionally carries no fields, invite, account or board ID.
export function TemporaryOption({ intent }: { intent: 'account' | 'start' }) {
  const t = useLanguage()
  if (temporaryTab)
    return (
      <p className="pg-temporary-note">
        <Monitor size={15} aria-hidden="true" />
        {t('Tab tạm không giữ đăng nhập. Tải lại hoặc đóng tab sẽ xóa các bản chỉ lưu ở đây.')}
      </p>
    )
  return (
    <details className="pg-temporary-option">
      <summary>
        <Monitor size={15} aria-hidden="true" />
        {t('Bạn đang dùng máy chung?')}
        <ChevronDown size={16} aria-hidden="true" />
      </summary>
      <p>
        {t(
          'Tab tạm mở riêng, không mang theo nội dung vừa nhập. Tab này vẫn mở. Tải lại hoặc đóng tab tạm sẽ xóa các bản chỉ lưu ở đó.',
        )}
      </p>
      <a
        className="pt-link"
        href={freshTab(t.language, intent)}
        target="_blank"
        rel="noopener noreferrer"
      >
        {t('Mở tab tạm')} <ArrowUpRight size={15} aria-hidden="true" />
      </a>
    </details>
  )
}

// Ending from either the bar or the account menu follows one confirmation.
export function EndSession({ cloud, disabled }: { cloud: Cloud; disabled?: boolean }) {
  const t = useLanguage()
  const [state, setState] = useState<'idle' | 'ask' | 'ending' | 'failed'>('idle')
  const busy = state === 'ending'
  const close = () => {
    if (!busy) setState('idle')
  }
  async function end() {
    if (busy || disabled || cloud.busy) return
    setState('ending')
    if (cloud.account && !(await cloud.logout())) {
      setState('failed')
      return
    }
    clearTemporaryWork()
    history.replaceState(null, '', freshTab(t.language, 'end'))
    location.reload()
  }
  return (
    <>
      <button
        type="button"
        className="pt-link"
        disabled={disabled || cloud.busy || busy}
        onClick={() => setState('ask')}
      >
        <LogOut size={15} aria-hidden="true" /> {t('Kết thúc phiên')}
      </button>
      {state !== 'idle' && (
        <BoardDialog title={t('Kết thúc phiên tạm?')} onClose={close}>
          <div className="pt-modal-head">
            <h2>{t('Kết thúc phiên tạm?')}</h2>
          </div>
          <p className="pt-hint">
            {t(
              'Bạn sẽ đăng xuất. Dự án, mẫu và nội dung chỉ lưu trong tab này sẽ mất. Hãy xuất dự án cần giữ ra tệp JSON trước. Dữ liệu trên tài khoản và tệp đã tải xuống vẫn còn.',
            )}
          </p>
          {state === 'failed' && (
            <p className="pg-issue" role="alert">
              {t('Chưa đăng xuất được. Kiểm tra kết nối và thử lại.')}
            </p>
          )}
          <div className="pt-actions">
            <button
              type="button"
              className="pt-quiet pt-remove"
              disabled={busy || cloud.busy}
              onClick={end}
            >
              {t('Kết thúc phiên')}
            </button>
            <button
              type="button"
              data-start-focus
              className="primary-action"
              disabled={busy}
              onClick={close}
            >
              {t('Quay lại')}
            </button>
          </div>
        </BoardDialog>
      )}
    </>
  )
}

// Keep the limit visible even inside a project. A cached page restored via
// browser history must not resurrect a temporary session after navigation.
export function TemporaryBar({ cloud }: { cloud: Cloud }) {
  const t = useLanguage()
  useEffect(() => {
    function guard(event: BeforeUnloadEvent) {
      if (!hasTemporaryWork()) return
      event.preventDefault()
      event.returnValue = true
    }
    function hide(event: PageTransitionEvent) {
      if (event.persisted) document.documentElement.style.visibility = 'hidden'
    }
    function restore(event: PageTransitionEvent) {
      if (event.persisted) location.reload()
    }
    window.addEventListener('beforeunload', guard)
    window.addEventListener('pagehide', hide)
    window.addEventListener('pageshow', restore)
    return () => {
      window.removeEventListener('beforeunload', guard)
      window.removeEventListener('pagehide', hide)
      window.removeEventListener('pageshow', restore)
    }
  }, [])
  return (
    <aside className="pg-temporary-bar" aria-label={t('Phiên tạm')}>
      <div>
        <b>{t('Phiên tạm')}</b>
        <span>{t('Tải lại hoặc đóng tab sẽ xóa các bản chỉ lưu ở đây.')}</span>
      </div>
      <EndSession cloud={cloud} />
    </aside>
  )
}
