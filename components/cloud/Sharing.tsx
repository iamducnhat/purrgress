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
import { Link2, Link2Off, Copy, KeyRound, MailPlus, UsersRound, X } from 'lucide-react'
import { initials } from '../board/view'
import BoardDialog from '../board/BoardDialog'

export default function Sharing({
  board,
  close,
  cloud,
}: {
  board: SharedBoard
  close: () => void
  cloud: Cloud
}) {
  const tr = useLanguage()
  const [access, setAccess] = useState<ProjectAccess | null>(null)
  const [email, setEmail] = useState('')
  const [role, setRole] = useState('viewer')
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
  async function change(
    action: 'invite' | 'revoke' | 'remove' | 'pair' | 'unpair',
    details: {
      userId?: string
      person?: string | null
      email?: string
      role?: string
      invitation?: string
    },
  ) {
    if (busy) return
    if (action === 'invite' && sandbox && !email.trim().toLowerCase().endsWith('@example.com')) {
      setMessage('Dùng địa chỉ thử có đuôi @example.com.')
      return
    }
    setBusy(true)
    setMessage('')
    setConfirm('')
    setCreated(null)
    try {
      const result = await rpc<Invitation>(action, { id, ...details })
      if (action === 'invite') {
        setCreated(result)
        setAddress(email)
        setEmail('')
        setPerson('')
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
      setAccess(await rpc<ProjectAccess>('members', { id }))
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
        {board.archived ? (
          <p className="pt-hint">
            {tr(
              'Dự án đang được lưu trữ. Bạn có thể gỡ quyền hoặc hủy mã mời. Muốn mời thêm người, hãy khôi phục dự án trước.',
            )}
          </p>
        ) : (
          <form
            className="form-stack"
            onSubmit={(e) => {
              e.preventDefault()
              void change('invite', { email, role, person: person || null })
            }}
          >
            <fieldset disabled={busy} className="form-stack">
              <label className="field">
                {tr('Email người nhận')}
                <input
                  type="email"
                  autoComplete="off"
                  placeholder={sandbox ? 'linh@example.com' : undefined}
                  value={email}
                  onChange={(e) => {
                    setCreated(null)
                    setEmail(e.target.value)
                  }}
                  required
                  maxLength={254}
                />
              </label>
              <label className="field">
                {tr('Quyền trên bảng')}
                <select
                  value={role}
                  onChange={(e) => {
                    setCreated(null)
                    setRole(e.target.value)
                  }}
                >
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
                    onChange={(e) => {
                      setCreated(null)
                      setPerson(e.target.value)
                    }}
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
            </fieldset>
            <p className="pt-hint">
              {sandbox
                ? tr(
                    'Thử với email @example.com trên máy này. Bạn có thể nhận lời trong cửa sổ riêng tư.',
                  )
                : tr('Người nhận cần đăng nhập bằng email đã xác nhận.')}{' '}
              {tr(
                'Lời mời có hiệu lực 48 giờ. Người nhận mở chuông thông báo hoặc nhập mã mời. Mời lại cùng email hoặc vai trò sẽ hủy lời mời cũ.',
              )}
            </p>
            <div className="pt-actions">
              <button className="primary-action" type="submit" disabled={!access || busy}>
                <MailPlus size={16} />
                {tr('Gửi lời mời')}
              </button>
            </div>
          </form>
        )}
        {created && (
          <p className="pt-hint" role="status">
            {tr('Đã gửi lời mời trong ứng dụng. Bạn cũng có thể chia sẻ mã dùng một lần.')}
          </p>
        )}
        {created && (
          <div className="form-stack pt-invitation">
            <label className="field">
              {' '}
              {tr('Mã mời cho {0}', address)}{' '}
              <textarea
                rows={2}
                readOnly
                autoComplete="off"
                value={created.code}
                onFocus={(e) => e.target.select()}
              />
            </label>
            <button
              type="button"
              className="pt-quiet"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(created.code)
                  setMessage('Đã chép mã.')
                } catch {
                  setMessage('Chọn và sao chép mã trong ô trên.')
                }
              }}
            >
              <Copy size={15} /> {tr('Chép mã')}
            </button>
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
              return (
                <div className="pt-linked-person" key={m.userId}>
                  <div className="pt-person-row">
                    <span className="pt-avatar">{initials(m.name)}</span>
                    <div>
                      <strong>{m.name}</strong>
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
                      <div className="pt-pair-choice" role="group" aria-label={tr('Xác nhận bỏ ghép')}>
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
                            onClick={() => void change('unpair', { userId: m.userId, person: m.person })}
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
                          {tr('Chọn vai trò của {0}', m.name)}{' '}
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
                            onClick={() => void change('pair', { userId: m.userId, person: target })}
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
        {!!access?.pending.length && (
          <section className="pt-roster">
            <h3>
              <KeyRound size={16} /> {tr('Chờ xác nhận · {0}', access.pending.length)}{' '}
            </h3>
            {access.pending.map((i) => (
              <div key={i.id} className="pt-person-row">
                <span className="pt-avatar">
                  <KeyRound size={13} />
                </span>
                <div>
                  <strong>
                    {i.recipient}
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
                  {i.pairUser ? tr('Hủy lời mời nhận vai trò') : tr('Hủy mã')}
                </button>
              </div>
            ))}
          </section>
        )}
      </div>
    </BoardDialog>
  )
}
