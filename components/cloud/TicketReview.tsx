import { useEffect, useState } from 'react'
import {
  ArrowRight,
  Check,
  CircleAlert,
  Clock3,
  FolderOpen,
  UserRound,
  UserRoundPlus,
  Users,
} from 'lucide-react'
import { cloudMessage, rpc, roleText, UNCONFIRMED } from '@/lib/cloud/client'
import type { Cloud } from '@/lib/cloud/use-cloud'
import type { Preview, Ticket, PersonPreview } from '@/lib/cloud/links'
import { useLanguage } from '../Language'
import { refreshPeople } from './Connections'

export default function TicketReview({
  ticket,
  cloud,
  locked,
  busy,
  back,
  done,
  canEnter,
}: {
  ticket: Ticket
  cloud: Cloud
  locked: boolean
  busy: (v: boolean) => void
  back: () => void
  done: (enter: boolean) => void
  canEnter: boolean
}) {
  const tr = useLanguage()
  const [data, preview] = useState<Preview>()
  const [error, warn] = useState('')
  const [revision, retry] = useState(0)
  const [display, setDisplay] = useState('')
  const [joined, setJoined] = useState(false)
  useEffect(() => {
    let alive = true
    void rpc<Preview>('inspect_code', ticket)
      .then((v) => {
        if (alive) {
          preview(v)
          warn('')
        }
      })
      .catch((e) => {
        if (alive) warn(cloudMessage(e))
      })
    return () => {
      alive = false
    }
  }, [ticket, revision])
  const needsName = data?.kind === 'connect' && data.state === 'new' && !cloud.info?.displayName
  async function act() {
    if (locked || !data) return
    busy(true)
    warn('')
    try {
      if (data.kind === 'join') {
        const issue = await cloud.join(ticket.code, data.name, canEnter)
        if (issue) {
          warn(issue)
          return
        }
        void cloud.refresh()
        refreshPeople()
        if (canEnter) done(true)
        else setJoined(true)
        return
      }
      if (needsName) {
        await rpc('profile', { displayName: display.trim() })
        await cloud.refresh()
      }
      if (data.state === 'received' && data.id) {
        await rpc('respond_connection', { id: data.id, action: 'accept' })
        preview({ ...data, state: 'connected' })
      } else if (data.state === 'new') {
        const next = await rpc<PersonPreview>('request_connection', {
          code: ticket.code,
          name: data.name,
        })
        preview(next)
      }
      refreshPeople()
    } catch (e) {
      warn(cloudMessage(e))
    } finally {
      busy(false)
    }
  }
  const pass = data?.kind === 'connect' && ['sent', 'paused', 'connected'].includes(data.state)
  return (
    <div className="pg-receive">
      {!data && !error && (
        <p className="pt-hint" role="status">
          {tr('Đang kiểm tra liên kết…')}
        </p>
      )}
      {data && (
        <>
          <div className="pg-identity">
            <div className="pg-face">
              {data.kind === 'join' ? <FolderOpen size={23} /> : <UserRound size={24} />}
            </div>
            <div>
              <h3 data-user-content>{data.name}</h3>
            </div>
          </div>
          {data.kind === 'join' ? (
            joined ? (
              <p role="status">
                {tr('Đã tham gia. Bạn có thể mở dự án sau khi soạn xong bản nháp.')}
              </p>
            ) : (
              <>
                <dl className="pg-receive-rows">
                  <div>
                    <dt>{tr('Người mời')}</dt>
                    <dd data-user-content={data.sender !== 'Member' || undefined}>
                      {data.sender === 'Member' ? tr('Chủ dự án') : data.sender}
                    </dd>
                  </div>
                  <div>
                    <dt>{tr('Quyền')}</dt>
                    <dd>{tr.message(roleText[data.role])}</dd>
                  </div>
                  {data.person && (
                    <div>
                      <dt>{tr('Ghép với')}</dt>
                      <dd data-user-content>
                        {data.person} · {data.title}
                      </dd>
                    </div>
                  )}
                </dl>
                <p className="pt-hint">
                  {data.role === 'viewer'
                    ? tr('Đọc công việc và xem tiến độ. Không thể sửa bảng.')
                    : data.role === 'editor'
                      ? tr('Có thể sửa cả kế hoạch. Chỉ chủ dự án được cấp quyền.')
                      : tr('Chỉ cập nhật tiến độ việc được giao.')}
                </p>
                <small className="pg-expiry">
                  <Clock3 size={14} />
                  {tr(
                    'Hết hạn {0}',
                    new Date(data.expiresAt).toLocaleString(tr.language, {
                      dateStyle: 'short',
                      timeStyle: 'short',
                    }),
                  )}
                </small>
              </>
            )
          ) : (
            <>
              <p role="status">
                {data.state === 'connected'
                  ? tr('Hai bạn đã kết nối.')
                  : data.state === 'sent'
                    ? tr('Đã gửi lời mời. Chuông sẽ báo khi người ấy nhận lời.')
                    : data.state === 'received'
                      ? tr('Người này đã gửi lời mời kết nối cho bạn.')
                      : data.state === 'paused'
                        ? tr('Vừa hủy kết nối hoặc lời mời. Vui lòng đợi 24 giờ trước khi gửi lại.')
                        : tr(
                            'Sau khi kết nối, hai bạn có thể mời nhau vào dự án mà không cần trao đổi email.',
                          )}
              </p>
              {needsName && (
                <label className="field">
                  {tr('Tên hiển thị')}
                  <input
                    disabled={locked}
                    required
                    autoComplete="nickname"
                    maxLength={60}
                    value={display}
                    onChange={(e) => setDisplay(e.target.value)}
                  />
                  <small>{tr('Đặt tên hiển thị để người khác nhận ra bạn.')}</small>
                </label>
              )}
            </>
          )}
        </>
      )}
      {error && (
        <p className="form-error" role="alert">
          <CircleAlert size={16} /> {tr.message(error)}
        </p>
      )}
      {data && !pass && !joined && (
        <div className="pg-account-line" data-user-content>
          <Users size={15} />
          {cloud.account?.email}
        </div>
      )}
      <div className="pg-confirm">
        {!pass && !joined && (data || error === UNCONFIRMED) && (
          <button type="button" className="pt-quiet" disabled={locked} onClick={back}>
            {tr('Quay lại')}
          </button>
        )}
        {pass || joined ? (
          <button type="button" className="primary-action" onClick={() => done(false)}>
            <Check size={16} />
            {tr('Đã xong')}
          </button>
        ) : !data && error ? (
          error === UNCONFIRMED ? (
            <button
              type="button"
              className="primary-action"
              disabled={locked}
              onClick={() => {
                warn('')
                retry((i) => i + 1)
              }}
            >
              {tr('Thử lại')}
            </button>
          ) : (
            <button type="button" className="primary-action" onClick={back}>
              {tr('Mở lời mời')}
            </button>
          )
        ) : (
          data && (
            <button
              type="button"
              className="primary-action"
              disabled={locked || !cloud.info || (needsName && !display.trim())}
              onClick={() => void act()}
            >
              {data.kind === 'join' ? (
                <>
                  {tr('Tham gia')}
                  <ArrowRight size={16} />
                </>
              ) : data.state === 'received' ? (
                <>
                  <Check size={16} />
                  {tr('Chấp nhận')}
                </>
              ) : (
                <>
                  <UserRoundPlus size={16} />
                  {tr('Gửi lời mời kết nối')}
                </>
              )}
            </button>
          )
        )}
      </div>
    </div>
  )
}
