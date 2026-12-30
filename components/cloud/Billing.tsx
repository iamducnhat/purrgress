'use client'
import { PolicyLinks } from '@/components/Policy'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { temporaryTab } from '@/lib/browser-storage'
import { measure } from '@/lib/hosted/usage'
import {
  ArrowRight,
  Check,
  Clock3,
  ExternalLink,
  FolderClosed,
  Link2,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react'
import type { Cloud } from '@/lib/cloud/use-cloud'
import type { Tier, State } from '@/lib/cloud/billing'
import { billingDestination, checkoutAction, hasSubscription, onCheckoutRestore } from '@/lib/cloud/checkout'
import { useLanguage } from '../Language'

const offers = [
  ['free', 'Free', 0, 3, 4, 1],
  ['pro', 'Pro', 4, 15, 4, 10],
  ['team', 'Team', 10, 40, 12, 10],
] as const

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
            (22 + i * 9 - (count - 1) * 4) +
            ' ' +
            (7 + i * 4) +
            ') rotate(' +
            (i - (count - 1) / 2) * 8 +
            ' 24 20)'
          }
        >
          <path
            d="M2 6Q2 3 5 3H18L24 9H43Q47 9 47 13V34Q47 38 43 38H6Q2 38 2 34Z"
            stroke="currentColor"
            strokeWidth="1.45"
            fill="var(--pg-folder)"
          />
          <path
            d="M4 15H48Q51 15 50 19L47 35Q46.5 38 43 38H6Q2.5 38 2.5 35L1 19Q.5 15 4 15Z"
            stroke="currentColor"
            strokeWidth="1.45"
            fill="var(--pg-folder)"
          />
          <path
            d="M11 26L13.7 29L19 23"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M24 26H38"
            stroke="currentColor"
            strokeWidth="2"
            strokeOpacity=".45"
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
        const awaitingReturn = (readReason?.returning ?? billingReturn === 'return') && !state.pending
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
  }, [status,compact])
  const test = status?.mode === 'sandbox'
  const visible =
    !!status?.enabled && (!test || billingReturn === 'sandbox' || billingReturn === 'return')
  const active = !!account && visible && (test || status?.mode === 'live')
  const personal = cloud.info?.workspaces.find((w) => w.id === cloud.info?.personal)
  const current = active ? status?.tier : personal?.tier
  const manage = status && hasSubscription(status)
  const legacy = active && !manage && !status?.canSwitch &&
    (status?.pending === 'pro' || status?.pending === 'team')
  const pendingUntil = status?.pendingUntil && Number.isFinite(Date.parse(status.pendingUntil))
    ? new Date(status.pendingUntil).toLocaleString(tr.language, {
        month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', second: '2-digit',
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
        measure('billing_action', destination.op === 'portal' ? 'portal' : action === 'resume' ? 'resume' : tier === 'team' ? 'open_team' : 'open_pro')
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
      if (process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1' && !test) measure('billing_action','failure')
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
            <ExternalLink size={15} />
          </button>
        </>
      )
    if (action === 'manage') return null
    if (action === 'processing')
      return (
        <span className="pg-current-tier">
          <Clock3 size={15} />
          {tr('Đang xác nhận thanh toán…')}
        </span>
      )
    if (action === 'legacy')
      return (
        <>
          <p className="pg-plan-hint" role="status">
            {pendingUntil
              ? tr('Phiên thanh toán {0} hết hạn lúc {2}. Sau đó bạn có thể chọn {1}.', status.pending === 'pro' ? 'Pro' : 'Team', label, pendingUntil)
              : tr('Đang chờ Polar cập nhật. Hãy làm mới trước khi thử lại.')}
          </p>
          <button type="button" className="pt-quiet" disabled={busy || checking} onClick={recheck}>
            <RefreshCw size={15} /> {tr('Kiểm tra lại')}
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
        {opening === tier ? tr('Đang mở Polar…')
          : action === 'resume' ? tr('Tiếp tục thanh toán gói {0}', label)
          : tr('Chọn gói {0}', label)}
        <ExternalLink size={15} />
      </button>
    )
  }

  const heading = compact ? tr('So sánh các gói') : tr('Bảng giá')
  const Title = compact ? 'h2' : 'h1'
  const tiers = offers.map(([tier, label, price, projects, people, links]) => ({
    tier,
    label,
    price,
    benefits: [
      [FolderClosed, tr('{0} dự án trên tài khoản', projects)],
      [Users, tier === 'free'
        ? tr('Tổng cộng 4 người. Một dự án có thể có cả 4, hai dự án còn lại tối đa 2 người mỗi dự án.')
        : tr('Cả {0} người có thể cùng làm mọi dự án.', people)],
      [Link2, tr('{0} liên kết báo cáo mỗi dự án', links)],
      [tier === 'free' ? Search : Sparkles, tier === 'free'
        ? tr('Tìm thao tác theo từ khóa')
        : tr('Tìm theo từ khóa và nhận gợi ý bằng AI')],
    ] as const,
  }))
  return (
    <section
      id="plans"
      className="pg-pricing"
      data-compact={!!compact}
      aria-labelledby="pg-plans-title"
    >
      <header className="pg-plan-intro">
        <div>
          <Title id="pg-plans-title">{heading}</Title>
          <p>
            {tr(
              'Bạn luôn có thể tạo dự án trên máy, chia sẻ báo cáo và ẩn thông tin miễn phí.',
            )}
          </p>
        </div>
        {compact && (
          <button type="button" className="pt-quiet" onClick={onDetails}>
            {tr('Xem bảng giá')} <ArrowRight size={16} />
          </button>
        )}
      </header>
      {temporaryTab && !compact && active && account && (
        <p className="pg-plan-hint">
          {tr('Khi chuyển sang Polar, bạn sẽ rời phiên tạm. Hãy xuất dự án muốn giữ trước khi thanh toán.')}
        </p>
      )}
      {active && test && (
        <p className="pt-sandbox-note" role="status">
          <strong>Polar Sandbox</strong> ·{' '}
          {tr(
            'Không thu tiền. Gói đang thử là {0}.',
            offers.find((o) => o[0] === current)?.[1] ?? 'Free',
          )}
        </p>
      )}
      <div className="pg-tiers" style={{ '--pg-benefits': tiers[0].benefits.length } as CSSProperties}>
        {tiers.map(({ tier, label, price, benefits }, index) => (
          <article className="pg-tier" key={tier} data-current={!compact && current === tier}>
            <div className="pg-tier-name">
              <h3>{label}</h3>
              <Folders count={index + 1} />
            </div>
            <div className="pg-rate">
              <strong>{price}</strong> <span>{tr('USD/tháng')}</span>
            </div>
            <ul>
              {benefits.map(([Icon, text]) => (
                <li key={text}>
                  <Icon size={16} />
                  {text}
                </li>
              ))}
            </ul>
            {!compact && (
              <div className="pg-offer-actions">
                {current === tier ? (
                  <span className="pg-current-tier">
                    <Check size={15} />
                    {tr('Gói hiện tại')}
                  </span>
                ) : tier === 'free' ? (
                  <button
                    type="button"
                    className="pt-quiet"
                    onClick={returning ? onProjects : onStart}
                  >
                    {returning ? tr('Dự án của bạn') : tr('Tạo dự án')} <ArrowRight size={15} />
                  </button>
                ) : visible && !account && signIn ? (
                  <button
                    type="button"
                    className="pt-quiet"
                    onClick={signIn}
                    aria-label={tr('Đăng nhập để chọn gói') + ' ' + label}
                  >
                    {tr('Chọn gói {0}', label)} <ArrowRight size={15} />
                  </button>
                ) : active ? (
                  planButton(tier, label)
                ) : !hosted ? (
                  <a className="pt-quiet" href="https://www.purrgress.app/pricing">
                    {tr('Xem bảng giá')} <ExternalLink size={15} />
                  </a>
                ) : !visible && status && !failed ? (
                  <span className="pg-not-open">{tr('Chưa mở bán')}</span>
                ) : null}
              </div>
            )}
          </article>
        ))}
      </div>
      <p className="pg-tier-note">
        {tr('Tính cả bạn, mỗi người chỉ chiếm một chỗ dù tham gia nhiều dự án. Dự án trên máy và người đọc báo cáo không tính vào hạn mức.')}
      </p>
      {!compact && (
        <>
          <div className="pg-billing-state" aria-live="polite">
            <div>
              {!hosted ? (
                <p>
                  {tr(
                    'Bản này lưu dự án trên trình duyệt. Chỉ tài khoản trên purrgress.app mới dùng gói trả phí.',
                  )}
                </p>
              ) : failed ? (
                <p>{tr('Chưa tải được thông tin thanh toán.')}</p>
              ) : checking ? (
                <p>{tr('Đang kiểm tra gói của bạn…')}</p>
              ) : !status ? (
                <p>{tr('Đang tải…')}</p>
              ) : !visible ? (
                <p>{tr('Gói trả phí chưa mở. Bạn vẫn có thể dùng Free và tạo dự án trên máy.')}</p>
              ) : (
                <p>
                  {tr(
                    'Gói trả phí tự gia hạn hằng tháng. Bạn có thể hủy trước kỳ tiếp theo trong Polar.',
                  )}
                </p>
              )}
              {active && !checking && status?.pending && (status.pending === 'processing' || status.canSwitch) && (
                <p role="status">
                  {status.pending === 'processing'
                    ? tr('Polar đang xác nhận thanh toán. Hãy làm mới sau vài phút. Bạn không cần thanh toán lại.')
                    : tr('Bạn có thể tiếp tục với {0} hoặc chọn gói khác trước khi thanh toán.', status.pending === 'pro' ? 'Pro' : 'Team')}
                </p>
              )}
              {active && status?.cancelAtEnd && status.until && (
                <p>
                  {tr(
                    'Dùng đến hết ngày {0}.',
                    new Date(status.until).toLocaleDateString(tr.language),
                  )}
                </p>
              )}
              {issue && !checking && !failed && (issue === 'unavailable' || (!status?.pending && !manage)) && (
                <p className="form-error" role="alert">
                  {issue === 'pending'
                    ? tr('Đang chờ Polar cập nhật. Hãy làm mới trước khi thử lại.')
                    : tr('Chưa mở được Polar. Hãy thử lại sau.')}
                </p>
              )}
            </div>
            <div className="pt-actions">
              {!account && hosted && visible && <p>{tr('Đăng nhập để chọn gói')}</p>}
              {active && status?.customer && (
                <button
                  type="button"
                  className="pt-quiet"
                  onClick={() => void visit()}
                  disabled={busy || checking}
                >
                  {opening === 'portal' ? tr('Đang mở Polar…') : tr('Quản lý thuê bao')} <ExternalLink size={15} />
                </button>
              )}
              {!legacy && (active || failed || billingReturn) && (
                <button
                  type="button"
                  className="pt-ghost"
                  disabled={busy || checking}
                  onClick={recheck}
                >
                  <RefreshCw size={15} />
                  {tr('Làm mới')}
                </button>
              )}
            </div>
          </div>
          <section className="pg-report-plans">
            <div className="pg-privacy-icon">
              <ShieldCheck size={24} />
            </div>
            <div>
              <h2>{tr('Ẩn thông tin trong báo cáo')}</h2>
              <p>
                {tr(
                  'Bạn có thể gửi báo cáo đầy đủ hoặc chỉ cho người nhận xem tiến độ và đóng góp của từng thành viên. Xem trước để kiểm tra những gì họ sẽ thấy.',
                )}
              </p>
              <p>
                {tr(
                  'Mỗi dự án có tối đa 60 lượt gợi ý ẩn tên công việc, mỗi ngày tối đa 12 lượt. Bạn luôn có thể tự chọn nội dung cần ẩn.',
                )}
              </p>
            </div>
            <div className="pg-included">
              <strong>{tr('Miễn phí ở mọi gói')}</strong>
              {account && (
                <button type="button" className="pt-link" onClick={onProjects}>
                  {tr('Chọn dự án')} <ArrowRight size={15} />
                </button>
              )}
            </div>
          </section>
          <div className="pg-plan-terms">
            <PolicyLinks mode="billing" />
          </div>
        </>
      )}
    </section>
  )
}
