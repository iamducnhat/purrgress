'use client'
import { EndSession } from '../TemporarySession'
import { temporaryTab, tabHref } from '@/lib/browser-storage'
import { PolicyLinks } from '@/components/Policy'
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
  ChevronRight,
  QrCode,
  LifeBuoy,
  Pencil,
  Check,
  Users,
} from 'lucide-react'
import { sandbox, hostedCodes, database, rpc, cloudMessage } from '@/lib/cloud/client'
import type { Cloud } from '@/lib/cloud/use-cloud'
import BoardDialog, { DiscardChanges } from '../board/BoardDialog'
import { SheetHeader } from '../board/SheetHeader'
import Row from '../board/SettingsRow'
import FocusPanel from '../board/FocusPanel'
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
  restore,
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
  restore?: 'author' | 'settings'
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
    join || initial ? 'scan' : initialPasskeys && hostedCodes ? 'passkeys' : 'profile',
  )
  const [ticket, setTicket] = useState<Ticket | null>(initial ?? null)
  const [changing, setChanging] = useState(false)
  const [logout, setLogout] = useState(false)
  const [leavingName, askToLeave] = useState<(() => void) | null>(null)
  const [beforeScan, saveSection] = useState<Section | null>(null)
  const [help, openHelp] = useState(false)
  const [returnFocus, resume] = useState<Section | 'name' | 'settings' | 'author' | undefined>(
    restore,
  )
  const [returnToPeople, setReturnToPeople] = useState(false)
  const [display, setDisplay] = useState<string | null>(
    editDisplayName ? cloud.info?.displayName || '' : null,
  )
  const [issue, setIssue] = useState('')
  const personal = cloud.info?.workspaces.find((w) => w.id === cloud.info?.personal)
  const usage = cloud.info?.usage
  const group = usage?.groupProjects
  const groupName =
    group?.length === 1 ? cloud.info?.projects.find((p) => p.id === group[0])?.name : undefined
  const over =
    !!usage &&
    ((usage.projectLimit !== null && usage.projects > usage.projectLimit) ||
      (usage.seatLimit !== null && usage.seats > usage.seatLimit) ||
      (group?.length ?? 0) > 1)
  const noHelp = () => openHelp(false)
  // Supabase broadcasts SIGNED_OUT before signOut() resolves. Keep the panel
  // modal until close() so a rapid login click cannot be lost to that promise.
  if (!cloud.account && !logout)
    return (
      <Account close={close} keepOpen={afterSignIn || join || !!ticket} reason={ticket?.kind} />
    )
  const disabled = cloud.busy || logout || changing
  function leaveEditor(next: () => void) {
    if (disabled) return
    if (display !== null && display.trim() !== name) askToLeave(() => next)
    else next()
  }
  const dismiss = () => leaveEditor(close)
  function back() {
    if (disabled) return
    if (display !== null) {
      leaveEditor(() => (editDisplayName ? close() : move(returnToPeople ? 'people' : 'profile')))
    } else if (section === 'passkeys') {
      if (initialPasskeys) close()
      else move('profile')
    } else if (section === 'scan' && ticket && !initial) setTicket(null)
    else if (section === 'scan' && beforeScan) move(beforeScan)
    else if (section === 'people' || section === 'plan') move('profile')
    else dismiss()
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
      if (editDisplayName) close()
      else {
        move(returnToPeople ? 'people' : 'profile')
      }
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
  const title =
    display !== null
      ? tr('Tên trong nhóm')
      : section === 'plan'
        ? tr('Gói và hạn mức')
        : section === 'people'
          ? tr('Kết nối')
          : ticket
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
    if (next === 'scan' && section !== 'scan') saveSection(section)
    resume(display !== null ? 'name' : section)
    setSection(next)
    setReturnToPeople(false)
    setDisplay(null)
    setIssue('')
    setTicket(null)
  }
  const sub = section === 'scan' || section === 'passkeys' || !!ticket
  return (
    <BoardDialog
      key={ticket ? 'ticket' : display !== null ? 'name' : section}
      title={title}
      onClose={dismiss}
      onBack={back}
      sheet
    >
      {leavingName && (
        <DiscardChanges
          onKeep={() => askToLeave(null)}
          onDiscard={() => {
            askToLeave(null)
            leavingName()
          }}
        />
      )}
      <SheetHeader
        name={title}
        pending={disabled}
        close={dismiss}
        back={(section !== 'profile' && !ticket) || display !== null ? back : undefined}
      />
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
            {section === 'profile' && display !== null ? (
              <section className="pg-profile">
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
                      data-start-focus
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
                    <button type="button" className="pt-quiet" disabled={disabled} onClick={back}>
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
                {issue && (
                  <p role="alert" className="form-error">
                    {tr.message(issue)}
                  </p>
                )}
              </section>
            ) : (
              section === 'profile' && (
                <>
                  <div className="pg-identity">
                    <span className="pg-face" aria-hidden="true" data-user-content>
                      {name ? initials(name) : <CircleUserRound size={26} />}
                    </span>
                    <div>
                      <h3 data-user-content={!!name || undefined}>{name || tr('Đặt tên')}</h3>
                      {cloud.account?.email && <span data-user-content>{cloud.account.email}</span>}
                    </div>
                    <button
                      type="button"
                      className="pt-quiet"
                      disabled={disabled || !cloud.info}
                      onClick={editName}
                      aria-label={tr('Đổi tên hiển thị')}
                      title={tr('Đổi tên hiển thị')}
                      data-start-focus={returnFocus === 'name' || undefined}
                    >
                      <Pencil size={16} />
                    </button>
                  </div>
                  <div className="pg-account-menu">
                    <div>
                      <Row
                        icon={QrCode}
                        label={tr('Kết nối và mã QR')}
                        disabled={disabled}
                        action={() => move('people')}
                        restore={returnFocus === 'people'}
                      />
                      <Row
                        icon={ScanLine}
                        label={tr('Quét hoặc nhập mã')}
                        disabled={disabled}
                        action={() => move('scan')}
                        restore={returnFocus === 'scan'}
                      />
                    </div>
                    <div>
                      {onSettings && (
                        <Row
                          icon={Settings2}
                          disabled={disabled}
                          label={tr('Cài đặt tài khoản')}
                          restore={returnFocus === 'settings'}
                          action={onSettings}
                        />
                      )}
                      {onAuthor && (
                        <Row
                          icon={BookOpen}
                          label={tr('Hồ sơ tác giả')}
                          disabled={disabled}
                          restore={returnFocus === 'author'}
                          action={onAuthor}
                        />
                      )}
                      {hostedCodes && !temporaryTab && (
                        <Row
                          icon={Fingerprint}
                          disabled={disabled}
                          label={tr('Passkey')}
                          action={() => move('passkeys')}
                          restore={returnFocus === 'passkeys'}
                        />
                      )}
                      <Row
                        icon={CloudIcon}
                        disabled={disabled}
                        label={tr('Gói và hạn mức')}
                        value={personal ? tiers[personal.tier] : undefined}
                        action={() => move('plan')}
                        restore={returnFocus === 'plan'}
                      />
                      {process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1' && (
                        <Row
                          icon={LifeBuoy}
                          label={tr('Trợ giúp và chính sách')}
                          disabled={disabled}
                          action={() => openHelp(true)}
                        />
                      )}
                    </div>
                  </div>
                  {help && (
                    <FocusPanel title={tr('Trợ giúp và chính sách')} close={noHelp} back={noHelp}>
                      <div className="pg-account-resources">
                        <PolicyLinks mode="account" />
                      </div>
                    </FocusPanel>
                  )}
                  {temporaryTab ? (
                    <EndSession cloud={cloud} disabled={disabled} />
                  ) : (
                    <>
                      <div className="pg-signout">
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
                        <p className="pt-hint">
                          {tr('Người khác vẫn có thể mở dự án lưu trên máy này.')}
                        </p>
                      </div>
                    </>
                  )}
                </>
              )
            )}
            {section === 'people' && (
              <Connections
                name={name}
                edit={editName}
                restore={
                  returnFocus === 'name' ? 'qr' : returnFocus === 'scan' ? 'scan' : undefined
                }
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
                        {!!usage.regularSeats && !over && (
                          <p className="pt-hint">
                            <Users size={16} />
                            {tr('Một nhóm tối đa 4 người. Mỗi dự án khác tối đa 2 người.')}
                          </p>
                        )}
                        {groupName && (
                          <p className="pt-hint">
                            {tr('Dự án nhóm')} · <bdi data-user-content>{groupName}</bdi>
                          </p>
                        )}
                        {process.env.NEXT_PUBLIC_PURRGRESS_STATIC !== '1' &&
                          usage.monthlyAiLimit > 0 && (
                            <Meter
                              value={usage.aiUsed}
                              limit={usage.monthlyAiLimit}
                              label={tr('Lượt AI trong tháng (UTC)')}
                            />
                          )}
                      </>
                    )}
                    {process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1' &&
                      (onPricing ? (
                        <button
                          type="button"
                          className="pt-quiet pg-plans-action"
                          disabled={disabled}
                          onClick={comparePlans}
                        >
                          {tr('So sánh các gói')} <ChevronRight size={15} />
                        </button>
                      ) : (
                        <a className="pt-link" href={tabHref('./pricing')}>
                          {tr('So sánh các gói')} <ChevronRight size={15} />
                        </a>
                      ))}
                  </div>
                )}
                {issue && (
                  <p className="form-error" role="alert">
                    {tr.message(issue)}
                  </p>
                )}
                {over && (
                  <p className="pt-sandbox-note" role="status">
                    {tr('Đã vượt hạn mức của gói này. Dự án và quyền hiện có vẫn được giữ nguyên.')}
                  </p>
                )}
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
