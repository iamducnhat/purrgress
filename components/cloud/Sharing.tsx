'use client'
import { useLanguage } from '@/components/Language'
import { useEffect, useState } from 'react'
import { boardMemberCode } from '@/lib/evidence'
import { blankMember } from '@/lib/intake'
import { translator } from '@/lib/i18n'
import type { ProjectPlan } from '@/lib/types'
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
import {
  FileText,
  Link2,
  Link2Off,
  QrCode,
  KeyRound,
  MailPlus,
  UsersRound,
  UserRoundCheck,
  UserRoundMinus,
  CircleHelp,
  ChevronRight,
} from 'lucide-react'
import { initials } from '../board/view'
import { ShareCode } from './Code'
import type { Contact, Contacts } from '@/lib/cloud/links'
import FocusPanel from '../board/FocusPanel'
import Row from '../board/SettingsRow'
import { PageTurn } from '../board/PageTurn'
import { usePhoneBoard } from '../board/usePhoneBoard'
import { atAnchor, readingPages } from '@/lib/reading-pages'

type Step =
  | 'share'
  | 'invite'
  | 'members'
  | 'member'
  | 'pending'
  | 'seats'
  | 'link'
  | 'unpair'
  | 'remove'
type Method = 'link' | 'people' | 'email'

// Use the same roster edit when preparing an invitation and when an
// existing account has no matching person yet. The next action explicitly
// sends an invitation, requests a pairing or accepts the owner's own role.
function AddPerson({
  board,
  locked,
  setBusy,
  save,
  created,
  pairing,
}: {
  board: SharedBoard
  locked: boolean
  setBusy: (value: boolean) => void
  save: (plan: ProjectPlan) => Promise<string | null>
  created: (id: string) => void
  pairing?: boolean
}) {
  const tr = useLanguage()
  const [newName, setNewName] = useState('')
  const [workRole, setWorkRole] = useState('')
  const [slotError, setSlotError] = useState('')
  const defaultWork = translator(board.plan.project.language)('Thành viên nhóm')
  const addSlot = async () => {
    if (
      locked ||
      board.archived ||
      board.role !== 'owner' ||
      board.plan.people.length >= 200 ||
      !newName.trim()
    )
      return
    const slot = { ...blankMember(), name: newName.trim(), role: workRole.trim() || defaultWork }
    const same = (a: string, b: string) =>
      a.trim().normalize('NFC').toLowerCase() === b.toLowerCase()
    if (board.plan.people.some((p) => same(p.name, slot.name) && same(p.role, slot.role))) {
      setSlotError(tr('Tên và vai trò này đã có. Hãy chọn trong danh sách.'))
      return
    }
    setBusy(true)
    setSlotError('')
    try {
      const error = await save({ ...board.plan, people: [...board.plan.people, slot] })
      if (error) {
        setSlotError(error)
        return
      }
      created(slot.id)
    } catch {
      setSlotError(tr('Không thể lưu kế hoạch.'))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div
      className="form-stack pg-share-slot"
      onKeyDown={(e) => {
        if (
          e.key === 'Enter' &&
          e.target instanceof HTMLInputElement &&
          !e.nativeEvent.isComposing
        ) {
          e.preventDefault()
          void addSlot()
        }
      }}
    >
      <p className="pt-hint">
        {pairing
          ? tr('Tên này dùng để giao việc. Bạn sẽ ghép tài khoản sau.')
          : tr('Lưu tên để phân công. Bạn sẽ gửi lời mời ở bước sau.')}
      </p>
      <div className="form-pair">
        <label className="field">
          {tr('Tên thành viên')}
          <input
            value={newName}
            autoComplete="off"
            maxLength={160}
            placeholder="An"
            disabled={locked}
            onChange={(e) => {
              setNewName(e.target.value)
              setSlotError('')
            }}
          />
        </label>
        <label className="field">
          {tr('Vai trò công việc')}
          <input
            value={workRole}
            autoComplete="off"
            maxLength={160}
            placeholder={defaultWork}
            disabled={locked}
            onChange={(e) => {
              setWorkRole(e.target.value)
              setSlotError('')
            }}
          />
        </label>
      </div>
      {slotError && (
        <p role="alert" className="form-error">
          {slotError}
        </p>
      )}
      <div className="pt-actions">
        <button
          type="button"
          className="primary-action"
          disabled={locked || !newName.trim()}
          onClick={() => void addSlot()}
        >
          {tr('Lưu tên')}
        </button>
      </div>
    </div>
  )
}

export default function Sharing({
  board,
  selfOnly = false,
  report,
  save,
  close,
  cloud,
}: {
  board: SharedBoard
  selfOnly?: boolean
  report?: () => void
  save: (plan: ProjectPlan) => Promise<string | null>
  close: () => void
  cloud: Cloud
}) {
  const tr = useLanguage()
  const [access, setAccess] = useState<ProjectAccess | null>(null)
  const phone = usePhoneBoard()
  const [step, setStep] = useState<Step>(selfOnly ? 'link' : 'share')
  const [anchor, setAnchor] = useState(0)
  const [method, setMethod] = useState<Method>('link')
  const [focus, setFocus] = useState<Step | Method>()
  const [problem, setProblem] = useState('')
  const [people, setPeople] = useState<Contact[]>()
  const [contactError, setContactError] = useState('')
  const [contact, setContact] = useState('')
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<'viewer' | 'editor' | 'contributor'>('viewer')
  const [person, setPerson] = useState('')
  const [more, moreAbout] = useState<'access' | 'replace'>()
  const [newSlot, setNewSlot] = useState(false)
  const [codes, setCodes] = useState<Record<string, string>>({})
  const [address, setAddress] = useState('')
  const [message, setMessage] = useState('')
  const [created, setCreated] = useState<Invitation | null>(null)
  const [busy, setBusy] = useState(false)
  const [pairing, setPairing] = useState(selfOnly ? (cloud.account?.id ?? '') : '')
  const [target, setTarget] = useState('')
  const { id } = board
  useEffect(() => {
    if (!access) return
    let active = true
    void Promise.all(
      access.members.map(async (m) => [m.userId, await boardMemberCode(id, m.userId)] as const),
    )
      .then((entries) => {
        if (active) setCodes(Object.fromEntries(entries))
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [id, access])
  useEffect(() => {
    let active = true
    rpc<ProjectAccess>('members', { id })
      .then((value) => {
        if (active) setAccess(value)
      })
      .catch((error) => {
        if (active) setProblem(cloudMessage(error))
      })
    return () => {
      active = false
    }
  }, [id])
  useEffect(() => {
    if (step !== 'invite' || method !== 'people') return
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
  }, [method, step])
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
          setStep('share')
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
      setProblem('Dùng địa chỉ thử có đuôi @example.com.')
      return
    }
    setBusy(true)
    setMessage('')
    setProblem('')
    try {
      const result = await rpc<Invitation>(action, { id, ...details })
      if (action === 'invite' || action === 'invite_link') {
        setCreated(result)
        setAddress(action === 'invite' ? email.trim() : '')
        setEmail('')
      } else if (action === 'invite_contact') {
        setStep('share')
        setContact('')
        setRole('viewer')
        setPerson('')
        setMessage('Đã gửi lời mời vào mục Thông báo.')
      } else if (action === 'revoke') {
        if (!created || created.id === details.invitation) {
          setCreated(null)
          setStep('share')
          setRole('viewer')
          setPerson('')
        }
        setMessage('Đã hủy lời mời.')
      }
      if (action === 'remove') setStep('members')
      if (action === 'revoke') setStep('pending')
      if (action === 'pair' || action === 'unpair') {
        const self = details.userId === cloud.account?.id
        if (self && details.userId)
          cloud.updateLink(id, details.userId, action === 'pair' ? (details.person ?? null) : null)
        if (self && selfOnly && action === 'pair') {
          close()
          return
        }
        setStep('members')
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
      if (action === 'revoke' && (!next.pending.length || created)) setStep('share')
      if (created && !next.pending.some((p) => p.id === created.id)) setCreated(null)
    } catch (error) {
      setProblem(cloudMessage(error))
    } finally {
      setBusy(false)
    }
  }

  const available = board.plan.people.filter((p) => !access?.members.some((m) => m.person === p.id))
  const canAdd = board.role === 'owner' && !board.archived && board.plan.people.length < 200
  const assigning = step === 'link'
  const adding = newSlot || (assigning && canAdd && !available.length)
  const validPerson = person ? available.some((p) => p.id === person) : role !== 'contributor'
  const pendingRole = (id: string) => !!id && access?.pending.some((p) => p.person === id)
  const self = cloud.account?.id
  const member = access?.members.find((m) => m.userId === pairing)
  const memberName = (m: ProjectAccess['members'][number]) =>
    m.userId === self ? tr('Bạn') : m.name
  const label = (pid: string | null) => {
    const p = board.plan.people.find((p) => p.id === pid)
    return p ? `${p.name} · ${p.role}` : ''
  }
  const expiration = (date: string) =>
    tr(
      'Hết hạn {0}',
      new Date(date).toLocaleString(tr.language, { dateStyle: 'short', timeStyle: 'short' }),
    )
  const seats =
    access?.regularSeats && access.groupElsewhere ? access.regularSeats : access?.seatLimit
  const methods = { link: tr('Liên kết / QR'), email: tr('Mời qua email'), people: tr('Kết nối') }
  const stepNames: Record<Step, string> = {
    share: tr('Chia sẻ dự án'),
    invite: methods[method],
    members: tr('Người có quyền'),
    member: tr('Thành viên'),
    seats: tr('Thành viên'),
    pending: tr('Lời mời'),
    link: selfOnly ? tr('Ghép với tôi') : tr('Ghép vai trò'),
    remove: tr('Gỡ quyền'),
    unpair: tr('Bỏ ghép'),
  }
  const open = (next: Step) => {
    if (busy) return
    setMessage('')
    setStep(next)
    setFocus(undefined)
    if (next === 'members' || next === 'pending') setAnchor(0)
    if (next === 'link') setTarget('')
  }
  const start = (via: Method) => {
    open('invite')
    setMethod(via)
    setRole('viewer')
    setPerson('')
    setEmail('')
    setContact('')
  }
  const quit = () => {
    if (!busy) close()
  }
  const back = () => {
    if (busy) return
    if (problem) {
      if (!access) close()
      else setProblem('')
      return
    }
    if (newSlot) {
      setNewSlot(false)
      return
    }
    if (selfOnly || step === 'share') {
      close()
      return
    }
    setMessage('')
    if (created) {
      setCreated(null)
      setRole('viewer')
      setPerson('')
    }
    setFocus(step === 'invite' ? method : step)
    setStep(
      (
        {
          member: 'members',
          link: 'member',
          remove: 'member',
          unpair: 'member',
          seats: 'members',
          invite: 'share',
          members: 'share',
          pending: 'share',
        } as const
      )[step],
    )
  }
  const waiting = access?.pending ?? []
  const linked = waiting.find((p) => p.pairUser === pairing)
  const members = access?.members ?? []
  const pages = readingPages(members, phone ? 3 : 6, () => 1)
  const page = atAnchor(pages, anchor)
  const pendingPages = readingPages(
    waiting,
    phone ? 139 : 273,
    (i) =>
      (i.linkOnly ? methods.link.length : 0) +
      tr.message(roleText[i.role]).length +
      expiration(i.expiresAt).length +
      (i.pairUser ? tr('· Ghép vai trò').length : 0) +
      tr('Hủy mã').length +
      5,
    phone ? 2 : 4,
  )
  const pendingPage = atAnchor(pendingPages, anchor)
  const title = adding && !problem ? tr('Thêm tên') : stepNames[step]
  const ready = !!access && !busy && !cloud.busy
  const issue = () => {
    if (!validPerson || !ready || (method === 'people' && !contact) || board.archived) return
    const action =
      method === 'link' ? 'invite_link' : method === 'people' ? 'invite_contact' : 'invite'
    void change(action, {
      ...(method === 'people' ? { contact } : method === 'email' ? { email: email.trim() } : {}),
      role,
      person: person || null,
    })
  }
  const pair = () => void change('pair', { userId: pairing, person: target })
  const selection = (id: string, choose: (id: string) => void) => (
    <label className="field">
      {tr('Ghép với')}
      <select
        disabled={busy}
        required={assigning || role === 'contributor'}
        value={id}
        onChange={(e) => {
          if (e.target.value === ':add') {
            setNewSlot(true)
          } else choose(e.target.value)
        }}
      >
        <option value="">
          {assigning || role === 'contributor' ? tr('Chọn người') : tr('Chưa ghép')}
        </option>
        {available.map((p) => (
          <option key={p.id} value={p.id} data-user-content>
            {p.name} · {p.role}
          </option>
        ))}
        {canAdd && <option value=":add">+ {tr('Thêm tên')}</option>}
      </select>
    </label>
  )
  const memberSummary = member && (
    <div className="pt-person-row">
      <span className="pt-avatar" data-user-content>
        {initials(
          member.userId === self && cloud.info?.displayName
            ? cloud.info.displayName
            : memberName(member),
        )}
      </span>
      <div>
        <strong data-user-content={member.userId !== self || undefined}>
          {memberName(member)}
        </strong>
        <span>
          {tr.message(roleText[member.role])}{' '}
          {codes[member.userId] && (
            <span title={tr('Mã thành viên trong dự án')} data-user-content>
              {' '}
              · {codes[member.userId]}
            </span>
          )}
        </span>
        {member.person && <span data-user-content>{label(member.person)}</span>}
      </div>
    </div>
  )
  return (
    <FocusPanel
      key={problem ? 'error' : created ? 'issued' : adding ? 'add' : step + method}
      title={title}
      pending={busy}
      back={problem || (step !== 'share' && !selfOnly) || newSlot ? back : undefined}
      close={quit}
    >
      <div className="pt-share pg-share-choice">
        {problem ? (
          <p role="alert" className="form-error">
            {tr.message(problem)}
          </p>
        ) : !access ? (
          <p className="pt-hint" role="status">
            {tr('Đang tải quyền truy cập…')}
          </p>
        ) : created ? (
          <div className="pg-issued">
            <strong data-user-content>{board.plan.project.name}</strong>
            <p className="pt-hint" role="status">
              {address ? (
                <span data-user-content>{address}</span>
              ) : (
                tr('Liên kết chỉ dùng được một lần.')
              )}{' '}
              · {expiration(created.expiresAt)}
            </p>
            <ShareCode
              key={created.id}
              project={board.plan.project.name}
              ticket={{ kind: 'join', code: created.code }}
              name={tr.message(roleText[role])}
              person={label(person)}
            />
            <details className="pg-raw">
              <summary>{tr('Xem mã mời')}</summary>
              <label className="field">
                <span className="sr-only">{tr('Mã mời dự án')}</span>
                <textarea
                  data-user-content
                  rows={2}
                  readOnly
                  autoComplete="off"
                  value={created.code}
                  onFocus={(e) => e.target.select()}
                />
              </label>
            </details>
            <div className="pg-card-foot">
              <button className="pt-link" type="button" disabled={busy} onClick={back}>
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
        ) : adding ? (
          <AddPerson
            board={board}
            locked={!ready}
            setBusy={setBusy}
            save={save}
            pairing={assigning}
            created={(id) => {
              if (assigning) setTarget(id)
              else setPerson(id)
              setNewSlot(false)
            }}
          />
        ) : step === 'share' ? (
          <>
            <strong data-user-content>{board.plan.project.name}</strong>
            {board.archived ? (
              <p className="pt-hint">{tr('Khôi phục dự án để mời thêm người.')}</p>
            ) : (
              <div className="pg-account-menu">
                <Row
                  icon={QrCode}
                  label={tr('Mời qua liên kết hoặc QR')}
                  restore={focus === 'link'}
                  action={() => start('link')}
                />
                <Row
                  icon={MailPlus}
                  label={methods.email}
                  restore={focus === 'email'}
                  action={() => start('email')}
                />
                <Row
                  icon={UserRoundCheck}
                  label={tr('Mời người đã kết nối')}
                  restore={focus === 'people'}
                  action={() => start('people')}
                />
              </div>
            )}
            <div className="pg-account-menu">
              <Row
                icon={UsersRound}
                label={tr('Người có quyền')}
                restore={focus === 'members'}
                value={seats ? `${members.length} / ${seats}` : String(members.length)}
                action={() => open('members')}
              />
              {!!waiting.length && (
                <Row
                  icon={KeyRound}
                  label={tr('Lời mời đang chờ')}
                  restore={focus === 'pending'}
                  value={String(waiting.length)}
                  action={() => open('pending')}
                />
              )}
              {report && !board.archived && (
                <Row icon={FileText} label={tr('Chia sẻ báo cáo')} action={report} />
              )}
            </div>
          </>
        ) : step === 'invite' ? (
          method === 'people' && !people?.length ? (
            <div className="form-stack">
              <p className="pt-hint">
                {contactError
                  ? tr.message(contactError)
                  : people
                    ? tr('Kết nối với ai đó trong Tài khoản hoặc mời họ qua email.')
                    : tr('Đang tải…')}
              </p>
              {people && (
                <button className="pt-quiet" type="button" onClick={() => start('email')}>
                  {methods.email}
                </button>
              )}
            </div>
          ) : (
            <form
              className="form-stack pg-issue"
              onSubmit={(e) => {
                e.preventDefault()
                if (pendingRole(person)) moreAbout('replace')
                else issue()
              }}
            >
              <strong data-user-content>{board.plan.project.name}</strong>
              <fieldset className="form-stack" disabled={busy}>
                {method === 'email' ? (
                  <label className="field">
                    {tr('Email')}
                    <input
                      type="email"
                      data-start-focus
                      autoComplete="off"
                      placeholder="an@example.com"
                      required
                      maxLength={254}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                  </label>
                ) : method === 'people' ? (
                  <label className="field">
                    {tr('Người nhận')}
                    <select required value={contact} onChange={(e) => setContact(e.target.value)}>
                      <option value="">{tr('Chọn người')}</option>
                      {people?.map((c) => (
                        <option key={c.id} value={c.id} data-user-content>
                          {c.name === 'Member' ? tr('Thành viên') : c.name}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : null}
                <div className="field">
                  <div className="pg-permission-title">
                    <label htmlFor="pg-invite-role">{tr('Quyền')}</label>
                    <button
                      type="button"
                      className="pt-ghost"
                      aria-label={tr('Quyền của người nhận')}
                      title={tr('Quyền của người nhận')}
                      onClick={() => moreAbout('access')}
                    >
                      <CircleHelp size={15} />
                    </button>
                  </div>
                  <select
                    id="pg-invite-role"
                    aria-label={tr('Quyền')}
                    value={role}
                    onChange={(e) => {
                      setRole(e.target.value as typeof role)
                      setMessage('')
                    }}
                  >
                    <option value="viewer">{tr('Chỉ xem')}</option>
                    <option value="contributor" disabled={!available.length && !canAdd}>
                      {tr('Cập nhật việc được giao')}
                    </option>
                    <option value="editor">{tr('Sửa toàn bộ kế hoạch')}</option>
                  </select>
                </div>
                {available.length > 0 ? (
                  selection(person, setPerson)
                ) : role === 'contributor' && canAdd ? (
                  <button className="pt-quiet" type="button" onClick={() => setNewSlot(true)}>
                    {tr('Thêm tên vào bảng')}
                  </button>
                ) : null}
                <p className="pt-hint pg-delivery">
                  {method === 'link'
                    ? tr('Chỉ người đầu tiên nhận lời mới vào nhóm. Gửi riêng, hạn 48 giờ.')
                    : tr('Chỉ tài khoản này nhận thông báo. Hạn 48 giờ.')}
                </p>
                <button
                  className="primary-action"
                  type="submit"
                  disabled={
                    !ready || !validPerson || (method === 'people' && !contact) || board.archived
                  }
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
              </fieldset>
            </form>
          )
        ) : step === 'seats' ? (
          <p className="pt-hint">
            {seats && members.length > seats
              ? tr('Đã vượt hạn mức của gói này. Dự án và quyền hiện có vẫn được giữ nguyên.')
              : access.groupElsewhere
                ? tr('Một dự án khác đang dùng suất nhóm 4 người.')
                : access.regularSeats && members.length > access.regularSeats
                  ? tr(
                      'Khi nhóm này còn 2 người hoặc bạn lưu trữ dự án, một dự án khác có thể có 4 người.',
                    )
                  : tr('Suất nhóm 4 người tự áp dụng khi người thứ ba tham gia.')}
          </p>
        ) : step === 'members' ? (
          <>
            <div className="pg-share-info">
              <strong data-user-content>{board.plan.project.name}</strong>
              {seats && (
                <button
                  className="pt-link"
                  type="button"
                  data-start-focus={focus === 'seats' || undefined}
                  onClick={() => open('seats')}
                >
                  {members.length} / {seats}
                  <CircleHelp size={16} />
                </button>
              )}
            </div>
            <div className="pg-share-list">
              {pages[page]?.rows.map((m) => (
                <button
                  key={m.userId}
                  data-start-focus={(focus === 'member' && m.userId === pairing) || undefined}
                  className="pt-person-row"
                  type="button"
                  onClick={() => {
                    setPairing(m.userId)
                    open('member')
                  }}
                >
                  <span className="pt-avatar" data-user-content>
                    {initials(
                      m.userId === self && cloud.info?.displayName
                        ? cloud.info.displayName
                        : memberName(m),
                    )}
                  </span>
                  <div>
                    <strong data-user-content={m.userId !== self || undefined}>
                      {memberName(m)}
                    </strong>
                    <span>
                      {tr.message(roleText[m.role])}
                      {m.person && <span data-user-content> · {label(m.person)}</span>}
                    </span>
                    {waiting.some((i) => i.pairUser === m.userId) && (
                      <small>{tr('Đang chờ ghép')}</small>
                    )}
                  </div>
                  <ChevronRight size={16} />
                </button>
              ))}
            </div>
            <PageTurn pages={pages} index={page} total={members.length} move={setAnchor} />
          </>
        ) : step === 'pending' ? (
          <>
            <div className="pg-share-list">
              {pendingPages[pendingPage]?.rows.map((i) => (
                <div key={i.id} className="pt-person-row">
                  <div>
                    <strong>
                      {i.linkOnly ? methods.link : <span data-user-content>{i.recipient}</span>}
                      {i.pairUser ? ' ' + tr('· Ghép vai trò') : ''}
                    </strong>
                    <span>
                      {tr.message(roleText[i.role])}
                      {i.person && <span data-user-content> · {label(i.person)}</span>}
                    </span>
                    <small>{expiration(i.expiresAt)}</small>
                  </div>
                  <button
                    className="pt-link"
                    type="button"
                    disabled={busy}
                    onClick={() => void change('revoke', { invitation: i.id })}
                  >
                    {i.pairUser || i.direct ? tr('Rút lời mời') : tr('Hủy mã')}
                  </button>
                </div>
              ))}
            </div>
            <PageTurn
              pages={pendingPages}
              index={pendingPage}
              total={waiting.length}
              move={setAnchor}
            />
          </>
        ) : member ? (
          <>
            {memberSummary}
            {step === 'member' ? (
              <div className="pg-account-menu">
                {member.person ? (
                  <Row
                    icon={Link2Off}
                    label={tr('Bỏ ghép')}
                    restore={focus === 'unpair'}
                    action={() => open('unpair')}
                  />
                ) : (
                  !board.archived &&
                  (linked ? (
                    <p className="pt-hint">
                      {tr('Đang chờ ghép')} <span data-user-content>{label(linked.person)}</span>
                    </p>
                  ) : (
                    (available.length > 0 || canAdd) && (
                      <Row
                        icon={Link2}
                        label={tr('Ghép vai trò')}
                        restore={focus === 'link'}
                        action={() => open('link')}
                      />
                    )
                  ))
                )}
                {member.role !== 'owner' && (
                  <Row
                    icon={UserRoundMinus}
                    label={tr('Gỡ quyền')}
                    restore={focus === 'remove'}
                    action={() => open('remove')}
                  />
                )}
              </div>
            ) : step === 'remove' || step === 'unpair' ? (
              <>
                <p>
                  {step === 'remove'
                    ? tr('Gỡ quyền truy cập của {0}?', memberName(member))
                    : member.role === 'contributor'
                      ? tr('Sau khi bỏ ghép, tài khoản này chỉ còn quyền xem.')
                      : tr('Quyền trên bảng vẫn giữ nguyên.')}{' '}
                  {tr('Các việc đã giao sẽ được giữ lại.')}
                </p>
                <div className="pt-actions">
                  <button type="button" className="pt-quiet" disabled={busy} onClick={back}>
                    {tr('Hủy')}
                  </button>
                  <button
                    type="button"
                    className="pt-quiet pt-remove"
                    disabled={busy}
                    onClick={() => void change(step, { userId: pairing })}
                  >
                    {step === 'remove' ? tr('Xác nhận gỡ') : tr('Bỏ ghép')}
                  </button>
                </div>
              </>
            ) : available.length > 0 ? (
              <>
                <p className="pt-hint">
                  {tr('Ghép tên với tài khoản. Lịch sử vẫn ghi người đã cập nhật.')}
                </p>
                {selection(target, setTarget)}
                <button
                  type="button"
                  className="primary-action"
                  disabled={!available.some((p) => p.id === target) || !ready}
                  onClick={() => (pendingRole(target) ? moreAbout('replace') : pair())}
                >
                  {member.userId === self ? tr('Ghép với tôi') : tr('Mời nhận vai trò')}
                </button>
              </>
            ) : (
              <small>
                {tr('Trên bảng đã có 200 người. Gỡ bớt một tên chưa dùng để thêm người mới.')}
              </small>
            )}
          </>
        ) : null}
        {message && !problem && (
          <p role="status" className="microcopy">
            {tr.message(message)}
          </p>
        )}
        {more === 'access' && (
          <FocusPanel
            title={tr('Quyền của người nhận')}
            back={() => moreAbout(undefined)}
            close={quit}
          >
            <div className="form-stack">
              <strong>{tr.message(roleText[role])}</strong>
              <p className="pt-hint">
                {role === 'editor'
                  ? tr('Có thể sửa cả kế hoạch. Chỉ chủ dự án được cấp quyền.')
                  : role === 'contributor'
                    ? tr('Chỉ cập nhật tiến độ việc được giao.')
                    : tr('Đọc công việc và xem tiến độ. Không thể sửa bảng.')}
              </p>
              {method === 'link' && (
                <p className="pt-hint">{tr('Mời qua email để chỉ người bạn chọn dùng được mã.')}</p>
              )}
            </div>
          </FocusPanel>
        )}
        {more === 'replace' && (
          <FocusPanel
            title={tr('Lời mời đang chờ')}
            back={() => moreAbout(undefined)}
            close={() => moreAbout(undefined)}
          >
            <div className="form-stack">
              <strong data-user-content>{label(assigning ? target : person)}</strong>
              <p>{tr('Ghép người này sẽ hủy lời mời cũ cho cùng vai trò.')}</p>
              <div className="pt-actions">
                <button className="pt-quiet" type="button" onClick={() => moreAbout(undefined)}>
                  {tr('Hủy')}
                </button>
                <button
                  className="primary-action"
                  type="button"
                  disabled={!ready}
                  onClick={() => {
                    moreAbout(undefined)
                    if (assigning) pair()
                    else issue()
                  }}
                >
                  {tr('Tiếp tục')}
                </button>
              </div>
            </div>
          </FocusPanel>
        )}
      </div>
    </FocusPanel>
  )
}
