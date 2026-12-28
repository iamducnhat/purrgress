'use client'
import { PolicyLinks } from '@/components/Policy'
import { useEffect, useState } from 'react'
import {
  ArrowRight,
  Check,
  ExternalLink,
  FolderClosed,
  Link2,
  RefreshCw,
  ShieldCheck,
  Users,
} from 'lucide-react'
import type { Cloud } from '@/lib/cloud/use-cloud'
import type { Tier, State } from '@/lib/cloud/billing'
import { useLanguage } from '../Language'

const offers = [
  ['free', 'Free', 0, 3, 2, 1],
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
  const [status, setStatus] = useState<State>()
  const [tick, check] = useState(0)
  const [busy, setBusy] = useState(false)
  const [issue, setIssue] = useState('')
  const [failed, fail] = useState(false)
  const [checking, setChecking] = useState(billingReturn === 'return')
  const account = cloud.account?.id
  const refresh = cloud.refresh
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
        setStatus(state)
        if (state.enabled && state.mode === 'live') void refresh()
        if (
          billingReturn === 'return' &&
          !tick &&
          account &&
          state.enabled &&
          state.tier === 'free' &&
          attempt < 2
        ) {
          timer = setTimeout(() => void read(attempt + 1), attempt === 0 ? 1800 : 4500)
          return
        }
        setChecking(false)
      } catch {
        if (!alive) return
        setStatus({ enabled: false })
        fail(true)
        setChecking(false)
      }
    }
    void read(0)
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [account, compact, cloud.hydrated, tick, refresh, billingReturn])
  const test = status?.mode === 'sandbox'
  const visible =
    !!status?.enabled && (!test || billingReturn === 'sandbox' || billingReturn === 'return')
  const active = !!account && visible && (test || status?.mode === 'live')
  const personal = cloud.info?.workspaces.find((w) => w.id === cloud.info?.personal)
  const current = active ? status?.tier : personal?.tier
  const manage =
    status?.customer &&
    (status.tier !== 'free' ||
      ['incomplete', 'paused', 'unpaid', 'past_due'].includes(status.state ?? ''))
  async function visit(tier?: Tier) {
    if (!connect || !account || !active || busy || checking) return
    setIssue('')
    setBusy(true)
    try {
      const link = await (await connect()).request(account, tier ? 'checkout' : 'portal', tier)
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

  const heading = compact ? tr('So sánh các gói') : tr('Bảng giá')
  const Title = compact ? 'h2' : 'h1'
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
              'Dự án lưu trên máy luôn miễn phí. Khi làm việc chung, hãy chọn gói theo quy mô nhóm.',
            )}
          </p>
        </div>
        {compact && (
          <button type="button" className="pt-quiet" onClick={onDetails}>
            {tr('Xem bảng giá')} <ArrowRight size={16} />
          </button>
        )}
      </header>
      {active && test && (
        <p className="pt-sandbox-note" role="status">
          <strong>Polar Sandbox</strong> ·{' '}
          {tr(
            'Không thu tiền. Gói đang thử là {0}.',
            offers.find((o) => o[0] === current)?.[1] ?? 'Free',
          )}
        </p>
      )}
      <div className="pg-tiers">
        {offers.map(([tier, label, price, projects, people, links], index) => (
          <article className="pg-tier" key={tier} data-current={!compact && current === tier}>
            <div className="pg-tier-name">
              <h3>{label}</h3>
              <Folders count={index + 1} />
            </div>
            <div className="pg-rate">
              <strong>{price}</strong> <span>{tr('USD/tháng')}</span>
            </div>
            <ul>
              <li>
                <FolderClosed size={16} />
                {tr('{0} dự án trên tài khoản', projects)}
              </li>
              <li>
                <Users size={16} />
                {tr('{0} thành viên', people)}
              </li>
              <li>
                <Link2 size={16} />
                {tr('{0} liên kết báo cáo mỗi dự án', links)}
              </li>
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
                ) : active && !manage ? (
                  <button
                    type="button"
                    className="primary-action"
                    disabled={busy || checking}
                    onClick={() => void visit(tier)}
                  >
                    {tr('Chọn gói {0}', label)} <ExternalLink size={15} />
                  </button>
                ) : !visible && (!hosted || status) && !failed ? (
                  <span className="pg-not-open">{tr('Chưa mở bán')}</span>
                ) : null}
              </div>
            )}
          </article>
        ))}
      </div>
      <p className="pg-tier-note">
        {tr('Số thành viên tính cả bạn. Dự án trên máy không tính vào hạn mức.')}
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
              {active && status?.cancelAtEnd && status.until && (
                <p>
                  {tr(
                    'Dùng đến hết ngày {0}.',
                    new Date(status.until).toLocaleDateString(tr.language),
                  )}
                </p>
              )}
              {issue && (
                <p className="form-error" role="alert">
                  {tr.message(issue)}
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
                  {tr('Quản lý thuê bao')} <ExternalLink size={15} />
                </button>
              )}
              {(active || failed || billingReturn) && (
                <button
                  type="button"
                  className="pt-ghost"
                  disabled={busy || checking}
                  onClick={() => {
                    setIssue('')
                    setChecking(true)
                    check((n) => n + 1)
                  }}
                >
                  <RefreshCw size={15} />
                  {tr('Làm mới')}
                </button>
              )}
              {!hosted && (
                <a href="https://www.purrgress.app/pricing" className="pt-link">
                  {tr('Xem bảng giá')}
                  <ExternalLink size={15} />
                </a>
              )}
            </div>
          </div>
          <section className="pg-project-unlock">
            <div className="pg-unlock-icon">
              <ShieldCheck size={24} />
            </div>
            <div>
              <h2>{tr('Ẩn thông tin trong báo cáo')}</h2>
              <p>
                {tr(
                  'Chọn nội dung cần ẩn trước khi gửi báo cáo. Mỗi dự án mua riêng một lần, kể cả khi dùng Pro hoặc Team.',
                )}
              </p>
              <p>
                {tr(
                  'Tối đa 10 liên kết cho dự án này. AI có thể gợi ý ẩn tên công việc trong 60 lượt, tối đa 12 lượt mỗi ngày.',
                )}
              </p>
            </div>
            <div className="pg-once">
              <strong>{tr('1 USD mỗi dự án')}</strong>
              {active && (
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
