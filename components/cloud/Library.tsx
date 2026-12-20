'use client'
import { useLanguage } from '@/components/Language'
import { useState } from 'react'
import {
  CircleUserRound,
  Cloud as CloudIcon,
  LogOut,
  MailPlus,
  Pencil,
  Check,
  Users,
  X,
  WandSparkles,
} from 'lucide-react'
import { sandbox, database, rpc, cloudMessage } from '@/lib/cloud/client'
import type { Cloud } from '@/lib/cloud/use-cloud'
import BoardDialog from '../board/BoardDialog'
import { ProgressLine } from '../Progress'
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
  close,
}: {
  cloud: Cloud
  enter: () => void
  join: boolean
  close: () => void
}) {
  const tr = useLanguage()
  const [joining, setJoining] = useState(join)
  const [changing, setChanging] = useState(false)
  const [logout, setLogout] = useState(false)
  const [code, setCode] = useState('')
  const [display, setDisplay] = useState<string | null>(null)
  const [issue, setIssue] = useState('')
  const personal = cloud.info?.workspaces.find((w) => w.id === cloud.info?.personal)
  const usage = cloud.info?.usage
  // Supabase broadcasts SIGNED_OUT before signOut() resolves. Keep the panel
  // modal until close() so a rapid login click cannot be lost to that promise.
  if (!cloud.account && !logout) return <Account close={close} />
  const disabled = cloud.busy || logout || changing
  function dismiss() {
    if (!disabled) close()
  }
  async function nameProfile() {
    if (disabled || display === null) return
    setIssue('')
    setChanging(true)
    try {
      await rpc('profile', { displayName: display.trim() })
      await cloud.refresh()
      setDisplay(null)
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
  return (
    <BoardDialog title={joining ? tr('Nhập mã mời') : tr('Tài khoản')} onClose={dismiss}>
      <div className="pt-modal-head">
        <h2>{joining ? tr('Nhập mã mời') : tr('Tài khoản')}</h2>
        <button
          type="button"
          className="pt-ghost"
          aria-label={tr('Đóng')}
          onClick={dismiss}
          disabled={disabled}
        >
          <X size={19} />
        </button>
      </div>
      <p className="pt-address">
        <CircleUserRound size={19} />
        {logout ? tr('Đang đăng xuất…') : cloud.account?.email}
      </p>
      {joining ? (
        <form
          className="form-stack"
          onSubmit={async (e) => {
            e.preventDefault()
            setIssue('')
            const problem = await cloud.join(code)
            if (problem) setIssue(problem)
            else {
              close()
              enter()
            }
          }}
        >
          <label className="field">
            {tr('Mã mời dự án')}
            <textarea
              rows={3}
              autoComplete="off"
              spellCheck={false}
              autoCapitalize="none"
              value={code}
              onChange={(e) => setCode(e.target.value.trim())}
              required
              minLength={64}
              maxLength={66}
            />
          </label>
          <p className="pt-hint">
            {tr('Dùng đúng email nhận lời mời. Mỗi mã có hiệu lực 48 giờ và dùng được một lần.')}
          </p>
          {issue && (
            <p className="form-error" role="alert">
              {tr.message(issue)}
            </p>
          )}
          <div className="pt-actions">
            <button type="button" disabled={disabled} className="pt-quiet" onClick={dismiss}>
              {tr('Hủy')}
            </button>
            <button className="primary-action" disabled={disabled} type="submit">
              {cloud.busy ? tr('Đang tham gia…') : tr('Tham gia')}
            </button>
          </div>
        </form>
      ) : (
        <>
          {cloud.info &&
            (display === null ? (
              <div className="pt-profile-preview">
                <span>{cloud.info.displayName || tr('Chưa đặt tên hiển thị')}</span>
                <button
                  type="button"
                  className="pt-link"
                  disabled={disabled}
                  onClick={() => {
                    setIssue('')
                    setDisplay(cloud.info?.displayName ?? '')
                  }}
                >
                  <Pencil size={13} />
                  {tr('Đổi tên hiển thị')}
                </button>
              </div>
            ) : (
              <form
                className="pt-pair-choice"
                onSubmit={(e) => {
                  e.preventDefault()
                  void nameProfile()
                }}
              >
                <label className="field">
                  {tr('Tên hiển thị')}
                  <input
                    type="text"
                    autoComplete="nickname"
                    maxLength={60}
                    value={display}
                    onChange={(e) => setDisplay(e.target.value)}
                    disabled={disabled}
                  />
                </label>
                <p className="pt-hint">
                  {tr(
                    'Tên này hiện trong nhóm và thông báo. Để trống sẽ dùng phần trước dấu @ trong email.',
                  )}
                </p>
                <div>
                  <button
                    className="pt-quiet"
                    type="button"
                    disabled={disabled}
                    onClick={() => setDisplay(null)}
                  >
                    {tr('Hủy')}
                  </button>
                  <button type="submit" className="primary-action" disabled={disabled}>
                    <Check size={14} />
                    {tr('Lưu tên')}
                  </button>
                </div>
              </form>
            ))}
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
                  <p className="pt-hint">{tr('Chọn gói để thử hạn mức trên máy này. Không thu phí.')}</p>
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
                  {usage.monthlyAiLimit > 0 ? (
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
                            'Gói này chưa có lượt AI của ứng dụng. Bạn có thể nhập kế hoạch từ AI khác bằng JSON.',
                          )}
                    </p>
                  )}
                </>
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
              (usage.seatLimit !== null && usage.seats > usage.seatLimit)) && (
              <p className="pt-sandbox-note" role="status">
                {tr('Đã vượt hạn mức của gói này. Dự án và quyền hiện có vẫn được giữ nguyên.')}
              </p>
            )}
          <p className="pt-hint">
            <Users size={16} />
            {tr(
              'Chủ dự án quyết định bạn được xem hay sửa từng bảng. Đổi gói cá nhân vẫn giữ nguyên các quyền đó.',
            )}
          </p>
          {cloud.problem && (
            <p className="form-error" role="alert">
              {tr.message(cloud.problem)}
            </p>
          )}
          <div className="pt-actions">
            <button
              className="pt-quiet"
              type="button"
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
            <button
              className="primary-action"
              type="button"
              disabled={disabled}
              onClick={() => {
                setIssue('')
                setJoining(true)
              }}
            >
              <MailPlus size={16} />
              {tr('Nhập mã mời')}
            </button>
          </div>
        </>
      )}
    </BoardDialog>
  )
}
