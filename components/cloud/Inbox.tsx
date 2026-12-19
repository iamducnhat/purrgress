import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ArrowUpRight,
  Archive,
  Bell,
  BellRing,
  Check,
  CheckCheck,
  CircleCheck,
  CircleDot,
  Flag,
  FolderOpen,
  Link2,
  Link2Off,
  Mail,
  MailX,
  NotebookPen,
  RefreshCw,
  RotateCcw,
  Users,
  UserRoundPlus,
} from 'lucide-react'
import {
  rpc,
  roleText,
  cloudMessage,
  fetchBoard,
  type InboxData,
  type Activity,
  type InboxInvitation,
} from '@/lib/cloud/client'
import type { Cloud } from '@/lib/cloud/use-cloud'
import BoardDialog from '../board/BoardDialog'
import { SheetHeader } from '../board/ProjectInfo'

const icons = {
  joined: Users,
  paired: Link2,
  declined: MailX,
  unpaired: Link2Off,
  assigned: UserRoundPlus,
  ready: CircleDot,
  updated: NotebookPen,
  progress: CircleDot,
  completed: CircleCheck,
  reopened: RotateCcw,
  archived: Archive,
  restored: FolderOpen,
  milestone: Flag,
}
const describe = (e: Activity) => {
  const who = e.author ?? 'Thành viên'
  const actions = {
    joined: who + ' đã tham gia dự án',
    paired: who + ' đã nhận vai trò',
    unpaired: who + ' đã gỡ liên kết',
    declined: 'Lời mời đã bị từ chối',
    assigned: who + ' đã giao việc cho bạn',
    ready: 'Bạn có thể bắt đầu việc này',
    updated: who + ' đã chỉnh sửa kế hoạch',
    progress: who + ' đã cập nhật tiến độ',
    completed: who + ' đã hoàn tất công việc',
    reopened: who + ' đã mở lại công việc',
    archived: who + ' đã lưu trữ dự án',
    restored: who + ' đã khôi phục dự án',
    milestone: 'Đã đạt mốc bàn giao',
  }
  return actions[e.kind]
}
function date(iso: string) {
  return new Date(iso).toLocaleString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
}

