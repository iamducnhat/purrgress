'use client'

import {PolicyLinks} from '@/components/Policy'
import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react'
import { Cable, Check, Copy, ShieldCheck, X } from 'lucide-react'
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

export function Privacy({ page }: { page: 'home' | 'tour' | 'projects' | 'board' }) {
  const tr = useLanguage()
  const t = hostedCopy[tr.language]
  const title = useId()
  const dialog = useRef<HTMLDialogElement>(null)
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
    dialog.current?.close()
  }
  return (
    <>
      <button
        className="pg-privacy-open pt-link"
        type="button"
        aria-haspopup="dialog"
        onClick={() => {
          setFailure(false)
          dialog.current?.showModal()
        }}
      >
        <ShieldCheck size={15} aria-hidden="true" />
        {t.privacy} · {optedIn ? t.on : t.off}
      </button>
      {page!=='board'&&<PolicyLinks/>}
      <dialog className="pg-privacy" ref={dialog} aria-labelledby={title}>
        <div className="pg-privacy-head">
          <h2 id={title}>{t.heading}</h2>
          <button
            type="button"
            className="pt-quiet"
            onClick={() => dialog.current?.close()}
            aria-label={tr('Đóng')}
          >
            <X size={18} />
          </button>
        </div>
        <p>{t.counts}</p>
        <p>{t.explain}</p>
        <PolicyLinks mode="privacy"/>
        {failure && <p role="alert">{t.failed}</p>}
        {blocked ? (
          <p>{temporaryTab ? tr('Purrgress luôn tắt thống kê sử dụng trong tab tạm.') : t.blocked}</p>
        ) : (
          <div className="pg-privacy-actions">
            {!optedIn && (
              <button type="button" className="pt-quiet" onClick={() => choose(false)}>
                {t.leaveOff}
              </button>
            )}
            <button type="button" className="primary-action" onClick={() => choose(!optedIn)}>
              {optedIn ? t.turnOff : t.allow}
            </button>
          </div>
        )}
      </dialog>
    </>
  )
}

export function HostedAgent() {
  const { language } = useLanguage()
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
      <div className="pt-side-title">
        <Cable size={18} aria-hidden="true" />
        <h2 id="connect-mcp" tabIndex={-1}>
          {t.connect}
        </h2>
      </div>
      <p>{t.setup}</p>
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
      <p className="microcopy">{t.handling}</p>
    </section>
  )
}
