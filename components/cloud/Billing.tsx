'use client'
import {PolicyLinks} from '@/components/Policy'
import { useEffect, useState } from 'react'
import { ChevronDown, ExternalLink, RefreshCw } from 'lucide-react'
import { database } from '@/lib/cloud/client'
import { useLanguage } from '../Language'

type Tier = 'free' | 'pro' | 'team'
type State = {
  enabled: boolean
  mode?: 'sandbox' | 'live'
  tier?: Tier
  customer?: boolean
  until?: string
  state?: string
  cancelAtEnd?: boolean
  url?: string
}
const offers = [
  ['pro', 'Pro', 4, 15, 4],
  ['team', 'Team', 10, 40, 12],
] as const

async function request(op: 'status' | 'portal' | 'checkout', tier?: Tier) {
  const db = await database()
  const {
    data: { session },
  } = await db.auth.getSession()
  if (!session) throw new Error('session')
  const r = await fetch('/api/billing/' + op, {
    method: 'POST',
    cache: 'no-store',
    redirect: 'error',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + session.access_token,
    },
    body: JSON.stringify(tier ? { tier } : {}),
    signal: AbortSignal.timeout(15000),
  })
  if (!r.ok) throw new Error(r.status === 409 ? 'pending' : 'unavailable')
  return (await r.json()) as State
}

export default function Billing({
  startOpen,
  refresh,
}: {
  startOpen: boolean
  refresh: () => Promise<void>
}) {
  const tr = useLanguage()
  const [open, setOpen] = useState(startOpen)
  const [status, setStatus] = useState<State>()
  const [tick, check] = useState(0)
  const [busy, setBusy] = useState(false)
  const [issue, setIssue] = useState('')
  useEffect(() => {
    if (!open) return
    let alive = true
    void request('status').then(
      (state) => {
        if (!alive) return
        setStatus(state)
        if (state.enabled && state.mode === 'live') void refresh()
      },
      () => {
        if (alive) setStatus({ enabled: false })
      },
    )
    return () => {
      alive = false
    }
  }, [open, tick, refresh])
  const test = status?.mode === 'sandbox'
  const active = status?.enabled && (!test || startOpen)
  const manage =
    status?.customer &&
    (status?.tier !== 'free' ||
      ['incomplete', 'paused', 'unpaid', 'past_due'].includes(status.state ?? ''))
  async function visit(tier?: Tier) {
    if (!active || busy) return
    setBusy(true)
    setIssue('')
    try {
      const link = await request(tier ? 'checkout' : 'portal', tier)
      const url = new URL(link.url ?? '')
      if (
        url.origin !== (test ? 'https://sandbox.polar.sh' : 'https://polar.sh') ||
        url.username ||
        url.password
      )
        throw new Error('origin')
      location.assign(url.href)
    } catch (error) {
      setIssue(
        error instanceof Error && error.message === 'pending'
          ? 'Đang chờ Polar cập nhật. Hãy làm mới trước khi thử lại.'
          : 'Chưa mở được Polar. Hãy thử lại sau.',
      )
      setBusy(false)
    }
  }
  return (
    <section className="pt-offers">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        {tr('So sánh các gói')} <ChevronDown size={15} />
      </button>
      {open && (
        <div>
          <PolicyLinks mode="billing"/>
          {!active && (
            <p className="pt-hint">
              {tr('Gói trả phí chưa mở. Bạn vẫn có thể dùng Free và tạo dự án trên máy.')}
            </p>
          )}
          {active && test && (
            <p className="pt-sandbox-note">
              <strong>Polar Sandbox</strong> ·{' '}
              {tr(
                'Không thu tiền. Gói đang thử là {0}.',
                status?.tier === 'pro' ? 'Pro' : status?.tier === 'team' ? 'Team' : 'Free',
              )}
            </p>
          )}
          <p className="pt-hint">
            {tr('Số thành viên tính cả bạn. Dự án trên máy không tính vào hạn mức.')}
          </p>
          <div className="pt-offer">
            <span>
              <strong>Free</strong>
              <small>{tr('{0} dự án · {1} thành viên', 3, 2)}</small>
            </span>
            <b>{tr('{0} USD/tháng', 0)}</b>
          </div>
          {offers.map(([tier, label, amount, projects, people]) => (
            <div className="pt-offer" key={tier}>
              <span>
                <strong>{label}</strong>
                <small>{tr('{0} dự án · {1} thành viên', projects, people)}</small>
              </span>
              {active && !manage ? (
                <button
                  disabled={busy}
                  type="button"
                  className="pt-quiet"
                  onClick={() => void visit(tier)}
                >
                  {tr('{0} USD/tháng', amount)} <ExternalLink size={14} />
                </button>
              ) : (
                <b>{tr('{0} USD/tháng', amount)}</b>
              )}
            </div>
          ))}
          {active && status?.cancelAtEnd && status.until && (
            <p>
              {tr('Dùng đến hết ngày {0}.', new Date(status.until).toLocaleDateString(tr.language))}
            </p>
          )}
          {issue && (
            <p role="alert" className="form-error">
              {tr.message(issue)}
            </p>
          )}
          {(active || startOpen) && (
            <div className="tool-line">
              {active && status?.customer && (
                <button
                  disabled={busy}
                  type="button"
                  className="pt-quiet"
                  onClick={() => void visit()}
                >
                  {tr('Quản lý thuê bao')} <ExternalLink size={14} />
                </button>
              )}
              <button
                disabled={busy}
                type="button"
                className="pt-ghost"
                onClick={() => {
                  setIssue('')
                  check((n) => n + 1)
                }}
              >
                <RefreshCw size={14} />
                {tr('Làm mới')}
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