type Props = {
  cloud: Cloud
  canEnter: boolean
  enter: (id: string, taskId?: string) => Promise<string | null>
}
export default function Inbox({ cloud, canEnter, enter }: Props) {
  const [opened, setOpened] = useState(false)
  const [feed, setFeed] = useState<InboxData | null>(null)
  const [notice, setNotice] = useState<{ text: string; id?: string } | null>(null)
  const [issue, setIssue] = useState('')
  const [pending, setPending] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [unreadOnly, setUnreadOnly] = useState(false)
  const [declining, setDeclining] = useState('')
  const lastRequest = useRef(0)
  const alive = useRef(true)
  const writing = useRef(false)
  const fetching = useRef(false)
  const [cursor, setCursor] = useState<{ beforeAt: string; beforeId: string } | null>(null)
  const view = useRef<HTMLDivElement>(null)
  function firstPage(unread: boolean) {
    setCursor(null)
    setUnreadOnly(unread)
    view.current?.scrollIntoView({ block: 'start' })
  }
  function older() {
    const last = feed?.events.at(-1)
    if (!last) return
    setCursor({ beforeAt: last.at, beforeId: last.id })
    setFeed((old) => (old ? { ...old, events: [], more: false } : old))
    view.current?.scrollIntoView({ block: 'start' })
  }
  const cancel = useCallback(() => {
    alive.current = false
    lastRequest.current++
    fetching.current = false
  }, [])
  const active = cloud.current?.id
  const account = cloud.account?.id
  const locked = pending || cloud.busy
  const total = feed ? feed.unread + feed.invitations.length : 0
  const load = useCallback(
    async (force = false) => {
      if (
        !alive.current ||
        !account ||
        (!force && (fetching.current || writing.current || document.hidden))
      )
        return
      const request = ++lastRequest.current
      fetching.current = true
      setRefreshing(true)
      try {
        const data = await rpc<InboxData>('inbox', { ...cursor, unreadOnly })
        if (request === lastRequest.current) {
          setFeed(data)
          setIssue('')
        }
      } catch (err) {
        if (request === lastRequest.current) setIssue(cloudMessage(err))
      } finally {
        if (request === lastRequest.current) {
          fetching.current = false
          setRefreshing(false)
        }
      }
    },
    [account, cursor, unreadOnly],
  )
  useEffect(() => {
    alive.current = true
    const sync = () => void load()
    const start = window.setTimeout(sync, 0)
    const timer = window.setInterval(sync, 25000)
    window.addEventListener('focus', sync)
    document.addEventListener('visibilitychange', sync)
    window.addEventListener('online', sync)
    return () => {
      cancel()
      window.clearTimeout(start)
      window.clearInterval(timer)
      window.removeEventListener('focus', sync)
      document.removeEventListener('visibilitychange', sync)
      window.removeEventListener('online', sync)
    }
  }, [load, active, cancel])
  async function action(work: () => Promise<void>) {
    if (writing.current || locked) return
    writing.current = true
    setPending(true)
    setIssue('')
    lastRequest.current++
    fetching.current = false
    setRefreshing(false)
    try {
      await work()
    } catch (err) {
      await load(true)
      if (alive.current) setIssue(cloudMessage(err))
    } finally {
      writing.current = false
      setPending(false)
    }
  }
  function answer(inv: InboxInvitation, accept: boolean) {
    void action(async () => {
      setNotice(null)
      setDeclining('')
      if (accept) {
        const board = await fetchBoard('accept', { invitation: inv.id })
        if (!alive.current) return
        if (account) cloud.updateLink(board.id, account, board.person)
        setNotice({
          text: inv.person
            ? 'Đã ghép với ' + inv.person + ' trong “' + inv.project + '”.'
            : 'Đã tham gia “' + inv.project + '”.',
          id: board.id,
        })
        void cloud.refresh()
      } else {
        await rpc('decline', { invitation: inv.id })
        setNotice({ text: 'Đã từ chối lời mời từ “' + inv.project + '”.' })
      }
      setFeed((old) =>
        old ? { ...old, invitations: old.invitations.filter((i) => i.id !== inv.id) } : old,
      )
      await load(true)
    })
  }
  async function mark(event?: string) {
    if (!feed) return
    const next = await rpc<InboxData>('read_activity', {
      ...(event ? { event } : { through: feed.through }),
      ...cursor,
      unreadOnly,
    })
    setFeed(next)
  }
  function jump(id: string, taskId?: string, event?: string) {
    void action(async () => {
      if (event) await mark(event)
      if (!alive.current || !canEnter) return
      const error = await enter(id, taskId)
      if (error) setIssue(error)
      else {
        setOpened(false)
        firstPage(false)
      }
    })
  }
  function close() {
    if (!locked) {
      setOpened(false)
      firstPage(false)
    }
  }
  const events = (feed?.events ?? []).filter((e) => !unreadOnly || !e.read)
  return (
    <>
      <button
        type="button"
        className="pt-bell"
        aria-haspopup="dialog"
        aria-expanded={opened}
        aria-label={total ? 'Thông báo, ' + total + ' mục cần xem' : 'Thông báo'}
        title={total ? total + ' mục cần xem' : 'Thông báo'}
        onClick={() => {
          setOpened(true)
          setNotice(null)
          setDeclining('')
          firstPage(false)
          void load(true)
        }}
      >
        {total ? <BellRing size={18} /> : <Bell size={18} />}
        {total > 0 && <span aria-hidden="true">{total > 99 ? '99+' : total}</span>}
      </button>
      {opened && (
        <BoardDialog title="Thông báo" sheet onClose={close}>
          <SheetHeader name="Thông báo" icon={Bell} close={close} pending={locked} />
          <div className="pt-inbox" ref={view}>
            <div className="pt-inbox-tools">
              <button
                type="button"
                disabled={locked}
                aria-pressed={!unreadOnly}
                onClick={() => firstPage(false)}
              >
                Tất cả
              </button>
              <button
                type="button"
                disabled={locked}
                aria-pressed={unreadOnly}
                onClick={() => firstPage(true)}
              >
                Chưa đọc {total || ''}
              </button>
              <button
                className="pt-ghost"
                type="button"
                title="Tải lại thông báo"
                aria-label="Tải lại thông báo"
                disabled={locked || refreshing}
                onClick={() => void load(true)}
              >
                <RefreshCw size={15} />
              </button>
            </div>
            {cursor && (
              <button
                type="button"
                className="pt-link"
                disabled={locked}
                onClick={() => firstPage(unreadOnly)}
              >
                Về hoạt động mới nhất
              </button>
            )}
            {refreshing && feed && !events.length && (
              <p role="status" className="pt-hint">
                Đang tải thông báo…
              </p>
            )}
            {issue && (
              <p role="alert" className="form-error">
                {issue}
              </p>
            )}
            {notice && (
              <div className="pt-inbox-receipt" role="status">
                <Check size={16} />
                <span>{notice.text}</span>
                {notice.id && canEnter && (
                  <button
                    type="button"
                    className="pt-link"
                    disabled={locked}
                    onClick={() => jump(notice.id!)}
                  >
                    Mở dự án
                    <ArrowUpRight size={14} />
                  </button>
                )}
              </div>
            )}
            {!feed && !issue && (
              <p role="status" className="pt-hint">
                Đang tải thông báo…
              </p>
            )}
            {!cursor && (feed?.invitations.length ?? 0) > 0 && (
              <section className="pt-invites">
                <h3>
                  Lời mời <small>{feed?.invitations.length}</small>
                </h3>
                {feed?.invitations.map((inv) => (
                  <article key={inv.id}>
                    <div className="pt-invite-source">
                      <Mail size={16} />
                      {inv.sender} {inv.pair ? 'mời bạn nhận vai trò' : 'mời bạn tham gia'}
                    </div>
                    <h4>{inv.project}</h4>
                    {inv.person && (
                      <p>
                        <Link2 size={15} /> {inv.person}
                        {inv.title && ' · ' + inv.title}
                      </p>
                    )}
                    <p>Quyền trên bảng · {roleText[inv.role]}</p>
                    {inv.role === 'contributor' && (
                      <p>
                        Bạn chỉ có thể cập nhật tiến độ những việc giao cho {inv.person}, kể cả việc
                        con.
                      </p>
                    )}
                    {inv.person && inv.role === 'viewer' && (
                      <p>
                        Bạn sẽ nhận thông báo khi có việc giao cho {inv.person}. Bạn chỉ có quyền xem.
                      </p>
                    )}
                    <small>
                      Hết hạn <time dateTime={inv.expiresAt}>{date(inv.expiresAt)}</time>
                    </small>
                    {declining === inv.id ? (
                      <div className="pt-invite-actions">
                        <button
                          type="button"
                          className="pt-quiet"
                          disabled={locked}
                          onClick={() => setDeclining('')}
                        >
                          Quay lại
                        </button>
                        <button
                          type="button"
                          className="pt-quiet pt-remove"
                          disabled={locked}
                          onClick={() => answer(inv, false)}
                        >
                          Xác nhận từ chối
                        </button>
                      </div>
                    ) : (
                      <div className="pt-invite-actions">
                        <button
                          className="primary-action"
                          type="button"
                          disabled={locked}
                          onClick={() => answer(inv, true)}
                        >
                          <Check size={15} />
                          {inv.person ? 'Nhận vai trò' : 'Tham gia'}
                        </button>
                        <button
                          type="button"
                          className="pt-quiet"
                          disabled={locked}
                          onClick={() => setDeclining(inv.id)}
                        >
                          Từ chối
                        </button>
                      </div>
                    )}
                  </article>
                ))}
              </section>
            )}
            {feed && (events.length > 0 || feed.unread > 0) && (
              <section className="pt-activity">
                <div className="pt-feed-head">
                  <h3>Hoạt động</h3>
                  {feed.unread > 0 && (
                    <button
                      type="button"
                      className="pt-link"
                      disabled={locked}
                      onClick={() => void action(() => mark())}
                    >
                      <CheckCheck size={15} />
                      Đọc tất cả
                    </button>
                  )}
                </div>
                {!canEnter && (
                  <p className="pt-hint">
                    Bạn có thể đánh dấu đã đọc ngay bây giờ. Soạn xong dự án này, bạn sẽ mở được bảng
                    khác.
                  </p>
                )}
                {events.map((e) => {
                  const Icon = icons[e.kind] ?? Bell
                  return (
                    <article className="pt-event" key={e.id} data-read={e.read}>
                      <button
                        type="button"
                        className="pt-open-event"
                        disabled={locked || !canEnter}
                        onClick={() =>
                          jump(e.projectId, e.taskId ?? undefined, e.read ? undefined : e.id)
                        }
                      >
                        <span className="pt-event-icon">
                          <Icon size={17} />
                        </span>
                        <span>
                          <strong>{describe(e)}</strong>
                          {e.subject && <span>{e.subject}</span>}
                          {e.detail && <span>{e.detail}</span>}
                          <small>
                            {e.project} · <time dateTime={e.at}>{date(e.at)}</time>
                          </small>
                        </span>
                      </button>
                      {!e.read && (
                        <button
                          type="button"
                          className="pt-event-unread"
                          title="Đánh dấu đã đọc"
                          aria-label={'Đánh dấu đã đọc · ' + (e.subject || e.project)}
                          disabled={locked}
                          onClick={() => void action(() => mark(e.id))}
                        >
                          <Check size={14} />
                        </button>
                      )}
                    </article>
                  )
                })}
              </section>
            )}
            {feed?.more && (
              <button
                type="button"
                className="pt-quiet"
                disabled={locked || refreshing}
                onClick={older}
              >
                Hoạt động cũ hơn
              </button>
            )}
            {cursor && !refreshing && !events.length && (
              <p className="pt-hint">Đã hết hoạt động trên trang này.</p>
            )}
            {!cursor &&
              feed &&
              !issue &&
              !refreshing &&
              !feed.invitations.length &&
              !events.length &&
              !(unreadOnly && feed.unread > 0) && (
                <div className="pt-inbox-empty">
                  <Bell size={23} />
                  <h3>{unreadOnly ? 'Bạn đã đọc hết' : 'Chưa có thông báo'}</h3>
                  {!unreadOnly && (
                    <p>
                      Khi có lời mời, việc mới hoặc thay đổi trong dự án bạn quản lý, bạn sẽ thấy ở đây.
                    </p>
                  )}
                </div>
              )}
          </div>
        </BoardDialog>
      )}
    </>
  )
}
