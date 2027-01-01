import { temporaryTab } from '@/lib/browser-storage'
import { TemporaryOption } from './TemporarySession'
import { useId, useRef, useState } from 'react'
import {
  ArrowRight,
  CircleAlert,
  Cloud,
  Laptop,
  CalendarDays,
  ChevronRight,
  FileUp,
  Link2,
  ShieldCheck,
} from 'lucide-react'
import { useListLinks } from './setup/ListLinks'
import { looksLikePlanJson, quickPlan } from '@/lib/quick-plan'
import type { ProjectPlan } from '@/lib/types'
import FocusPanel, { leavePanel } from './board/FocusPanel'
import { useLanguage } from './Language'
export type QuickInput = { name: string; tasks: string; listOrder?: number[] }
export type StartProps = {
  input: QuickInput
  setInput: (value: QuickInput) => void
  onQuick: (plan: ProjectPlan) => string | null
  account?: {
    id: string
    email: string
    available: boolean
    full: boolean
    create: (plan: ProjectPlan) => Promise<string | null>
  }
  signIn?: () => void
  busy?: boolean
  onCreate?: (name: string, seed?: ProjectPlan, onAccount?: boolean) => void
  onImport?: (onAccount?: boolean) => void
}

export default function QuickStart({
  onQuick,
  account,
  signIn,
  busy = false,
  onCreate,
  onImport,
  input,
  setInput,
}: StartProps) {
  const msg = useLanguage()

  const tr = msg
  const { name, tasks } = input
  const [destination, setDestination] = useState('')
  const online = !!destination && destination === account?.id
  const [error, setError] = useState<{ field?: string; message: string } | null>(null)
  const errorId = useId()
  const placeHint = useId()
  const [panel, open] = useState<'order' | 'place' | 'more'>()
  const close = () => open(undefined)
  const form = useRef<HTMLFormElement>(null)
  const full = online && account.full
  const reviewJson = onImport && looksLikePlanJson(tasks)
  const order = useListLinks(reviewJson ? '' : tasks, tr, !!busy, {
    values: input.listOrder,
    change: (listOrder) => setInput({ ...input, listOrder }),
  })
  function validPlace() {
    if (!destination || online) return true
    setError({ message: tr('Tài khoản đã thay đổi. Hãy chọn lại nơi lưu.') })
    setDestination('')
    return false
  }
  const issue = error && (
    <p id={errorId} className="pg-issue" role="alert">
      <CircleAlert size={15} />
      {error.message}
    </p>
  )
  function change(field: 'name' | 'tasks', value: string) {
    setInput(field === 'tasks' ? { name, tasks: value } : { ...input, name: value })
    if (!error?.field || error.field === field) setError(null)
  }
  return (
    <form
      className="pg-start"
      ref={form}
      onSubmit={async (event) => {
        event.preventDefault()
        if (event.target !== event.currentTarget || panel) return
        if (busy || full || !validPlace()) return
        if (reviewJson) return onImport(online)
        const result = quickPlan(tr.language, name, tasks)
        if ('field' in result) {
          setError(result)
          event.currentTarget.querySelector<HTMLElement>('[name="' + result.field + '"]')?.focus()
          return
        }
        const linked = order.apply(result.plan)
        const message = online ? await account.create(linked) : onQuick(linked)
        if (message) setError({ message })
      }}
    >
      <div className="pg-start-scroll">
        {reviewJson ? (
          <p className="pg-file-note">{msg('Xem trước rồi chọn nơi lưu.')}</p>
        ) : (
          <>
            <div className="pg-field">
              <label>
                <span>{tr('Tên dự án')}</span>
                <input
                  data-start-focus
                  name="name"
                  maxLength={160}
                  placeholder={error?.field === 'name' ? undefined : tr('Sinh nhật của Mơ')}
                  autoComplete="off"
                  readOnly={busy}
                  value={name}
                  onChange={(e) => change('name', e.target.value)}
                  aria-describedby={error?.field === 'name' ? errorId : undefined}
                  aria-invalid={error?.field === 'name'}
                />
              </label>
              {error?.field === 'name' && issue}
            </div>
            <div className="pg-field">
              <label>
                <span>
                  {tr('Việc cần làm')}{' '}
                  {!error && <small>{tr(tasks ? 'Mỗi dòng một việc' : 'Có thể thêm sau')}</small>}
                </span>
                <textarea
                  name="tasks"
                  rows={Math.max(2, tasks.split('\n', 5).length)}
                  placeholder={error ? undefined : tr('Chọn ngày') + '\n' + tr('Mời bạn bè')}
                  readOnly={busy}
                  value={tasks}
                  onChange={(e) => change('tasks', e.target.value)}
                  aria-describedby={error?.field === 'tasks' ? errorId : undefined}
                  aria-invalid={error?.field === 'tasks'}
                />
              </label>
              {error?.field === 'tasks' && issue}
            </div>
          </>
        )}
        {!reviewJson && order.count === 1 && order.field}
        {!reviewJson && (order.count > 1 || onCreate || onImport) && (
          <div className="qs-links">
            {order.count > 1 && (
              <button
                type="button"
                aria-haspopup="dialog"
                className="pt-link"
                onClick={() => open('order')}
              >
                <Link2 size={16} />
                {msg('Xem thứ tự')} · {order.links.length}/{order.count}
              </button>
            )}
            {!reviewJson && (onCreate || onImport) && (
              <button
                type="button"
                aria-haspopup="dialog"
                className="pt-link"
                onClick={() => open('more')}
              >
                <CalendarDays size={16} />
                {msg('Tùy chọn khác')}
                <ChevronRight size={16} />
              </button>
            )}
          </div>
        )}
        {order.field && panel === 'order' && (
          <FocusPanel title={msg('Xem thứ tự')} back={close} close={close}>
            <div className="qs-subform">
              {order.field}
              <button type="button" className="primary-action" onClick={close}>
                {tr('Xong')}
              </button>
            </div>
          </FocusPanel>
        )}
        {account && (
          <div className="pg-create-place">
            <fieldset
              className="pg-save-location"
              aria-label={tr('Nơi lưu')}
              aria-describedby={placeHint}
            >
              <div>
                {[
                  { id: '', name: tr('Trình duyệt này'), Icon: Laptop },
                  { id: account.id, name: tr('Tài khoản của tôi'), Icon: Cloud },
                ].map(({ id, name, Icon }) => (
                  <label key={id}>
                    <input
                      type="radio"
                      name="destination"
                      value={id}
                      checked={id === (online ? account.id : '')}
                      disabled={busy || (!!id && !account.available)}
                      onChange={() => {
                        setDestination(id)
                        setError(null)
                      }}
                    />
                    <Icon size={16} aria-hidden="true" />
                    {name}
                  </label>
                ))}
              </div>
              <small id={placeHint} aria-live="polite" className={full ? 'pg-issue' : undefined}>
                {full ? (
                  tr('Đã đủ dự án. Hãy lưu trên trình duyệt hoặc lưu trữ bớt dự án.')
                ) : online ? (
                  <span data-user-content>{account.email}</span>
                ) : temporaryTab ? (
                  tr('Tab tạm. Tải lại hoặc đóng tab sẽ xóa bản này.')
                ) : (
                  tr('Vẫn ở đây sau khi đăng xuất.')
                )}
              </small>
            </fieldset>
          </div>
        )}
        {panel === 'more' && (
          <FocusPanel title={msg('Tùy chọn khác')} back={close} close={close}>
            <div className="pg-options">
              {onCreate && !reviewJson && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    if (!validPlace()) {
                      close()
                      return
                    }
                    close()
                    if (!tasks.trim()) return onCreate(name.trim(), undefined, online)
                    const result = quickPlan(tr.language, name, tasks)
                    if ('field' in result) {
                      setError(result)
                      form.current
                        ?.querySelector<HTMLElement>('[name="' + result.field + '"]')
                        ?.focus()
                      return
                    }
                    onCreate(name.trim(), order.apply(result.plan), online)
                  }}
                >
                  <CalendarDays size={16} />
                  <span>{tr('Lịch và nhóm')}</span>
                  <ChevronRight size={16} />
                </button>
              )}
              {onImport && !reviewJson && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    leavePanel(close, () => {
                      if (validPlace()) onImport(online)
                    })
                  }
                >
                  <FileUp size={16} />
                  <span>{tr('Nhập kế hoạch')}</span>
                  <ChevronRight size={16} />
                </button>
              )}
            </div>
          </FocusPanel>
        )}
      </div>
      <div className="pg-start-dock">
        {!error?.field && issue}
        <button
          type="submit"
          className="primary-action"
          disabled={busy || full || (online && !account.available)}
        >
          {busy ? tr('Đang lưu…') : reviewJson ? tr('Xem trước dự án') : tr('Tạo')}{' '}
          <ArrowRight size={16} />
        </button>
        {!account && (
          <div className="qs-place">
            {temporaryTab ? (
              <small className="pg-store">
                <ShieldCheck size={16} />
                {msg('Tab tạm. Tải lại hoặc đóng tab sẽ xóa bản này.')}
              </small>
            ) : signIn ? (
              <button
                type="button"
                className="pt-link"
                aria-haspopup="dialog"
                aria-label={tr('Đổi nơi lưu') + ' · ' + tr('Trình duyệt này')}
                disabled={busy}
                onClick={() => open('place')}
              >
                <Laptop size={16} />
                {tr('Trình duyệt này')}
                <ChevronRight size={16} />
              </button>
            ) : (
              <small className="pg-store">
                <Laptop size={15} />
                {tr('Chỉ lưu trên trình duyệt này')}
              </small>
            )}
            <TemporaryOption intent="start" />
          </div>
        )}
        {panel === 'place' && signIn && (
          <FocusPanel title={tr('Nơi lưu')} back={close} close={close}>
            <div className="pg-plan-body">
              <strong>{msg('Chỉ lưu trên trình duyệt này')}</strong>
              <p>{tr('Để chuyển hoặc sao chép dự án, mở Cài đặt dự án rồi chọn Đổi nơi lưu.')}</p>
              <button
                type="button"
                className="primary-action"
                onClick={() => leavePanel(close, signIn)}
              >
                <Cloud size={16} />
                {tr('Đăng nhập để chọn nơi lưu')}
              </button>
            </div>
          </FocusPanel>
        )}
      </div>
    </form>
  )
}
