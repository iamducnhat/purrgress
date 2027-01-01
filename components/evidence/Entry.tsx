import { createContext, useContext, useLayoutEffect, useRef, useState } from 'react'
import { ArrowUpRight, Link2, ClipboardCheck, ShieldCheck, Share2 } from 'lucide-react'
import { useLanguage } from '../Language'
import BoardDialog, { DiscardChanges } from '../board/BoardDialog'
import { BackButton } from '../Navigation'
import type { SharedBoard } from '@/lib/cloud/client'
import type { PlanTask, ProjectPlan } from '@/lib/types'
import { changedTasks, evidenceURL, validNote, type Evidence } from '@/lib/evidence'

export type EvidenceTarget =
  | { runId: string; entryId: string }
  | { momentId: string }
  | { receiptRevision: number }
export type TeamSnapshot = {
  storage: 'account'
  account?: string
  projectId: string
  boardRevision: number
  proofRevision: number
}
type Controls = {
  required: boolean
  manage: boolean
  log: (task?: string, target?: EvidenceTarget) => void
  share: () => void
}
export const ReviewContext = createContext<Controls | null>(null)
export const useReview = () => useContext(ReviewContext)
export function ReviewEntry({ task, target }: { task?: string; target?: EvidenceTarget }) {
  const review = useReview()
  const t = useLanguage()
  if (!review) return null
  if (task)
    return (
      <button
        className="pt-quiet pg-receipt-link"
        type="button"
        onClick={() => review.log(task, target)}
        aria-haspopup="dialog"
      >
        <ClipboardCheck size={16} />
        {target
          ? t('Ai đã lưu và xác nhận?')
          : review.required
            ? t('Minh chứng bắt buộc')
            : t('Minh chứng')}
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
          <strong>{review.required ? t('Minh chứng bắt buộc') : t('Minh chứng')}</strong>
        </span>
        <ArrowUpRight size={15} />
      </button>
      {review.manage && (
        <button
          className="pt-quiet"
          type="button"
          onClick={review.share}
          aria-haspopup="dialog"
          aria-label={t('Chia sẻ báo cáo')}
        >
          <Share2 size={15} />
          {t('Báo cáo')}
        </button>
      )}
    </div>
  )
}
export type AskProof = (
  board: SharedBoard,
  plan: ProjectPlan,
) => Promise<Evidence | undefined | null>
type Request = {
  draft?: string
  items: PlanTask[]
  done: (value: Evidence | null) => void
  owner: string
}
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
  draft,
  save,
  cancel,
  busy,
  submit,
  review,
  onEdit,
}: {
  onEdit?: (changed: boolean) => void
  draft?: string
  initial?: Evidence
  save: (proof: Evidence) => void
  cancel: () => void
  busy?: boolean
  submit: string
  review?: React.ReactNode
}) {
  const tr = useLanguage()
  const editor = useRef<HTMLTextAreaElement>(null)
  const [note, write] = useState(initial?.note ?? '')
  const [url, paste] = useState(initial?.url ?? '')
  const [checked, check] = useState(false)
  const [link, attach] = useState(!!initial?.url)
  const address = useRef<HTMLInputElement>(null)
  useLayoutEffect(() => {
    onEdit?.(note !== (initial?.note ?? '') || url !== (initial?.url ?? ''))
  }, [note, url, initial?.note, initial?.url, onEdit])
  const invalidNote = !validNote(note)
  const invalidURL = !!url.trim() && !evidenceURL(url.trim())
  return (
    <form
      className="pg-proof-fields"
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        if (busy || review) return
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
          ref={editor}
          data-start-focus
          rows={3}
          required
          value={note}
          maxLength={640}
          disabled={busy}
          aria-invalid={checked && invalidNote}
          placeholder={checked && invalidNote ? undefined : tr('8 ký tự trở lên')}
          onChange={(e) => write(e.target.value)}
        />
        {checked && invalidNote && (
          <small className="form-error" role="alert">
            {tr('Cần 8 ký tự.')}
          </small>
        )}
      </label>
      {draft && !note && (
        <button
          type="button"
          className="pt-link pg-use-note"
          disabled={busy}
          onClick={() => {
            write(draft)
            editor.current?.focus()
          }}
        >
          {tr('Dùng ghi chú vừa viết')}
        </button>
      )}
      {link ? (
        <label className="field">
          <span>{tr('Đường dẫn')}</span>
          <input
            ref={address}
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
              {tr('Dùng liên kết HTTPS.')}
            </small>
          )}
        </label>
      ) : (
        <button
          type="button"
          className="pt-link pg-proof-attach"
          disabled={busy}
          onClick={() => {
            attach(true)
            requestAnimationFrame(() => address.current?.focus())
          }}
        >
          <Link2 size={15} />
          {tr('Thêm đường dẫn')}
        </button>
      )}
      <small>{tr('Nhóm và người đọc báo cáo đầy đủ có thể xem. Bỏ thông tin riêng tư.')}</small>
      <div className="pt-actions">
        <button type="button" className="pt-ghost" onClick={cancel} disabled={busy}>
          {tr('Hủy')}
        </button>
        {review || (
          <button type="submit" className="primary-action" disabled={busy}>
            {submit}
          </button>
        )}
      </div>
    </form>
  )
}
export function ProofPrompt({ request }: { request: Request }) {
  const t = useLanguage()
  const title = t('Minh chứng bắt buộc')
  const [edited, edit] = useState(false)
  const [discard, ask] = useState(false)
  const cancel = () => (edited ? ask(true) : request.done(null))
  return (
    <BoardDialog title={title} onClose={cancel}>
      <div className="pg-prompt-proof">
        <div className="pg-proof-title">
          <BackButton onBack={cancel} />
          <h2>{title}</h2>
        </div>
        <p>
          {request.items.length === 1 ? (
            <span data-user-content>{request.items[0].title}</span>
          ) : (
            t('Một minh chứng cho {0} việc trong lần lưu này.', request.items.length)
          )}
        </p>
        {request.items.length > 1 && (
          <details>
            <summary>{t('Các việc thay đổi')}</summary>
            <ul>
              {request.items.map((task) => (
                <li data-user-content key={task.id}>
                  {task.title}
                </li>
              ))}
            </ul>
          </details>
        )}
        <ProofFields
          draft={request.draft}
          onEdit={edit}
          save={request.done}
          cancel={cancel}
          submit={t('Lưu và gửi')}
        />
        {discard && (
          <DiscardChanges onKeep={() => ask(false)} onDiscard={() => request.done(null)} />
        )}
      </div>
    </BoardDialog>
  )
}
