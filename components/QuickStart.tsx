import { temporaryTab } from '@/lib/browser-storage'
import { TemporaryOption } from './TemporarySession'
import { useId, useState } from 'react'
import {
  ArrowRight,
  CircleAlert,
  Cloud,
  Laptop,
  CalendarDays,
  ChevronRight,
  FileUp,
  ShieldCheck,
} from 'lucide-react'
import { useListLinks } from './setup/ListLinks'
import { looksLikePlanJson, quickPlan } from '@/lib/quick-plan'
import type { ProjectPlan } from '@/lib/types'
import StorageHint from './cloud/StorageHint'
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
  const tr = useLanguage()
  const { name, tasks } = input
  const [destination, setDestination] = useState('')
  const online = !!destination && destination === account?.id
  const [error, setError] = useState<{ field?: string; message: string } | null>(null)
  const errorId = useId()
  const placeHint = useId()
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
      onSubmit={async (event) => {
        event.preventDefault()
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
      <div className="pg-field">
        <label>
          <span>{tr('Tên dự án')}</span>
          <input
            data-start-focus
            name="name"
            maxLength={160}
            placeholder={tr('Sinh nhật của Mơ')}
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
            {tr('Việc cần làm')} <small>{tr('Có thể để trống · Mỗi dòng một việc')}</small>
          </span>
          <textarea
            name="tasks"
            rows={Math.max(2, tasks.split('\n', 5).length)}
            placeholder={tr('Chọn ngày') + '\n' + tr('Mời bạn bè')}
            readOnly={busy}
            value={tasks}
            onChange={(e) => change('tasks', e.target.value)}
            aria-describedby={error?.field === 'tasks' ? errorId : undefined}
            aria-invalid={error?.field === 'tasks'}
          />
        </label>
        {error?.field === 'tasks' && issue}
      </div>
      {order.field}
      {(account || signIn) && (
        <div className="pg-create-place">
          <StorageHint signIn={account ? undefined : signIn} />
          {account && (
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
                {full
                  ? tr(
                      'Đã đủ số dự án trên tài khoản. Hãy lưu trữ bớt dự án hoặc chọn “Trình duyệt này”.',
                    )
                  : online
                    ? tr('Mở trên thiết bị khác bằng tài khoản {0}.', account.email)
                    : temporaryTab ? tr('Tải lại hoặc đóng tab sẽ xóa các bản chỉ lưu ở đây.')
                    : tr('Chỉ mở được trong trình duyệt này, kể cả sau khi đăng xuất.')}
              </small>
            </fieldset>
          )}
        </div>
      )}
      {!error?.field && issue}
      <button
        type="submit"
        className="primary-action"
        disabled={busy || full || (online && !account.available)}
      >
        {busy ? tr('Đang lưu…') : reviewJson ? tr('Xem trước dự án') : tr('Tạo dự án')} <ArrowRight size={17} />
      </button>
      {!account && !temporaryTab && (
        <small className="pg-store">
          <ShieldCheck size={15} />
          {signIn
            ? tr('Không cần đăng nhập để tạo dự án.')
            : tr('Không cần tài khoản. Dự án chỉ lưu trong trình duyệt này.')}
        </small>
      )}
      {!account && <TemporaryOption intent="start" />}
      {(onCreate || onImport) && (
        <div className="pg-options">
          {onCreate && !reviewJson && (
            <button
              type="button"
              disabled={busy}
              onClick={(event) => {
                if (!validPlace()) return
                if (!tasks.trim()) return onCreate(name.trim(), undefined, online)
                const result = quickPlan(tr.language, name, tasks)
                if ('field' in result) {
                  setError(result)
                  event.currentTarget.form
                    ?.querySelector<HTMLElement>('[name="' + result.field + '"]')
                    ?.focus()
                  return
                }
                onCreate(name.trim(), result.plan, online)
              }}
            >
              <CalendarDays size={17} />
              <span>{tr('Lên lịch và phân công')}</span>
              <ChevronRight size={15} />
            </button>
          )}
          {onImport && !reviewJson && (
            <button type="button" disabled={busy} onClick={() => validPlace() && onImport(online)}>
              <FileUp size={17} />
              <span>{tr('Dùng kế hoạch từ AI hoặc tệp JSON')}</span>
              <ChevronRight size={15} />
            </button>
          )}
        </div>
      )}
    </form>
  )
}
