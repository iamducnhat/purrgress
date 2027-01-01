'use client'

import FocusPanel from './board/FocusPanel'
import { PolicyLinks } from '@/components/Policy'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Cable, Check, Copy, ShieldCheck, ChevronRight } from 'lucide-react'
import { useLanguage } from './Language'
import { temporaryTab } from '@/lib/browser-storage'
import { hostedCopy } from '@/lib/hosted/copy'
import { allowed, measure, privacySignal, publicView, setUsage } from '@/lib/hosted/usage'
import { MCP_ENDPOINT } from '@/lib/public-links'

// Remounting the footer or changing consent in this tab must not count another visit.
const record = /* @__PURE__ */ publicView(measure)

function subscribe(callback: () => void) {
  window.addEventListener('storage', callback)
  window.addEventListener('purrgress-privacy', callback)
  return () => {
    window.removeEventListener('storage', callback)
    window.removeEventListener('purrgress-privacy', callback)
  }
}

export function Privacy({
  page,
  compact = false,
}: {
  compact?: boolean
  page: 'home' | 'tour' | 'projects' | 'board'
}) {
  const tr = useLanguage()
  const t = hostedCopy[tr.language]
  const [sheet, setSheet] = useState<'choice' | 'more'>()
  const close = () => setSheet(undefined)
  const back = () => setSheet('choice')
  const optedIn = useSyncExternalStore(subscribe, allowed, () => false)
  const blocked = privacySignal()
  const [failure, setFailure] = useState(false)
  useEffect(() => {
    if (optedIn && (page === 'home' || page === 'tour')) record(page)
  }, [optedIn, page])
  function choose(value: boolean) {
    if (!setUsage(value)) {
      setFailure(true)
      return
    }
    window.dispatchEvent(new Event('purrgress-privacy'))
    close()
  }
  return (
    <>
      <button
        className="pg-privacy-open pt-link"
        type="button"
        aria-haspopup="dialog"
        aria-label={t.privacy + ' · ' + (optedIn ? t.on : t.off)}
        title={t.privacy + ' · ' + (optedIn ? t.on : t.off)}
        onClick={() => {
          setFailure(false)
          setSheet('choice')
        }}
      >
        <ShieldCheck size={15} aria-hidden="true" />
        {!compact && (
          <>
            {t.privacy} · {optedIn ? t.on : t.off}
          </>
        )}
      </button>
      {!compact && page !== 'board' && <PolicyLinks />}
      {sheet === 'choice' && (
        <FocusPanel key="choice" title={t.privacy + ' · ' + (optedIn ? t.on : t.off)} close={close}>
          <section className="pg-privacy">
            {blocked ? (
              <p>
                {temporaryTab
                  ? tr('Purrgress luôn tắt thống kê sử dụng trong tab tạm.')
                  : t.blocked}
              </p>
            ) : (
              <p>{t.summary}</p>
            )}
            <button type="button" className="pt-link" onClick={() => setSheet('more')}>
              {t.more} <ChevronRight size={16} />
            </button>
            {failure && <p role="alert">{t.failed}</p>}
            {!blocked && (
              <div className="pg-privacy-actions">
                {!optedIn && (
                  <button type="button" className="pt-quiet" onClick={() => choose(false)}>
                    {t.leaveOff}
                  </button>
                )}
                <button type="button" className="pt-quiet" onClick={() => choose(!optedIn)}>
                  {optedIn ? t.turnOff : t.allow}
                </button>
              </div>
            )}
          </section>
        </FocusPanel>
      )}
      {sheet === 'more' && (
        <FocusPanel key="more" title={t.more} back={back} close={close}>
          <section className="pg-privacy">
            <p data-reading>{t.counts}</p>
            <p data-reading>{t.explain}</p>
            <p data-reading>{t.retention}</p>
            <PolicyLinks mode="privacy" />
          </section>
        </FocusPanel>
      )}
    </>
  )
}

export function HostedAgent({ guide }: { guide: () => void }) {
  const tr = useLanguage()
  const { language } = tr
  const t = hostedCopy[language]
  const [copied, setCopied] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 3000)
    return () => clearTimeout(timer)
  }, [copied])
  return (
    <section className="pg-connect" aria-labelledby="connect-mcp">
      <button
        type="button"
        id="connect-mcp"
        className="pt-link"
        aria-haspopup="dialog"
        onClick={guide}
      >
        <Cable size={16} aria-hidden />
        {tr('Hướng dẫn')}
      </button>
      <input
        type="text"
        aria-label={t.copy}
        value={MCP_ENDPOINT}
        readOnly
        dir="ltr"
        spellCheck={false}
        ref={input}
        onFocus={(e) => e.target.select()}
      />
      <button
        type="button"
        className="pt-quiet"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(MCP_ENDPOINT)
            measure('tool_used', 'mcp_copy')
            setCopied(true)
          } catch {
            input.current?.focus()
            input.current?.select()
          }
        }}
      >
        {copied ? <Check size={15} /> : <Copy size={15} />}
        <span aria-live="polite">{copied ? t.copied : t.copy}</span>
      </button>
      <p className="microcopy">
        {tr(
          'AI gửi kế hoạch cho Purrgress. Bản nháp mã hóa trong 2 giờ. Ai có liên kết cũng mở được.',
        )}
      </p>
    </section>
  )
}
