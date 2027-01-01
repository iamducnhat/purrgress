'use client'
import FocusPanel, { leavePanel } from '../board/FocusPanel'
import { PolicyLinks } from '@/components/Policy'
import { useEffect, useRef, useState } from 'react'
import { temporaryTab } from '@/lib/browser-storage'
import { measure } from '@/lib/hosted/usage'
import {
  ArrowRight,
  Check,
  Clock3,
  ExternalLink,
  Info,
  Minus,
  RefreshCw,
  ShieldCheck,
  CircleHelp,
} from 'lucide-react'
import type { Cloud } from '@/lib/cloud/use-cloud'
import type { Tier, State } from '@/lib/cloud/billing'
import {
  billingDestination,
  checkoutAction,
  hasSubscription,
  onCheckoutRestore,
} from '@/lib/cloud/checkout'
import { useLanguage } from '../Language'

import { offers } from '@/lib/cloud/offers'

// Each tab represents an active project. The marks use the current coat's
// colors and are decorative, so a screen reader skips straight to the limits.
function Folders({ count }: { count: number }) {
  return (
    <svg className="pg-tier-mark" viewBox="0 0 92 60" aria-hidden="true" fill="none">
      {Array.from({ length: count }, (_, i) => (
        <g
          key={i}
          transform={
            'translate(' +
            (21 + (i - (count - 1) / 2) * 10) +
            ' ' +
            (9 + (i - (count - 1) / 2) * 4) +
            ') rotate(' +
            (i - (count - 1) / 2) * 8 +
            ' 24 20)'
          }
        >
          <path
            d="M2 6Q2 3 5 3H18L24 9H43Q47 9 47 13V34Q47 38 43 38H6Q2 38 2 34Z"
            stroke="currentColor"
            strokeWidth="1.5"
            vectorEffect="non-scaling-stroke"
            fill="var(--pg-folder)"
          />
          <path
            d="M4 15H48Q51 15 50 19L47 35Q46.5 38 43 38H6Q2.5 38 2.5 35L1 19Q.5 15 4 15Z"
            stroke="currentColor"
            strokeWidth="1.5"
            vectorEffect="non-scaling-stroke"
            fill="color-mix(in srgb, currentColor 8%, var(--pg-folder))"
          />
          <path
            d="M11 26L13.7 29L19 23"
            stroke="currentColor"
            strokeWidth="1.7"
            vectorEffect="non-scaling-stroke"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M24 26H38"
            stroke="currentColor"
            strokeWidth="1.5"
            vectorEffect="non-scaling-stroke"
            strokeOpacity=".5"
            strokeLinecap="round"
          />
        </g>
      ))}
    </svg>
  )
}

type Props = {
  cloud: Cloud
  compact?: boolean
  returning: boolean
  billingReturn?: 'return' | 'sandbox'
  signIn?: () => void
  onStart: () => void
  onProjects: () => void
  onDetails?: () => void
}
const hosted = process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1'
const connect =
  process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1' ? () => import('@/lib/cloud/billing') : undefined

