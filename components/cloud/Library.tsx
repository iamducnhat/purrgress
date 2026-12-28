'use client'
import {PolicyLinks} from '@/components/Policy'
import { useLanguage } from '@/components/Language'
import { useState } from 'react'
import { flushSync } from 'react-dom'
import {
  Fingerprint,
  Settings2,
  BookOpen,
  CircleUserRound,
  Cloud as CloudIcon,
  LogOut,
  ScanLine,
  ChevronLeft,
  ChevronRight,
  QrCode,
  UserRound,
  Pencil,
  Check,
  Users,
  X,
  WandSparkles,
} from 'lucide-react'
import { sandbox, hostedCodes, database, rpc, cloudMessage } from '@/lib/cloud/client'
import type { Cloud } from '@/lib/cloud/use-cloud'
import BoardDialog from '../board/BoardDialog'
import { ProgressLine } from '../Progress'
import { Connections } from './Connections'
import { ScanCode } from './Code'
import TicketReview from './TicketReview'
import { initials } from '../board/view'
import type { Ticket } from '@/lib/cloud/links'
type Section = 'profile' | 'people' | 'plan' | 'scan' | 'passkeys'
import Passkeys from './Passkeys'
import Account from './Account'

function Meter({ label, value, limit }: { label: string; value: number; limit: number | null }) {
  return (
    <div className="pt-meter">
      <div>
        <span>{label}</span>
        <strong>
          {value}
          {limit !== null && ' / ' + limit}
        </strong>
      </div>
      {limit !== null && limit > 0 && <ProgressLine done={value} total={limit} label={label} />}
    </div>
  )
}

const tiers = { free: 'Free', pro: 'Pro', team: 'Team' }
type TrialTier = keyof typeof tiers

