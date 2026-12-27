import { createContext, useContext, useLayoutEffect, useRef, useState } from 'react'
import { ArrowUpRight, ClipboardCheck, ShieldCheck, Share2 } from 'lucide-react'
import { useLanguage } from '../Language'
import BoardDialog from '../board/BoardDialog'
import type { SharedBoard } from '@/lib/cloud/client'
import type { PlanTask, ProjectPlan } from '@/lib/types'
import { changedTasks, evidenceURL, validNote, type Evidence } from '@/lib/evidence'

type Controls = {
  required: boolean
  manage: boolean
  log: (task?: string) => void
  share: () => void
}
export const ReviewContext = createContext<Controls | null>(null)
export const useReview = () => useContext(ReviewContext)
export function ReviewEntry({ task }: { task?: string }) {
  const review = useReview()
  const t = useLanguage()
  if (!review) return null
  if (task)
    return (
      <button
        className="pt-quiet pg-receipt-link"
        type="button"
        onClick={() => review.log(task)}
        aria-haspopup="dialog"
      >
        <ClipboardCheck size={16} />
        {review.required ? t('Minh chứng bắt buộc') : t('Minh chứng')}
        <ArrowUpRight size={14} />
      </button>
    )
  return (
    <div className="pg-review-row">
      <button
        className="pg-review-log"
        type="button"
        aria-haspopup="dialog"
        onClick={() => review.log()}
      >
        <ShieldCheck size={19} />
        <span>
          <strong>{t('Minh chứng và xác nhận')}</strong>
          <small>
            {review.required
              ? t('Mỗi lần đổi việc đều cần minh chứng.')
              : t('Xem ai cập nhật việc và ai đã xác nhận.')}
          </small>
        </span>
        <ArrowUpRight size={15} />
      </button>
      {review.manage && (
        <button className="pt-quiet" type="button" onClick={review.share} aria-haspopup="dialog">
          <Share2 size={15} />
          {t('Chia sẻ báo cáo')}
        </button>
      )}
    </div>
  )
}
export type AskProof = (
  board: SharedBoard,
  plan: ProjectPlan,
) => Promise<Evidence | undefined | null>
type Request = { items: PlanTask[]; done: (value: Evidence | null) => void; owner: string }
export function useProofRequest(owner: string) {
  const [request, setRequest] = useState<Request>()
  const pending = useRef<Request | undefined>(undefined)
  useLayoutEffect(
    () => () => {
      const active = pending.current
      pending.current = undefined
      active?.done(null)
    },
    [owner],
  )
  const ask: AskProof = async (board, plan) => {
    if (!board.proof?.required) return undefined
    const items = changedTasks(board.plan, plan)
    if (!items.length) return undefined
    if (pending.current) return null
    return new Promise((resolve) => {
      const value = {
        items,
        owner,
        done: (result: Evidence | null) => {
          if (pending.current === value) {
            pending.current = undefined
            setRequest(undefined)
          }
          resolve(result)
        },
      }
      pending.current = value
      setRequest(value)
    })
  }
  return { ask, request: request?.owner === owner ? request : undefined }
}
export function ProofFields({
  initial,
  save,
  cancel,
  busy,
  submit,
}: {
  initial?: Evidence
  save: (proof: Evidence) => void
  cancel: () => void
  busy?: boolean
  submit: string
}) {
  const tr = useLanguage()
  const [note, write] = useState(initial?.note ?? '')
  const [url, paste] = useState(initial?.url ?? '')
  const [checked, check] = useState(false)
  const invalidNote = !validNote(note)
  const invalidURL = !!url.trim() && !evidenceURL(url.trim())
  return (
    <form
      className="pg-proof-fields"
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        if (busy) return
        if (invalidNote || invalidURL) {
          check(true)
          e.currentTarget.querySelector<HTMLElement>(invalidNote ? 'textarea' : 'input')?.focus()
          return
        }
        save({ note: note.trim(), ...(url.trim() && { url: url.trim() }) })
      }}
    >
      <label className="field">
        <span>{tr('Bạn đã làm gì?')}</span>
        <textarea
          data-start-focus
          rows={3}
          required
          value={note}
          maxLength={640}
          disabled={busy}
          aria-invalid={checked && invalidNote}
          placeholder={tr('Mình đã sửa chú thích ảnh 3 và 5 theo góp ý của nhóm.')}
          onChange={(e) => write(e.target.value)}
        />
        {checked && invalidNote && (
          <small className="form-error" role="alert">
            {tr('Mô tả cụ thể hơn, ít nhất 8 ký tự.')}
          </small>
        )}
      </label>
      <label className="field">
        <span>{tr('Liên kết tới kết quả (nếu có)')}</span>
        <input
          type="url"
          inputMode="url"
          value={url}
          maxLength={1000}
          placeholder="https://…"
          autoComplete="off"
          disabled={busy}
          aria-invalid={checked && invalidURL}
          onChange={(e) => paste(e.target.value)}
        />
        {checked && invalidURL && (
          <small className="form-error" role="alert">
            {tr('Dùng đường dẫn https:// tới tài liệu hoặc kết quả.')}
          </small>
        )}
      </label>
      <small>
        {tr(
          'Cả nhóm có thể xem. Chủ dự án có thể đưa minh chứng vào báo cáo đầy đủ. Đừng gửi mật khẩu hay liên kết riêng tư.',
        )}
      </small>
      {initial && <small>{tr('Nếu thay minh chứng, bạn cần đồng đội xác nhận lại.')}</small>}
      <div className="pt-actions">
        <button type="button" className="pt-ghost" onClick={cancel} disabled={busy}>
          {tr('Hủy')}
        </button>
        <button type="submit" className="primary-action" disabled={busy}>
          {submit}
        </button>
      </div>
    </form>
  )
}
export function ProofPrompt({ request }: { request: Request }) {
  const t = useLanguage()
  const title = t('Thêm minh chứng để lưu')
  const cancel = () => request.done(null)
  return (
    <BoardDialog title={title} onClose={cancel}>
      <div className="pg-prompt-proof">
        <h2>{title}</h2>
        <p>
          {request.items.length === 1
            ? request.items[0].title
            : t('Một minh chứng cho {0} việc trong lần lưu này.', request.items.length)}
        </p>
        {request.items.length > 1 && (
          <details>
            <summary>{t('Các việc thay đổi')}</summary>
            <ul>
              {request.items.map((task) => (
                <li key={task.id}>{task.title}</li>
              ))}
            </ul>
          </details>
        )}
        <ProofFields save={request.done} cancel={cancel} submit={t('Lưu và gửi nhóm xác nhận')} />
      </div>
    </BoardDialog>
  )
}