export default function Billing({
  cloud,
  compact,
  returning,
  billingReturn,
  signIn,
  onStart,
  onProjects,
  onDetails,
}: Props) {
  const tr = useLanguage()
  const [panel, open] = useState<number | 'terms' | 'report' | 'pro' | 'team'>()
  function close() {
    open(undefined)
  }
  const [loaded, setStatus] = useState<{ subject?: string; state: State }>()
  const [readReason, readAgain] = useState<{ returning: boolean }>()
  const [opening, setOpening] = useState<'pro' | 'team' | 'portal'>()
  const busy = !!opening
  const flight = useRef<symbol | null>(null)
  const [issue, setIssue] = useState<'pending' | 'unavailable'>()
  const [failed, fail] = useState(false)
  const [checking, setChecking] = useState(billingReturn === 'return')
  const account = cloud.account?.id
  const status = loaded?.subject === account ? loaded?.state : undefined
  const refresh = cloud.refresh
  function recheck() {
    setIssue(undefined)
    setChecking(true)
    readAgain({ returning: false })
  }
  useEffect(() => {
    if (!connect || compact || !account) return
    // Browser Back may restore the exact React tree from before the redirect.
    // Drop the old navigation and re-read status without replaying checkout.
    const stop = onCheckoutRestore(window, () => {
      flight.current = null
      setOpening(undefined)
      setIssue(undefined)
      setChecking(true)
      readAgain({ returning: true })
    })
    return () => {
      stop()
      flight.current = null
    }
  }, [account, compact])
  useEffect(() => {
    if (!connect || compact || !cloud.hydrated) return
    let alive = true
    let timer: ReturnType<typeof setTimeout>
    const api = connect()
    // The redirect can arrive before a signed subscription event. The URL is
    // never proof of payment. Re-read the account, never repeat the checkout.
    const read = async (attempt: number) => {
      try {
        const client = await api
        if (!alive) return
        const state = account
          ? await client.request(account, 'status')
          : await client.availability()
        if (!alive) return
        fail(false)
        setStatus({ subject: account, state })
        if (state.enabled && state.mode === 'live') void refresh()
        const awaitingReturn =
          (readReason?.returning ?? billingReturn === 'return') && !state.pending
        if (
          account &&
          state.enabled &&
          ((state.tier === 'free' && (awaitingReturn || state.pending === 'processing')) ||
            (state.tier === 'pro' && state.customer && awaitingReturn)) &&
          attempt < 2
        ) {
          // Keep an existing Pro account usable while the portal's plan change
          // arrives. The return URL alone never grants Team.
          if (state.tier === 'pro' || state.pending === 'processing') setChecking(false)
          timer = setTimeout(() => void read(attempt + 1), attempt === 0 ? 1800 : 4500)
          return
        }
        setChecking(false)
        if (state.pendingUntil && state.pending && state.pending !== 'processing') {
          const delay = Date.parse(state.pendingUntil) - Date.now()
          if (delay > 0 && delay < 2_147_480_000)
            timer = setTimeout(() => void read(0), delay + 1000)
        }
      } catch {
        if (!alive) return
        setStatus({ subject: account, state: { enabled: false } })
        fail(true)
        setChecking(false)
      }
    }
    void read(0)
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [account, compact, cloud.hydrated, readReason, refresh, billingReturn])
  const seen = useRef(false)
  useEffect(() => {
    if (!hosted || !status?.enabled || compact || status.mode === 'sandbox' || seen.current) return
    seen.current = true
    if (process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1') measure('billing_action', 'pricing')
  }, [status, compact])
  const test = status?.mode === 'sandbox'
  const visible =
    !!status?.enabled && (!test || billingReturn === 'sandbox' || billingReturn === 'return')
  const active = !!account && visible && (test || status?.mode === 'live')
  const personal = cloud.info?.workspaces.find((w) => w.id === cloud.info?.personal)
  const current = active ? status?.tier : personal?.tier
  const manage = status && hasSubscription(status)
  const legacy =
    active &&
    !manage &&
    !status?.canSwitch &&
    (status?.pending === 'pro' || status?.pending === 'team')
  const pendingUntil =
    status?.pendingUntil && Number.isFinite(Date.parse(status.pendingUntil))
      ? new Date(status.pendingUntil).toLocaleString(tr.language, {
          month: 'short',
          day: 'numeric',
          hour: 'numeric',
          minute: '2-digit',
          second: '2-digit',
        })
      : undefined
  async function visit(tier?: Exclude<Tier, 'free'>) {
    if (!connect || !account || !active || !status || busy || checking || flight.current) return
    const action = tier ? checkoutAction(status, tier) : 'portal'
    const destination = billingDestination(status, tier)
    if (!destination) return
    const request = Symbol()
    flight.current = request
    setIssue(undefined)
    setOpening(tier ?? 'portal')
    if (process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1' && !test && action === 'choose')
      measure('billing_action', tier === 'team' ? 'choose_team' : 'choose_pro')
    try {
      const client = await connect()
      if (flight.current !== request) return
      const link = await client.request(account, destination.op, destination.tier)
      if (flight.current !== request) return
      const url = new URL(link.url ?? '')
      if (
        url.origin !== (test ? 'https://sandbox.polar.sh' : 'https://polar.sh') ||
        url.username ||
        url.password
      )
        throw new Error('origin')
      if (process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1' && !test)
        measure(
          'billing_action',
          destination.op === 'portal'
            ? 'portal'
            : action === 'resume'
              ? 'resume'
              : tier === 'team'
                ? 'open_team'
                : 'open_pro',
        )
      location.assign(url.href)
    } catch (error) {
      if (flight.current !== request) return
      flight.current = null
      setOpening(undefined)
      if (error instanceof Error && error.message === 'pending') {
        recheck()
        setIssue('pending')
        return
      }
      if (process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1' && !test)
        measure('billing_action', 'failure')
      setIssue('unavailable')
    }
  }

  function planButton(tier: Exclude<Tier, 'free'>, label: string) {
    if (!status) return null
    const action = checkoutAction(status, tier)
    if (action === 'upgrade')
      return (
        <>
          <p className="pg-plan-hint" id="pg-upgrade-help">
            {tr('Trong Polar, mở gói Pro, chọn đổi gói rồi xác nhận Team.')}
          </p>
          <button
            type="button"
            className="primary-action"
            aria-describedby="pg-upgrade-help"
            disabled={busy || checking}
            aria-busy={opening === tier}
            onClick={() => void visit(tier)}
          >
            {opening === tier ? tr('Đang mở Polar…') : tr('Nâng lên Team')}
            <ExternalLink size={16} />
          </button>
        </>
      )
    if (action === 'manage') return null
    if (action === 'processing')
      return (
        <span className="pg-current-tier">
          <Clock3 size={18} />
          {tr('Đang xác nhận thanh toán…')}
        </span>
      )
    if (action === 'legacy')
      return (
        <>
          <p className="pg-plan-hint" role="status">
            {pendingUntil
              ? tr(
                  'Phiên thanh toán {0} hết hạn lúc {2}. Sau đó bạn có thể chọn {1}.',
                  status.pending === 'pro' ? 'Pro' : 'Team',
                  label,
                  pendingUntil,
                )
              : tr('Đang chờ Polar cập nhật. Hãy làm mới trước khi thử lại.')}
          </p>
          <button type="button" className="pt-quiet" disabled={busy || checking} onClick={recheck}>
            <RefreshCw size={16} /> {tr('Kiểm tra lại')}
          </button>
        </>
      )
    return (
      <button
        type="button"
        className="primary-action"
        disabled={busy || checking}
        aria-busy={opening === tier}
        onClick={() => void visit(tier)}
      >
        {opening === tier
          ? tr('Đang mở Polar…')
          : action === 'resume'
            ? tr('Tiếp tục thanh toán gói {0}', label)
            : tr('Chọn gói {0}', label)}
        <ExternalLink size={16} />
      </button>
    )
  }

  const heading = compact ? tr('So sánh các gói') : tr('Bảng giá')
  const Title = compact ? 'h2' : 'h1'
  const rows = [
    [tr('Dự án'), tr('Chỉ tính dự án lưu vào tài khoản. Tạo bao nhiêu dự án trên máy cũng được.')],
    [
      tr('Người'),
      tr(
        'Tính cả bạn. Free cho phép 4 người cùng làm một dự án. Hai dự án còn lại có tối đa 2 người mỗi dự án.',
      ),
    ],
    [
      tr('Link chia sẻ'),
      tr(
        'Số link dùng cùng lúc cho mỗi dự án. Bạn có thể ẩn tên và nội dung miễn phí. Người đọc không chiếm chỗ trong nhóm.',
      ),
    ],
    [
      tr('Gợi ý AI'),
      tr('Bạn luôn tìm được theo từ khóa. Pro và Team còn gợi ý thao tác theo mục đích bạn nhập.'),
    ],
  ]
  const subscription = panel === 'pro' || panel === 'team' ? panel : undefined
  const offer = offers.find(([id]) => id === subscription)
  const upcoming = active && status?.pending
  const action = (tier: Tier, label: string) => {
    if (tier === current)
      return (
        <span
          className="pg-current-tier"
          aria-label={tr('Gói hiện tại')}
          role="img"
          title={tr('Gói hiện tại')}
        >
          <Check size={16} />
        </span>
      )
    if (tier === 'free')
      return (
        <button
          type="button"
          className="pt-quiet"
          aria-label={returning ? tr('Dự án của bạn') : tr('Tạo miễn phí')}
          title={returning ? tr('Dự án của bạn') : tr('Tạo miễn phí')}
          onClick={returning ? onProjects : onStart}
        >
          <ArrowRight size={18} />
        </button>
      )
    if (!hosted)
      return (
        <a
          className="pt-quiet"
          href="https://www.purrgress.app/pricing"
          aria-label={tr('Xem bảng giá') + ' · ' + label}
        >
          <ExternalLink size={16} />
        </a>
      )
    const method = active && status ? checkoutAction(status, tier) : undefined
    if (method === 'processing' || method === 'manage' || !visible || (!account && !signIn))
      return (
        <span className="pg-unavailable">
          <Minus aria-label={stateMessage ?? tr('Quản lý thuê bao')} size={16} role="img" />
        </span>
      )
    const accessible =
      method === 'upgrade'
        ? tr('Nâng lên Team')
        : method === 'resume'
          ? tr('Tiếp tục thanh toán gói {0}', label)
          : method === 'legacy'
            ? tr('Kiểm tra lại')
            : account
              ? tr('Chọn gói {0}', label)
              : tr('Đăng nhập để chọn gói') + ' ' + label
    return (
      <button
        type="button"
        className="pt-quiet"
        aria-label={accessible}
        title={accessible}
        disabled={busy || checking}
        onClick={account ? () => open(tier) : signIn}
      >
        {method === 'legacy' ? <Clock3 size={18} /> : <ArrowRight size={18} />}
      </button>
    )
  }
  const stateMessage = !hosted
    ? undefined
    : failed
      ? tr('Chưa tải được thông tin thanh toán.')
      : checking
        ? tr('Đang kiểm tra gói của bạn…')
        : !status
          ? tr('Đang tải…')
          : !visible
            ? tr('Chưa mở bán')
            : upcoming === 'processing'
              ? tr('Đang xác nhận thanh toán…')
              : upcoming
                ? tr('Tiếp tục thanh toán gói {0}', upcoming === 'pro' ? 'Pro' : 'Team')
                : active && status.cancelAtEnd && status.until
                  ? tr(
                      'Dùng đến hết ngày {0}.',
                      new Date(status.until).toLocaleDateString(tr.language),
                    )
                  : undefined
  const problem =
    issue && !checking && !failed && (issue === 'unavailable' || (!upcoming && !manage))
      ? issue === 'pending'
        ? tr('Đang chờ Polar cập nhật. Hãy làm mới trước khi thử lại.')
        : tr('Chưa mở được Polar. Hãy thử lại sau.')
      : null
  return (
    <section
      id="plans"
      className="pg-pricing"
      data-compact={!!compact}
      aria-labelledby="pg-plans-title"
    >
      <header className="pg-plan-intro">
        <Title id="pg-plans-title">{heading}</Title>
        {compact ? (
          <button type="button" className="pt-quiet" onClick={onDetails}>
            {tr('Xem bảng giá')}
            <ArrowRight size={18} />
          </button>
        ) : (
          <>
            {active && status?.customer && (
              <button
                type="button"
                className="pt-quiet"
                onClick={() => void visit()}
                disabled={busy || checking}
              >
                {opening === 'portal' ? tr('Đang mở Polar…') : tr('Quản lý thuê bao')}{' '}
                <ExternalLink size={16} />
              </button>
            )}
          </>
        )}
      </header>
      {active && test && (
        <p className="pt-sandbox-note" role="status">
          Polar Sandbox ·{' '}
          {tr(
            'Không thu tiền. Gói đang thử là {0}.',
            offers.find((o) => o[0] === current)?.[1] ?? 'Free',
          )}
        </p>
      )}
      <div className="pg-comparison">
        <table className="pg-compare" aria-labelledby="pg-plans-title">
          <thead>
            <tr>
              <td />
              {offers.map(([tier, label], i) => (
                <th key={tier} data-tier={tier} scope="col" data-current={current === tier}>
                  <Folders count={i + 1} />
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr className="pg-monthly">
              <th scope="row">{tr('USD/tháng')}</th>
              {offers.map(([tier, , price]) => (
                <td key={tier} data-current={current === tier}>
                  {price}
                </td>
              ))}
            </tr>
            {rows.map(([name], i) => (
              <tr key={i}>
                <th scope="row">
                  <button
                    type="button"
                    title={tr('Xem chi tiết')}
                    aria-haspopup="dialog"
                    className="pg-plan-info"
                    onClick={() => open(i)}
                  >
                    <span>{name}</span>
                    <Info size={14} />
                  </button>
                </th>
                {offers.map(([tier, , , projects, people, links]) => (
                  <td key={tier} data-current={current === tier}>
                    {i === 3 ? (
                      tier === 'free' ? (
                        <Minus size={16} role="img" aria-label={tr('Không có trong gói')} />
                      ) : (
                        <Check size={16} role="img" aria-label={tr('Có trong gói')} />
                      )
                    ) : i === 1 && tier === 'free' ? (
                      <button
                        className="pg-allowance"
                        type="button"
                        aria-label={tr('Tối đa 4 người ở một dự án')}
                        aria-haspopup="dialog"
                        onClick={() => open(1)}
                      >
                        {people}
                        <sup>*</sup>
                      </button>
                    ) : (
                      [projects, people, links][i]
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
          {!compact && (
            <tfoot>
              <tr>
                <th scope="row">{tr('Chọn')}</th>
                {offers.map(([tier, label]) => (
                  <td key={tier} data-current={current === tier}>
                    {action(tier, label)}
                  </td>
                ))}
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      <div className="pg-pricing-notes">
        <button type="button" aria-label={tr('Tối đa 4 người ở một dự án')} onClick={() => open(1)}>
          * {tr('1 dự án nhóm')}
        </button>
        <button type="button" onClick={() => open('terms')}>
          <CircleHelp size={16} />
          {tr('Phí và điều khoản')}
        </button>
      </div>
      {!compact && (
        <div className="pg-billing-state" aria-live="polite">
          {stateMessage && <p>{stateMessage}</p>}
          {problem && !subscription && (
            <p role="alert" className="form-error">
              {problem}
            </p>
          )}
          {!legacy && (active || failed || billingReturn) && (
            <button
              type="button"
              className="pt-ghost"
              disabled={busy || checking}
              onClick={recheck}
              aria-label={tr('Làm mới')}
              title={tr('Làm mới')}
            >
              <RefreshCw size={16} />
            </button>
          )}
        </div>
      )}
      {typeof panel === 'number' && (
        <FocusPanel title={rows[panel][0]} close={close}>
          <div className="pg-plan-body">
            <p>{rows[panel][1]}</p>
            {panel === 1 && (
              <p>{tr('Mỗi người chỉ tính một lần. Người đọc báo cáo không chiếm chỗ.')}</p>
            )}
            {panel === 2 && (
              <button type="button" className="pt-link" onClick={() => open('report')}>
                <ShieldCheck size={16} />
                {tr('Ẩn thông tin trong báo cáo')} <ArrowRight size={18} />
              </button>
            )}
          </div>
        </FocusPanel>
      )}
      {panel === 'report' && (
        <FocusPanel title={tr('Ẩn thông tin trong báo cáo')} back={() => open(2)} close={close}>
          <div className="pg-plan-body">
            <p>
              {tr(
                'Mỗi dự án có tối đa 60 lượt gợi ý ẩn tên công việc, mỗi ngày tối đa 12 lượt. Bạn luôn có thể tự chọn nội dung cần ẩn.',
              )}
            </p>
            {account && (
              <button
                type="button"
                className="pt-quiet"
                onClick={() => leavePanel(close, onProjects)}
              >
                {tr('Chọn dự án')} <ArrowRight size={18} />
              </button>
            )}
          </div>
        </FocusPanel>
      )}
      {panel === 'terms' && (
        <FocusPanel title={tr('Phí và điều khoản')} close={close}>
          <div className="pg-plan-body">
            <p>{tr('Báo cáo đầy đủ hoặc ẩn thông tin đều miễn phí ở mọi gói.')}</p>
            <p>
              {hosted
                ? tr('Gia hạn hằng tháng. Hủy trong Polar.')
                : tr(
                    'Bản này lưu dự án trên trình duyệt. Chỉ tài khoản trên purrgress.app mới dùng gói trả phí.',
                  )}
            </p>
            <PolicyLinks mode="billing" />
          </div>
        </FocusPanel>
      )}
      {subscription && offer && active && (
        <FocusPanel title={offer[1] + ' · ' + offer[2] + ' ' + tr('USD/tháng')} close={close}>
          <div className="pg-plan-body">
            {temporaryTab && (
              <p>
                {tr(
                  'Khi chuyển sang Polar, bạn sẽ rời phiên tạm. Hãy xuất dự án muốn giữ trước khi thanh toán.',
                )}
              </p>
            )}
            <p>{tr('Gia hạn hằng tháng. Hủy trong Polar.')}</p>
            <PolicyLinks mode="billing" />
            {problem && (
              <p role="alert" className="form-error">
                {problem}
              </p>
            )}
            {planButton(subscription, offer[1])}
          </div>
        </FocusPanel>
      )}
    </section>
  )
}
