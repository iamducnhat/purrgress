'use client'
import { useEffect, useState } from 'react'
import {
  Check,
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
import FocusPanel from '../board/FocusPanel'
import { PageTurn } from '../board/PageTurn'
import { atAnchor, readingPages } from '@/lib/reading-pages'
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
      <span className="pt-avatar" aria-hidden="true" data-user-content>
        {initials(name)}
      </span>
      <div>
        <strong data-user-content={contact.name !== 'Member' || undefined}>{name}</strong>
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
        <FocusPanel title={tr('Ngắt kết nối')} close={() => ask(false)} back={() => ask(false)}>
          <div className="pg-confirm">
            <b data-user-content>{name}</b>
            <p>{tr('Lời mời chờ sẽ bị hủy. Quyền trong các dự án đã tham gia giữ nguyên.')}</p>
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
        </FocusPanel>
      )}
    </div>
  )
}

export function Connections({
  name,
  edit,
  scan,
  restore,
  locked,
  busy,
}: {
  name: string
  edit: () => void
  scan: () => void
  restore?: 'qr' | 'scan'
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
  const [anchor, goTo] = useState(0)
  const closeQR = () => {
    if (!locked) {
      toggle(false)
      ask('')
    }
  }
  const keepQR = () => {
    if (!locked) ask('')
  }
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
  // Keep requests first and group rows on the page where they appear.
  // A long address book must not put pending requests below hundreds of names.
  const list = [...received, ...friends, ...sent]
  const pages = readingPages(
    list,
    92,
    (c) => (c.state === 'received' ? 85 : c.state === 'sent' ? 46 : 10),
    6,
  )
  const index = atAnchor(pages, anchor)
  const page = pages[index]?.rows ?? []
  const rows = (all: Contact[]) =>
    all
      .filter((c) => page.includes(c))
      .map((c) => (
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
          aria-haspopup="dialog"
          data-start-focus={restore === 'qr' || undefined}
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
          {!name ? tr('Đặt tên để tạo QR') : code ? tr('QR của tôi') : tr('Tạo mã kết nối')}
        </button>
        <button
          type="button"
          className="primary-action"
          disabled={locked}
          data-start-focus={restore === 'scan' || undefined}
          onClick={scan}
        >
          <UserRoundPlus size={17} />
          {tr('Thêm kết nối')}
        </button>
      </div>
      {code && open && (
        <FocusPanel title={tr('QR của tôi')} close={closeQR} back={closeQR}>
          <div className="pg-my-card">
            <ShareCode key={code} ticket={{ kind: 'connect', code }} name={name} />
            {problem && (
              <p role="alert" className="form-error">
                {tr.message(problem)}
              </p>
            )}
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
            {confirm && (
              <FocusPanel
                title={confirm === 'issue' ? tr('Đổi mã') : tr('Tắt mã')}
                close={keepQR}
                back={keepQR}
              >
                <div className="pg-confirm">
                  <p>
                    {tr(
                      'Mã cũ và liên kết cũ sẽ hết hiệu lực ngay. Các kết nối đã có vẫn giữ nguyên.',
                    )}
                  </p>
                  <button
                    type="button"
                    className="pt-quiet"
                    disabled={locked}
                    onClick={() => ask('')}
                  >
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
              </FocusPanel>
            )}
          </div>
        </FocusPanel>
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
          {page.some((c) => c.state === 'received') && (
            <section>
              <h3>
                <Users size={16} />
                {tr('Lời mời')} <small>{received.length}</small>
              </h3>
              {rows(received)}
            </section>
          )}
          {page.some((c) => c.state === 'connected') && (
            <section>
              <h3>
                <UserRoundCheck size={16} />
                {tr('Kết nối')} <small>{friends.length}</small>
              </h3>
              {rows(friends)}
            </section>
          )}
          {!list.length && (
            <p className="pt-hint">{tr('Mời nhau vào dự án mà không cần email.')}</p>
          )}
          {page.some((c) => c.state === 'sent') && (
            <section>
              <h3>
                <UserRoundPlus size={16} />
                {tr('Đã gửi')} <small>{sent.length}</small>
              </h3>
              {rows(sent)}
            </section>
          )}
          <PageTurn pages={pages} total={list.length} index={index} move={goTo} />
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
      </button>
    </div>
  )
}
