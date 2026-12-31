'use client'
import { useLanguage } from '@/components/Language'
import { useEffect, useState } from 'react'
import {
  rpc,
  sandbox,
  cloudMessage,
  roleText,
  type ProjectAccess,
  type SharedBoard,
  type Invitation,
} from '@/lib/cloud/client'
import type { Cloud } from '@/lib/cloud/use-cloud'
import { FileText, Link2, Link2Off, QrCode, KeyRound, MailPlus, UsersRound, X } from 'lucide-react'
import { initials } from '../board/view'
import { ShareCode } from './Code'
import type { Contact, Contacts } from '@/lib/cloud/links'
import BoardDialog from '../board/BoardDialog'
import { BackButton } from '../Navigation'

export default function Sharing({
  board,
  report,
  close,
  cloud,
}: {
  board: SharedBoard
  report?: () => void
  close: () => void
  cloud: Cloud
}) {
  const tr = useLanguage()
  const [access, setAccess] = useState<ProjectAccess | null>(null)
  const [method, setMethod] = useState<'link' | 'people' | 'email'>('link')
  const [people, setPeople] = useState<Contact[]>()
  const [contactError, setContactError] = useState('')
  const [contact, setContact] = useState('')
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<'viewer' | 'editor' | 'contributor'>('viewer')
  const [person, setPerson] = useState('')
  const [address, setAddress] = useState('')
  const [message, setMessage] = useState('')
  const [created, setCreated] = useState<Invitation | null>(null)
  const [busy, setBusy] = useState(false)
  const [pairing, setPairing] = useState('')
  const [target, setTarget] = useState('')
  const [confirm, setConfirm] = useState('')
  const { id } = board
  useEffect(() => {
    let active = true
    rpc<ProjectAccess>('members', { id })
      .then((value) => {
        if (active) setAccess(value)
      })
      .catch((error) => {
        if (active) setMessage(cloudMessage(error))
      })
    return () => {
      active = false
    }
  }, [id])
  useEffect(() => {
    if (method !== 'people') return
    let active = true
    void rpc<Contacts>('my_contacts')
      .then((v) => {
        if (active) {
          setPeople(v.contacts.filter((c) => c.state === 'connected'))
          setContactError('')
        }
      })
      .catch((e) => {
        if (active) setContactError(cloudMessage(e))
      })
    return () => {
      active = false
    }
  }, [method])
  // Stop displaying a used or expired ticket if the recipient joins while
  // the owner still has the sheet open. Never put a raw code in a roster.
  useEffect(() => {
    if (!created || busy) return
    let active = true
    const refresh = async () => {
      if (document.visibilityState === 'hidden') return
      try {
        const next = await rpc<ProjectAccess>('members', { id })
        if (!active) return
        setAccess(next)
        if (!next.pending.some((p) => p.id === created.id)) {
          setCreated(null)
          setRole('viewer')
          setPerson('')
        }
      } catch {
        /* A temporary outage must not discard the only copy of the link. */
      }
    }
    const timer = window.setInterval(refresh, 20000)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      active = false
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [id, created, busy])
  async function change(
    action: 'invite' | 'invite_link' | 'invite_contact' | 'revoke' | 'remove' | 'pair' | 'unpair',
    details: {
      userId?: string
      person?: string | null
      contact?: string
      email?: string
      role?: string
      invitation?: string
    },
  ) {
    if (busy || (created && (action === 'invite' || action === 'invite_link'))) return
    if (action === 'invite' && sandbox && !email.trim().toLowerCase().endsWith('@example.com')) {
      setMessage('Dùng địa chỉ thử có đuôi @example.com.')
      return
    }
    setBusy(true)
    setMessage('')
    setConfirm('')
    try {
      const result = await rpc<Invitation>(action, { id, ...details })
      if (action === 'invite' || action === 'invite_link') {
        setCreated(result)
        setAddress(email.trim())
        setEmail('')
      } else if (action === 'invite_contact') {
        setContact('')
        setRole('viewer')
        setPerson('')
        setMessage('Đã gửi lời mời vào mục Thông báo.')
      } else if (action === 'revoke') {
        if (!created || created.id === details.invitation) {
          setCreated(null)
          setRole('viewer')
          setPerson('')
        }
        setMessage('Đã hủy lời mời.')
      }
      if (action === 'pair' || action === 'unpair') {
        const self = details.userId === cloud.account?.id
        if (self && details.userId)
          cloud.updateLink(id, details.userId, action === 'pair' ? (details.person ?? null) : null)
        setPairing('')
        setTarget('')
        setMessage(
          action === 'unpair'
            ? 'Đã ngắt liên kết với tài khoản. Các việc vẫn giữ nguyên người phụ trách.'
            : self
              ? 'Đã ghép vai trò với tài khoản của bạn.'
              : 'Người nhận có thể xác nhận vai trò trong mục Thông báo.',
        )
      }
      void cloud.refresh()
      const next = await rpc<ProjectAccess>('members', { id })
      setAccess(next)
      if (created && !next.pending.some((p) => p.id === created.id)) setCreated(null)
    } catch (error) {
      setMessage(cloudMessage(error))
    } finally {
      setBusy(false)
    }
  }
  const label = (pid: string | null) => {
    const member = board.plan.people.find((p) => p.id === pid)
    return member ? ' · ' + member.name + ' · ' + member.role : ''
  }
  const available = board.plan.people.filter((p) => !access?.members.some((m) => m.person === p.id))
  const self = cloud.account?.id
  const hints: Record<string, string> = {
    viewer: tr('Đọc công việc và xem tiến độ. Không thể sửa bảng.'),
    contributor: tr('Chỉ cập nhật tiến độ và việc con được giao cho người bạn chọn.'),
    editor: tr(
      'Sửa thông tin, lịch, danh sách thành viên và công việc. Chỉ chủ dự án được cấp hoặc gỡ quyền truy cập.',
    ),
  }
  return (
    <BoardDialog
      title={tr('Chia sẻ dự án')}
      onClose={() => {
        if (!busy) close()
      }}
      sheet
    >
      <div className="pt-sheet-head">
        <BackButton nested onBack={close} disabled={busy} />
        <h3>{tr('Chia sẻ dự án')}</h3>
        <button
          type="button"
          className="pt-ghost"
          aria-label={tr('Đóng')}
          disabled={busy}
          onClick={close}
        >
          <X size={18} />
        </button>
      </div>
      <div className="pt-share">
        <h2>{board.plan.project.name}</h2>
        {!board.archived && access?.seatLimit && (
          <p className="pt-hint" role="status">
            {access.members.length > (access.regularSeats && access.groupElsewhere
              ? access.regularSeats : access.seatLimit) ? (
              tr('Đã vượt hạn mức của gói này. Dự án và quyền hiện có vẫn được giữ nguyên.')
            ) : (
              <>
                {tr('{0}/{1} thành viên, tính cả bạn.', access.members.length,
                  access.regularSeats && access.groupElsewhere ? access.regularSeats : access.seatLimit)}
                {!!access.regularSeats && (' ' + (access.groupElsewhere
                  ? tr('Một dự án khác đang dùng suất nhóm 4 người.')
                  : access.members.length > access.regularSeats
                    ? tr('Khi nhóm này còn 2 người hoặc bạn lưu trữ dự án, một dự án khác có thể có 4 người.')
                    : tr('Suất nhóm 4 người tự áp dụng khi người thứ ba tham gia.')))}
              </>
            )}
          </p>
        )}
        {board.archived ? (
          <p className="pt-hint">
            {tr(
              'Dự án đang được lưu trữ. Bạn có thể gỡ quyền hoặc hủy mã mời. Muốn mời thêm người, hãy khôi phục dự án trước.',
            )}
          </p>
        ) : (
          <form
            className="form-stack pg-issue"
            onSubmit={(e) => {
              e.preventDefault()
              const action =
                method === 'link'
                  ? 'invite_link'
                  : method === 'people'
                    ? 'invite_contact'
                    : 'invite'
              void change(action, {
                ...(method === 'people' ? { contact } : method === 'email' ? { email } : {}),
                role,
                person: person || null,
              })
            }}
          >
            <fieldset disabled={busy} className="form-stack">
              {report && !created && (
                <div className="pg-invite-head">
                  <strong>{tr('Mời thành viên')}</strong>
                  <button type="button" className="pt-link" aria-haspopup="dialog" onClick={report}>
                    <FileText size={16} />
                    {tr('Chia sẻ báo cáo')}
                  </button>
                </div>
              )}
              <div className="pg-segments" role="group" aria-label={tr('Cách mời')}>
                {(
                  [
                    ['link', tr('Liên kết / QR')],
                    ['people', tr('Kết nối')],
                    ['email', tr('Email')],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={method === key}
                    onClick={() => {
                      if (method === key) return
                      setMethod(key)
                      setCreated(null)
                      setMessage('')
                      setPerson('')
                      setRole('viewer')
                      setContact('')
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {created ? null : method === 'email' ? (
                <label className="field">
                  {tr('Email người nhận')}
                  <input
                    type="email"
                    autoComplete="off"
                    placeholder={sandbox ? 'linh@example.com' : undefined}
                    required
                    maxLength={254}
                    value={email}
                    onChange={(e) => {
                      setCreated(null)
                      setEmail(e.target.value)
                    }}
                  />
                </label>
              ) : method === 'people' ? (
                <>
                  {people?.length ? (
                    <label className="field">
                      {tr('Mời người đã kết nối')}
                      <select
                        required
                        value={contact}
                        onChange={(e) => {
                          setCreated(null)
                          setContact(e.target.value)
                        }}
                      >
                        <option value="">{tr('Chọn người')}</option>
                        {people.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name === 'Member' ? tr('Thành viên') : c.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : (
                    <p className="pt-hint">
                      {contactError
                        ? tr.message(contactError)
                        : people
                          ? tr(
                              'Mở Tài khoản → Kết nối để thêm người. Bạn cũng có thể mời bằng liên kết hoặc email.',
                            )
                          : tr('Đang tải…')}
                    </p>
                  )}
                </>
              ) : null}
              {!created && (
                <>
                  <label className="field">
                    {tr('Quyền trên bảng')}
                    <select value={role} onChange={(e) => setRole(e.target.value as typeof role)}>
                      <option value="viewer">{tr('Chỉ xem')}</option>
                      <option disabled={!available.length} value="contributor">
                        {tr('Cập nhật việc được giao')}
                      </option>
                      <option value="editor">{tr('Sửa kế hoạch')}</option>
                    </select>
                  </label>
                  <p className="pt-hint pt-capability">{hints[role]}</p>
                  {board.plan.people.length > 0 && (
                    <label className="field">
                      {role === 'contributor'
                        ? tr('Người trên bảng')
                        : tr('Ghép vai trò trên bảng (tùy chọn)')}
                      <select
                        required={role === 'contributor'}
                        value={person}
                        onChange={(e) => setPerson(e.target.value)}
                      >
                        <option value="">
                          {role === 'contributor' ? tr('Chọn người') : tr('Chưa ghép')}
                        </option>
                        {available.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} · {p.role}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  {person && access?.pending.some((p) => p.person === person) && (
                    <p className="pt-hint" role="alert">
                      {tr('Ghép người này sẽ hủy lời mời cũ cho cùng vai trò.')}
                    </p>
                  )}
                  <p className="pt-hint pg-delivery">
                    {method === 'link'
                      ? tr(
                          'Mã dùng một lần trong 48 giờ. Tài khoản đầu tiên nhận lời sẽ có quyền bạn chọn.',
                        )
                      : method === 'people'
                        ? tr('Người nhận sẽ thấy lời mời ở chuông thông báo trong 48 giờ.')
                        : tr(
                            'Tài khoản dùng email này sẽ nhận thông báo trong ứng dụng. Bạn có thể gửi riêng liên kết hoặc QR.',
                          )}
                  </p>
                  {method === 'link' && role !== 'viewer' && (
                    <p className="pt-hint pg-edit-alert">
                      {tr(
                        'Chỉ gửi mã này cho đúng người. Muốn giới hạn người nhận, hãy chọn Kết nối hoặc Email.',
                      )}
                    </p>
                  )}
                  <div className="pt-actions">
                    <button
                      className="primary-action"
                      type="submit"
                      disabled={!access || busy || (method === 'people' && !contact)}
                    >
                      {method === 'link' ? (
                        <>
                          <QrCode size={16} />
                          {tr('Tạo liên kết và QR')}
                        </>
                      ) : (
                        <>
                          <MailPlus size={16} />
                          {tr('Gửi lời mời')}
                        </>
                      )}
                    </button>
                  </div>
                </>
              )}
            </fieldset>
          </form>
        )}
        {created && (
          <div className="pg-issued">
            <p className="pt-hint" role="status">
              {method === 'email'
                ? tr('Chỉ tài khoản {0} mới dùng được lời mời này.', address)
                : tr('Liên kết chỉ dùng được một lần.')}{' '}
              {tr(
                'Hết hạn {0}',
                new Date(created.expiresAt).toLocaleString(tr.language, {
                  dateStyle: 'short',
                  timeStyle: 'short',
                }),
              )}
            </p>
            <ShareCode
              key={created.id}
              project={board.plan.project.name}
              ticket={{ kind: 'join', code: created.code }}
              name={tr.message(roleText[role]) + label(person)}
            />
            <details className="pg-raw">
              <summary>{tr('Xem mã mời')}</summary>
              <label className="field">
                <span className="sr-only">{tr('Mã mời dự án')}</span>
                <textarea
                  rows={2}
                  readOnly
                  autoComplete="off"
                  value={created.code}
                  onFocus={(e) => e.target.select()}
                />
              </label>
            </details>
            <div className="pg-card-foot">
              <button
                className="pt-link"
                type="button"
                disabled={busy}
                onClick={() => {
                  setCreated(null)
                  setEmail('')
                  setRole('viewer')
                  setPerson('')
                }}
              >
                {tr('Mời thêm người')}
              </button>
              <button
                className="pt-link pt-remove"
                type="button"
                disabled={busy}
                onClick={() => void change('revoke', { invitation: created.id })}
              >
                {tr('Hủy mã')}
              </button>
            </div>
          </div>
        )}
        {!access && !message && (
          <p className="pt-hint" role="status">
            {tr('Đang tải quyền truy cập…')}
          </p>
        )}
        {message && (
          <p role="status" className="microcopy">
            {tr.message(message)}
          </p>
        )}
        {access && (
          <section className="pt-roster">
            <h3>
              <UsersRound size={16} /> {tr('Đang có quyền · {0}', access.members.length)}{' '}
            </h3>
            {board.plan.people.length > 0 && (
              <p className="pt-hint">
                {tr(
                  'Ghép tài khoản với một người trên bảng để họ nhận thông báo khi có việc. Thao tác này giữ nguyên quyền truy cập.',
                )}
              </p>
            )}
            {access.members.map((m) => {
              const pendingPair = access.pending.find((p) => p.pairUser === m.userId)
              const isSelf = self === m.userId
              const memberName = isSelf ? tr('Bạn') : m.name
              return (
                <div className="pt-linked-person" key={m.userId}>
                  <div className="pt-person-row">
                    <span className="pt-avatar">
                      {initials(
                        isSelf && cloud.info?.displayName ? cloud.info.displayName : memberName,
                      )}
                    </span>
                    <div>
                      <strong>{memberName}</strong>
                      <span>
                        {tr.message(roleText[m.role])}
                        {label(m.person)}
                      </span>
                    </div>
                    {m.role !== 'owner' && (
                      <button
                        type="button"
                        className="task-action danger"
                        disabled={busy}
                        onClick={() =>
                          confirm === m.userId
                            ? void change('remove', { userId: m.userId })
                            : setConfirm(m.userId)
                        }
                      >
                        {confirm === m.userId ? tr('Xác nhận gỡ') : tr('Gỡ quyền')}
                      </button>
                    )}
                  </div>
                  {m.person ? (
                    confirm === 'unlink-' + m.userId ? (
                      <div
                        className="pt-pair-choice"
                        role="group"
                        aria-label={tr('Xác nhận bỏ ghép')}
                      >
                        <p>
                          {m.role === 'contributor'
                            ? tr('Sau khi bỏ ghép, tài khoản này chỉ còn quyền xem.')
                            : tr('Quyền trên bảng vẫn giữ nguyên.')}{' '}
                          {tr('Các việc đã giao sẽ được giữ lại.')}
                        </p>
                        <div>
                          <button className="pt-quiet" type="button" onClick={() => setConfirm('')}>
                            {tr('Hủy')}
                          </button>
                          <button
                            className="pt-quiet pt-remove"
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void change('unpair', { userId: m.userId, person: m.person })
                            }
                          >
                            {tr('Xác nhận bỏ ghép')}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="pt-link"
                        disabled={busy}
                        onClick={() => {
                          setConfirm('unlink-' + m.userId)
                          setPairing('')
                        }}
                      >
                        <Link2Off size={14} />
                        {tr('Bỏ ghép')}
                      </button>
                    )
                  ) : (
                    !board.archived &&
                    (pendingPair ? (
                      <small>{tr('Đang chờ ghép') + label(pendingPair.person)}</small>
                    ) : pairing === m.userId ? (
                      <div className="pt-pair-choice">
                        <label className="field">
                          {' '}
                          {isSelf ? tr('Chọn vai trò của bạn') : tr('Chọn vai trò của {0}', memberName)}{' '}
                          <select
                            value={target}
                            onChange={(e) => setTarget(e.target.value)}
                            disabled={busy}
                          >
                            <option value="">{tr('Chọn người trên bảng')}</option>
                            {available.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.name} · {p.role}
                              </option>
                            ))}
                          </select>
                        </label>
                        {target && access.pending.some((p) => p.person === target) && (
                          <p>{tr('Ghép người này sẽ hủy lời mời cũ cho cùng vai trò.')}</p>
                        )}
                        <div>
                          <button type="button" className="pt-quiet" onClick={() => setPairing('')}>
                            {tr('Hủy')}
                          </button>
                          <button
                            type="button"
                            className="primary-action"
                            disabled={!target || busy}
                            onClick={() =>
                              void change('pair', { userId: m.userId, person: target })
                            }
                          >
                            {isSelf ? tr('Ghép với tôi') : tr('Mời nhận vai trò')}
                          </button>
                        </div>
                      </div>
                    ) : (
                      !!available.length && (
                        <button
                          type="button"
                          className="pt-link"
                          disabled={busy}
                          onClick={() => {
                            setTarget('')
                            setPairing(m.userId)
                            setConfirm('')
                          }}
                        >
                          <Link2 size={14} />
                          {tr('Ghép vai trò')}
                        </button>
                      )
                    ))
                  )}
                </div>
              )
            })}
          </section>
        )}
        {!!access?.pending.some((i) => i.id !== created?.id) && (
          <section className="pt-roster">
            <h3>
              <KeyRound size={16} />{' '}
              {tr(
                'Chờ xác nhận · {0}',
                access.pending.filter((i) => i.id !== created?.id).length,
              )}{' '}
            </h3>
            {access.pending
              .filter((i) => i.id !== created?.id)
              .map((i) => (
                <div key={i.id} className="pt-person-row">
                  <span className="pt-avatar">
                    <KeyRound size={13} />
                  </span>
                  <div>
                    <strong>
                      {i.linkOnly ? tr('Liên kết / QR') : i.recipient}
                      {i.pairUser ? ' ' + tr('· Ghép vai trò') : ''}
                    </strong>
                    <span>
                      {tr.message(roleText[i.role])}
                      {label(i.person)}
                    </span>
                    <small>
                      {' '}
                      {tr(
                        'Hết hạn {0}',
                        new Date(i.expiresAt).toLocaleString(tr.language, {
                          dateStyle: 'short',
                          timeStyle: 'short',
                        }),
                      )}{' '}
                    </small>
                  </div>
                  <button
                    type="button"
                    className="task-action"
                    disabled={busy}
                    onClick={() => void change('revoke', { invitation: i.id })}
                  >
                    {i.pairUser
                      ? tr('Hủy lời mời nhận vai trò')
                      : i.direct
                        ? tr('Rút lời mời')
                        : tr('Hủy mã')}
                  </button>
                </div>
              ))}
          </section>
        )}
      </div>
    </BoardDialog>
  )
}