export default function CloudLibrary({
  cloud,
  enter,
  join,
  initial,
  canEnter = true,
  onPricing,
  initialPasskeys = false,
  editDisplayName = false,
  afterSignIn = false,
  onSettings,
  onAuthor,
  close,
}: {
  cloud: Cloud
  enter: () => void
  onPricing?: () => void
  initialPasskeys?: boolean
  editDisplayName?: boolean
  afterSignIn?: boolean
  onSettings?: () => void
  onAuthor?: () => void
  join: boolean
  initial?: Ticket | null
  canEnter?: boolean
  close: () => void
}) {
  const tr = useLanguage()
  const [section, setSection] = useState<Section>(
    join || initial
        ? 'scan'
        : initialPasskeys && hostedCodes
          ? 'passkeys'
          : 'profile',
  )
  const [ticket, setTicket] = useState<Ticket | null>(initial ?? null)
  const [changing, setChanging] = useState(false)
  const [logout, setLogout] = useState(false)
  const [returnToPeople, setReturnToPeople] = useState(false)
  const [display, setDisplay] = useState<string | null>(
    editDisplayName ? cloud.info?.displayName || '' : null,
  )
  const [issue, setIssue] = useState('')
  const personal = cloud.info?.workspaces.find((w) => w.id === cloud.info?.personal)
  const usage = cloud.info?.usage
  // Supabase broadcasts SIGNED_OUT before signOut() resolves. Keep the panel
  // modal until close() so a rapid login click cannot be lost to that promise.
  if (!cloud.account && !logout)
    return (
      <Account
        close={close}
        keepOpen={afterSignIn || join || !!ticket}
        reason={ticket?.kind}
      />
    )
  const disabled = cloud.busy || logout || changing
  function dismiss() {
    if (!disabled) close()
  }
  function comparePlans() {
    if (disabled || !onPricing) return
    // Remove the account sheet's Back handler before the router checks
    // for unsaved work on the page underneath.
    flushSync(close)
    onPricing()
  }
  async function nameProfile() {
    if (disabled || display === null) return
    setIssue('')
    setChanging(true)
    try {
      await rpc('profile', { displayName: display.trim() })
      await cloud.refresh()
      setDisplay(null)
      if (returnToPeople) move('people')
    } catch (err) {
      setIssue(cloudMessage(err))
    } finally {
      setChanging(false)
    }
  }
  async function switchTier(tier: TrialTier) {
    if (!sandbox || disabled || !personal || tier === personal.tier) return
    setIssue('')
    setChanging(true)
    try {
      const client = await database()
      const { error } = await client
        .rpc('tracker_sandbox_tier', { tier })
        .abortSignal(AbortSignal.timeout(9000))
      if (error) throw error
      await cloud.refresh()
    } catch {
      setIssue('Chưa đổi được gói thử. Hãy thử lại.')
    } finally {
      setChanging(false)
    }
  }
  const name = cloud.info?.displayName || ''
  const title = ticket
    ? ticket.kind === 'join'
      ? tr('Lời mời tham gia dự án')
      : tr('Kết nối')
    : section === 'scan'
      ? tr('Mở lời mời')
      : section === 'passkeys'
        ? tr('Passkey')
        : tr('Tài khoản')
  const editName = () => {
    setReturnToPeople(section === 'people')
    setIssue('')
    setSection('profile')
    setDisplay(name)
  }
  function move(next: Section) {
    setSection(next)
    setReturnToPeople(false)
    setDisplay(null)
    setIssue('')
    setTicket(null)
  }
  const sub = section === 'scan' || section === 'passkeys' || !!ticket
  return (
    <BoardDialog title={title} onClose={dismiss} sheet>
      <div className="pt-sheet-head pg-account-head">
        {sub && !ticket && (
          <button
            type="button"
            className="pt-ghost"
            aria-label={tr('Quay lại')}
            disabled={disabled}
            onClick={() => move(section === 'passkeys' ? 'profile' : 'people')}
          >
            <ChevronLeft size={19} />
          </button>
        )}
        <h3>{title}</h3>
        <button
          type="button"
          className="pt-ghost"
          onClick={dismiss}
          disabled={disabled}
          aria-label={tr('Đóng')}
        >
          <X size={18} />
        </button>
      </div>
      <div className="pg-account">
        {logout ? (
          <p role="status">{tr('Đang đăng xuất…')}</p>
        ) : section === 'passkeys' && cloud.account && hostedCodes ? (
          <Passkeys
            key={cloud.account.id}
            userId={cloud.account.id}
            disabled={disabled}
            lock={setChanging}
          />
        ) : sub ? (
          ticket ? (
            <TicketReview
              key={ticket.kind + ticket.code}
              ticket={ticket}
              cloud={cloud}
              canEnter={canEnter}
              locked={disabled}
              busy={setChanging}
              back={() => move('scan')}
              done={(open) => {
                close()
                if (open) enter()
              }}
            />
          ) : (
            <ScanCode select={setTicket} />
          )
        ) : (
          <>
            <div className="pg-identity">
              <span className="pg-face" aria-hidden="true">
                {name ? initials(name) : <CircleUserRound size={26} />}
              </span>
              <div>
                <h3>{name || tr('Tài khoản của tôi')}</h3>
                <span>{cloud.account?.email}</span>
              </div>
              <button
                type="button"
                className="pt-quiet"
                disabled={disabled}
                onClick={() => move('scan')}
                title={tr('Mở lời mời')}
                aria-label={tr('Mở lời mời')}
              >
                <ScanLine size={18} />
                <span>{tr('Mở lời mời')}</span>
              </button>
            </div>
            <div className="pg-segments" role="group" aria-label={tr('Tài khoản')}>
              {(
                [
                  ['profile', tr('Hồ sơ')],
                  ['people', tr('Kết nối')],
                  ['plan', tr('Gói và hạn mức')],
                ] as const
              ).map(([key, title]) => (
                <button
                  key={key}
                  type="button"
                  disabled={disabled}
                  aria-pressed={section === key}
                  onClick={() => {
                    if (section !== key) move(key)
                  }}
                >
                  {title}
                </button>
              ))}
            </div>
            {section === 'profile' && (
              <>
                <section className="pg-profile">
                  <h3>
                    <UserRound size={16} />
                    {tr('Tên hiển thị')}
                  </h3>
                  {display === null ? (
                    <div className="pg-name-detail">
                      <span>{name || tr('Chưa đặt tên hiển thị')}</span>
                      <button
                        type="button"
                        className="pt-quiet"
                        disabled={disabled || !cloud.info}
                        onClick={editName}
                      >
                        <Pencil size={14} />
                        {tr('Đổi tên hiển thị')}
                      </button>
                    </div>
                  ) : (
                    <form
                      className="form-stack"
                      onSubmit={(e) => {
                        e.preventDefault()
                        void nameProfile()
                      }}
                    >
                      <label className="field">
                        <span className="sr-only">{tr('Tên hiển thị')}</span>
                        <input
                          type="text"
                          autoFocus
                          autoComplete="nickname"
                          placeholder={tr('Minh')}
                          value={display}
                          maxLength={60}
                          onChange={(e) => setDisplay(e.target.value)}
                          disabled={disabled}
                        />
                      </label>
                      <p className="pt-hint">
                        {returnToPeople
                          ? tr('Đặt tên hiển thị để người khác nhận ra bạn.')
                          : tr(
                              'Nếu để trống, nhóm sẽ thấy phần trước dấu @ trong email và QR cá nhân sẽ tắt.',
                            )}
                      </p>
                      <div className="pg-confirm">
                        <button
                          type="button"
                          className="pt-quiet"
                          disabled={disabled}
                          onClick={() => {
                            if (returnToPeople) move('people')
                            else {
                              setDisplay(null)
                              setIssue('')
                            }
                          }}
                        >
                          {tr('Hủy')}
                        </button>
                        <button
                          type="submit"
                          className="primary-action"
                          disabled={disabled || (returnToPeople && !display.trim())}
                        >
                          <Check size={15} />
                          {tr('Lưu tên')}
                        </button>
                      </div>
                    </form>
                  )}
                  <PolicyLinks mode="account"/>
                {issue && (
                    <p role="alert" className="form-error">
                      {tr.message(issue)}
                    </p>
                  )}
                </section>
                <div className="pg-account-list">
                  {onSettings && (
                    <button
                      type="button"
                      disabled={disabled || display !== null}
                      onClick={onSettings}
                    >
                      <Settings2 size={19} />
                      <span>
                        <b>{tr('Cài đặt tài khoản')}</b>
                        <small>{tr('Bố cục, giao diện và ngôn ngữ')}</small>
                      </span>
                      <ChevronRight size={16} />
                    </button>
                  )}
                  {onAuthor && (
                    <button
                      type="button"
                      disabled={disabled || display !== null}
                      onClick={onAuthor}
                    >
                      <BookOpen size={19} />
                      <span>
                        <b>{tr('Hồ sơ tác giả')}</b>
                        <small>{tr('Tên, giới thiệu và mẫu đã đăng')}</small>
                      </span>
                      <ChevronRight size={16} />
                    </button>
                  )}
                  {hostedCodes && (
                    <button type="button" disabled={disabled} onClick={() => move('passkeys')}>
                      <Fingerprint size={19} />
                      <span>
                        <b>{tr('Passkey')}</b>
                        <small>{tr('Đăng nhập bằng vân tay, khuôn mặt hoặc mã mở khóa.')}</small>
                      </span>
                      <ChevronRight size={16} />
                    </button>
                  )}
                  <button type="button" disabled={disabled} onClick={() => move('people')}>
                    <QrCode size={19} />
                    <span>
                      <b>{tr('Kết nối và mã QR')}</b>
                      <small>{tr('Chia sẻ mã của bạn và xem những người đã kết nối.')}</small>
                    </span>
                    <ChevronRight size={16} />
                  </button>
                  <button type="button" disabled={disabled} onClick={() => move('plan')}>
                    <CloudIcon size={19} />
                    <span>
                      <b>{personal ? tr('Gói {0}', tiers[personal.tier]) : tr('Gói và hạn mức')}</b>
                      {usage && (
                        <small>
                          {tr(
                            '{0} dự án đang theo dõi · {1} thành viên',
                            usage.projects,
                            usage.seats,
                          )}
                        </small>
                      )}
                    </span>
                    <ChevronRight size={16} />
                  </button>
                </div>
                <button
                  type="button"
                  className="pt-quiet pg-logout"
                  disabled={disabled}
                  onClick={async () => {
                    setLogout(true)
                    if (await cloud.logout()) close()
                    else setLogout(false)
                  }}
                >
                  <LogOut size={16} />
                  {tr('Đăng xuất')}
                </button>
              </>
            )}
            {section === 'people' && (
              <Connections
                name={name}
                edit={editName}
                scan={() => move('scan')}
                locked={disabled}
                busy={setChanging}
              />
            )}
            {section === 'plan' && (
              <section className="pg-plan">
                {personal && (
                  <div className="pt-limit-info">
                    <div className="pt-library-sub">
                      <h3>
                        <CloudIcon size={17} />
                        {tr('Tài khoản của tôi')}
                      </h3>
                      <strong>{tr('Gói {0}', tiers[personal.tier])}</strong>
                    </div>
                    {sandbox && (
                      <div className="pt-trial">
                        <div role="group" aria-label={tr('Dùng thử gói')} aria-busy={changing}>
                          {(Object.keys(tiers) as TrialTier[]).map((tier) => (
                            <button
                              key={tier}
                              type="button"
                              disabled={disabled}
                              aria-pressed={tier === personal.tier}
                              onClick={() => void switchTier(tier)}
                            >
                              {tiers[tier]}
                            </button>
                          ))}
                        </div>
                        <p className="pt-hint">
                          {tr('Chọn gói để thử hạn mức trên máy này. Không thu phí.')}
                        </p>
                      </div>
                    )}
                    {usage && (
                      <>
                        <Meter
                          value={usage.projects}
                          limit={usage.projectLimit}
                          label={tr('Dự án đang theo dõi')}
                        />
                        <Meter
                          value={usage.seats}
                          limit={usage.seatLimit}
                          label={tr('Thành viên, gồm cả bạn')}
                        />
                        {!!usage.regularSeats && (
                          <p className="pt-hint">
                            <Users size={16} />
                            {(usage.groupProjects?.length ?? 0) > 1
                              ? tr('Bạn đang vượt hạn mức Free. Mọi người vẫn giữ quyền hiện tại. Để mời thêm, hãy giảm số thành viên hoặc đổi gói.')
                              : usage.groupProjects?.length === 1
                              ? tr('Dự án nhóm của bạn là “{0}”. Các dự án khác có tối đa 2 người.', cloud.info?.projects.find((p) => p.id === usage.groupProjects?.[0])?.name ?? '…')
                              : tr('Một dự án có thể có 4 người. Các dự án khác có tối đa 2 người.')}
                          </p>
                        )}
                        {process.env.NEXT_PUBLIC_PURRGRESS_STATIC !== '1' && usage.monthlyAiLimit > 0 ? (
                          <Meter
                            value={usage.aiUsed}
                            limit={usage.monthlyAiLimit}
                            label={tr('Lượt AI trong tháng (UTC)')}
                          />
                        ) : (
                          <p className="pt-hint">
                            <WandSparkles size={16} />
                            {sandbox
                              ? tr('AI trên máy và nhập JSON dùng được ở cả ba gói thử.')
                              : tr(
                                  'Bạn có thể nhờ AI lập kế hoạch rồi nhập tệp JSON vào Purrgress.',
                                )}
                          </p>
                        )}
                      </>
                    )}
                    {process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1' && (
                      onPricing ? (
                        <button type="button" className="pt-quiet pg-plans-action" disabled={disabled} onClick={comparePlans}>
                          {tr('So sánh các gói')} <ChevronRight size={15} />
                        </button>
                      ) : <a className="pt-link" href="./pricing">{tr('So sánh các gói')} <ChevronRight size={15} /></a>
                    )}
                  </div>
                )}
                {issue && (
                  <p className="form-error" role="alert">
                    {tr.message(issue)}
                  </p>
                )}
                {usage &&
                  ((usage.projectLimit !== null && usage.projects > usage.projectLimit) ||
                    (usage.seatLimit !== null && usage.seats > usage.seatLimit) ||
                    (usage.groupProjects?.length ?? 0) > 1) && (
                    <p className="pt-sandbox-note" role="status">
                      {tr(
                        'Đã vượt hạn mức của gói này. Dự án và quyền hiện có vẫn được giữ nguyên.',
                      )}
                    </p>
                  )}
                <p className="pt-hint">
                  <Users size={16} />
                  {tr(
                    'Chủ dự án quyết định bạn được xem hay sửa từng bảng. Đổi gói cá nhân vẫn giữ nguyên các quyền đó.',
                  )}
                </p>
              </section>
            )}
          </>
        )}
        {cloud.problem && !ticket && (
          <p className="form-error" role="alert">
            {tr.message(cloud.problem)}{' '}
            <button type="button" className="pt-link" onClick={() => void cloud.refresh()}>
              {tr('Thử lại')}
            </button>
          </p>
        )}
      </div>
    </BoardDialog>
  )
}
