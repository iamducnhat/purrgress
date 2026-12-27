'use client'
import { useEffect, useState } from 'react'
import {
  Check,
  ChevronRight,
  Link2Off,
  QrCode,
  RotateCw,
  UserRoundCheck,
  UserRoundPlus,
  Users,
  X,
} from 'lucide-react'
import { useLanguage } from '../Language'
import { initials } from '../board/view'
import { cloudMessage, rpc } from '@/lib/cloud/client'
import type { Contact, Contacts, Response } from '@/lib/cloud/links'
import { ShareCode } from './Code'

export function refreshPeople() {
  window.dispatchEvent(new Event('purrgress:people'))
}

export function ContactRow({
  contact,
  disabled,
  onChoice,
  bell = false,
}: {
  contact: Contact
  disabled: boolean
  onChoice: (choice: Response) => void
  bell?: boolean
}) {
  const tr = useLanguage()
  const [confirm, ask] = useState(false)
  const received = contact.state === 'received'
  const sent = contact.state === 'sent'
  const name = contact.name === 'Member' ? tr('Thành viên') : contact.name
  return (
    <div className="pg-person-row">
      <span className="pt-avatar" aria-hidden="true">
        {initials(name)}
      </span>
      <div>
        <strong>{name}</strong>
        {received ? (
          <small>{tr('Muốn kết nối với bạn')}</small>
        ) : sent ? (
          <small>{tr('Đã gửi lời mời')}</small>
        ) : bell ? (
          <small>{tr('Đã nhận lời kết nối của bạn')}</small>
        ) : null}
      </div>
      <div className="pg-person-choices">
        {received ? (
          <>
            <button
              type="button"
              className="pt-quiet"
              disabled={disabled}
              onClick={() => onChoice('decline')}
            >
              {tr('Từ chối')}
            </button>
            <button
              type="button"
              className="primary-action"
              disabled={disabled}
              onClick={() => onChoice('accept')}
            >
              <Check size={14} />
              {tr('Chấp nhận')}
            </button>
          </>
        ) : sent ? (
          <button
            type="button"
            className="pt-link"
            disabled={disabled}
            onClick={() => onChoice('withdraw')}
          >
            {tr('Rút lời mời')}
          </button>
        ) : bell ? (
          <button
            type="button"
            className="pt-quiet"
            disabled={disabled}
            onClick={() => onChoice('read')}
          >
            <Check size={14} />
            {tr('Đã đọc')}
          </button>
        ) : (
          <button
            type="button"
            className="pt-ghost"
            aria-label={tr('Ngắt kết nối với {0}', name)}
            title={tr('Ngắt kết nối với {0}', name)}
            disabled={disabled}
            onClick={() => ask(!confirm)}
          >
            {confirm ? <X size={16} /> : <Link2Off size={16} />}
          </button>
        )}
      </div>
      {confirm && contact.state === 'connected' && !bell && (
        <div className="pg-confirm">
          <p>
            {tr(
              'Các lời mời dự án đang chờ giữa hai bạn sẽ bị hủy. Quyền trong các dự án đã tham gia vẫn giữ nguyên.',
            )}
          </p>
          <button className="pt-quiet" type="button" onClick={() => ask(false)}>
            {tr('Hủy')}
          </button>
          <button
            type="button"
            className="pt-quiet pt-remove"
            disabled={disabled}
            onClick={() => onChoice('remove')}
          >
            {tr('Ngắt kết nối')}
          </button>
        </div>
      )}
    </div>
  )
}

export function Connections({
  name,
  edit,
  scan,
  locked,
  busy,
}: {
  name: string
  edit: () => void
  scan: () => void
  locked: boolean
  busy: (pending: boolean) => void
}) {
  const tr = useLanguage()
  const [data, setData] = useState<Contacts>()
  const [problem, setProblem] = useState('')
  const [open, toggle] = useState(false)
  const [confirm, ask] = useState<'issue' | 'disable' | ''>('')
  const [revision, reload] = useState(0)
  const [note, setNote] = useState('')
  useEffect(() => {
    let alive = true
    void rpc<Contacts>('my_contacts')
      .then((v) => {
        if (alive) {
          setData(v)
          setProblem('')
        }
      })
      .catch((err) => {
        if (alive) setProblem(cloudMessage(err))
      })
    return () => {
      alive = false
    }
  }, [revision])
  async function change(op: 'contact_card' | 'respond_connection', body: object) {
    if (locked) return
    busy(true)
    setNote('')
    setProblem('')
    try {
      const next = await rpc<Contacts>(op, body)
      setData(next)
      if (op === 'contact_card') {
        toggle(!!next.code)
        if (!next.code) setNote('Đã tắt mã kết nối.')
      }
      refreshPeople()
    } catch (e) {
      setProblem(cloudMessage(e))
    } finally {
      busy(false)
      ask('')
    }
  }
  const code = data?.code
  const friends = data?.contacts.filter((c) => c.state === 'connected') ?? []
  const received = data?.contacts.filter((c) => c.state === 'received') ?? []
  const sent = data?.contacts.filter((c) => c.state === 'sent') ?? []
  const rows = (all: Contact[]) =>
    all.map((c) => (
      <ContactRow
        key={c.id}
        contact={c}
        disabled={locked}
        onChoice={(action) => void change('respond_connection', { id: c.id, action })}
      />
    ))
  return (
    <div className="pg-people">
      <div className="pg-social-actions">
        <button
          type="button"
          disabled={locked || !data}
          className="pt-quiet"
          aria-expanded={open}
          onClick={() => {
            if (!name) edit()
            else if (!code) void change('contact_card', { action: 'issue', code: null })
            else {
              toggle(!open)
              ask('')
            }
          }}
        >
          <QrCode size={17} />
          {code ? tr('QR của tôi') : tr('Tạo mã kết nối')}
        </button>
        <button type="button" className="primary-action" disabled={locked} onClick={scan}>
          <UserRoundPlus size={17} />
          {tr('Thêm kết nối')}
        </button>
      </div>
      {!name && <p className="pt-hint">{tr('Đặt tên hiển thị để người khác nhận ra bạn.')}</p>}
      {code && open && (
        <div className="pg-my-card">
          <ShareCode key={code} ticket={{ kind: 'connect', code }} name={name} />
          {confirm ? (
            <div className="pg-confirm">
              <p>
                {tr('Mã cũ và liên kết cũ sẽ hết hiệu lực ngay. Các kết nối đã có vẫn giữ nguyên.')}
              </p>
              <button type="button" className="pt-quiet" disabled={locked} onClick={() => ask('')}>
                {tr('Hủy')}
              </button>
              <button
                type="button"
                className="pt-quiet pt-remove"
                disabled={locked}
                onClick={() => void change('contact_card', { action: confirm, code })}
              >
                {confirm === 'issue' ? tr('Đổi mã') : tr('Tắt mã')}
              </button>
            </div>
          ) : (
            <div className="pg-card-foot">
              <button
                type="button"
                className="pt-link"
                disabled={locked}
                onClick={() => ask('issue')}
              >
                <RotateCw size={14} />
                {tr('Đổi mã')}
              </button>
              <button
                type="button"
                className="pt-link"
                disabled={locked}
                onClick={() => ask('disable')}
              >
                {tr('Tắt mã')}
              </button>
            </div>
          )}
        </div>
      )}
      {problem && (
        <p role="alert" className="form-error">
          {tr.message(problem)}{' '}
          <button
            type="button"
            className="pt-link"
            onClick={() => {
              setProblem('')
              reload((i) => i + 1)
            }}
          >
            {tr('Thử lại')}
          </button>
        </p>
      )}
      {note && (
        <p role="status" className="pt-hint">
          {tr.message(note)}
        </p>
      )}
      {data ? (
        <>
          {!!received.length && (
            <section>
              <h3>
                <Users size={16} />
                {tr('Lời mời')} <small>{received.length}</small>
              </h3>
              {rows(received)}
            </section>
          )}
          <section>
            <h3>
              <UserRoundCheck size={16} />
              {tr('Kết nối')} <small>{friends.length}</small>
            </h3>
            {friends.length ? (
              rows(friends)
            ) : (
              <p className="pt-hint">
                {tr(
                  'Kết nối để mời nhau vào dự án mà không cần nhập email. Mỗi dự án vẫn cần lời mời riêng.',
                )}
              </p>
            )}
          </section>
          {!!sent.length && (
            <section>
              <h3>
                <UserRoundPlus size={16} />
                {tr('Đã gửi')} <small>{sent.length}</small>
              </h3>
              {rows(sent)}
            </section>
          )}
        </>
      ) : (
        !problem && (
          <p className="pt-hint" role="status">
            {tr('Đang tải…')}
          </p>
        )
      )}
      <button
        type="button"
        disabled={locked}
        className="pg-person-refresh pt-link"
        onClick={() => reload((i) => i + 1)}
      >
        <RotateCw size={14} />
        {tr('Tải lại danh sách')}
        <ChevronRight size={14} />
      </button>
    </div>
  )
}
