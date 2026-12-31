import { useLayoutEffect, useRef, useState } from 'react'
import { eventTime, eventOffset } from '@/lib/calendar-format'
import { Check, ChevronDown, ExternalLink, MessageCircleQuestion, ShieldCheck } from 'lucide-react'
import { useLanguage } from '../Language'
import type { Translator } from '@/lib/i18n'
import {
  eligible,
  independentChecks,
  evidenceURL,
  strength,
  type Receipt,
  type Evidence,
  type Persona,
  type WorkKind,
} from '@/lib/evidence'
import { ProofFields } from './Entry'

export const eventNames = {
  created: 'Đã tạo',
  removed: 'Đã xóa',
  assigned: 'Đổi người phụ trách',
  edited: 'Đã sửa',
  completed: 'Đã xong',
  started: 'Đã bắt đầu',
  progress: 'Cập nhật tiến độ',
  reopened: 'Mở lại',
} as const satisfies Record<WorkKind, string>
export function actorName(actor: Persona, t: Translator) {
  return actor.label || actor.name || t('Thành viên')
}
export function PeerStrength({ item }: { item: Receipt }) {
  const t = useLanguage()
  const { state, confirmations, questions } = strength(item)
  const text =
    state === 'disputed'
      ? [
          t('{0} người muốn làm rõ', questions),
          ...(confirmations ? [t('{0} người xác nhận', confirmations)] : []),
        ].join(' · ')
      : state === 'confirmed'
        ? t('{0} người xác nhận', confirmations)
        : state === 'waiting'
          ? t('Chờ đồng đội')
          : t('Chưa có minh chứng')
  return (
    <span data-state={state} className="pg-strength">
      <span aria-hidden>
        {[1, 2, 3].map((n) => (
          <i key={n} data-on={n <= confirmations} />
        ))}
      </span>
      {text}
    </span>
  )
}
type Actions = {
  me: Persona
  pending: boolean
  retry?: () => void
  recordDraft: (revision: number, changed: boolean) => void
  leave: (next: () => void, revision: number) => void
  submit: (value: Evidence) => Promise<boolean>
  check: (decision: 'confirm' | 'question', reason: string) => Promise<boolean>
}
export function ReceiptCard({
  item,
  actions,
  masked = false,
  open,
  timeZone,
  linkable,
}: {
  item: Receipt
  timeZone: string
  linkable?: (id: string) => boolean
  actions?: Actions
  masked?: boolean
  open?: (id: string) => void
}) {
  const t = useLanguage()
  const [action, editAction] = useState<'submit' | 'confirm' | 'question'>()
  const [seen, read] = useState('')
  const [reason, change] = useState('')
  const row = useRef<HTMLElement>(null)
  const editing = useRef<typeof action>(undefined)
  const record = actions?.recordDraft
  useLayoutEffect(() => {
    if (!record) return
    const previous = editing.current
    editing.current = action
    if (action) row.current?.querySelector('textarea')?.focus()
    else if (previous)
      row.current?.querySelector<HTMLButtonElement>(`[data-edit="${previous}"]`)?.focus()
    return () => record(item.revision, false)
  }, [action, item.revision, record])
  const edit = (dirty: boolean) => record?.(item.revision, dirty)
  const discard = () => actions?.leave(cancel, item.revision)
  const when = (at: string) => eventTime(at, t.language, timeZone)
  // The first proof may have been sent with the save. A later edit
  // always keeps its own version and time, even within the same minute.
  const sentWithSave =
    item.version === 1 && item.submittedAt && Date.parse(item.at) === Date.parse(item.submittedAt)
  const reviews = independentChecks(item)
  const mine = reviews.find((v) => v.mine)
  const url = !masked && evidenceURL(item.url)
  const pending = !!actions?.pending
  // Keep the text local to this revision. A changed proof or a review from
  // another session needs a fresh decision, never an automatic re-submit.
  const version = item.version + '/' + (mine?.at ?? '')
  const changed = !!action && seen !== version
  function choose(next: typeof action) {
    read(version)
    editAction(next)
  }
  const retry = actions?.retry
  const review = (retry || changed) && (
    <button
      key="review-change"
      type="button"
      className="pt-quiet"
      disabled={pending}
      onClick={(event) => {
        // The next render restores the submit button in the same position.
        // Acknowledging a version change must never send the old draft.
        event.preventDefault()
        if (retry) return retry()
        read(version)
        row.current?.querySelector('textarea')?.focus()
      }}
    >
      {retry ? t('Tải lại') : t('Tiếp tục sửa')}
    </button>
  )
  function cancel() {
    choose(undefined)
    change('')
  }
  const showActor = (p: Persona) => (
    <>
      {actorName(p, t)}
      {p.label && p.name && p.name !== p.label ? ' · ' + p.name : ''}
    </>
  )
  const changes = item.changes.map((line, i) => (
    <div key={i} className="pg-receipt-change">
      <span>{t.message(eventNames[line.kind])}</span>
      {open && line.kind !== 'removed' && (!linkable || linkable(line.task)) ? (
        <button type="button" className="pt-link" onClick={() => open(line.task)}>
          {line.title}
        </button>
      ) : (
        <strong>{line.title}</strong>
      )}
      {typeof line.before === 'number' &&
        typeof line.after === 'number' &&
        line.before !== line.after && (
          <span>
            {line.before}% → {line.after}%
          </span>
        )}
    </div>
  ))
  return (
    <article
      ref={row}
      className="pg-receipt"
      data-revision={item.revision}
      tabIndex={actions ? -1 : undefined}
    >
      <header>
        <div>
          <strong>{showActor(item.actor)}</strong>
          <small>
            <time dateTime={item.at} title={timeZone}>
              {when(item.at)} {eventOffset(item.at, t.language, timeZone)}
            </time>{' '}
            · #{item.revision}
          </small>
        </div>
        {!retry && <PeerStrength item={item} />}
      </header>
      {review && (
        <div className="pg-proof-recheck" role="alert">
          {retry
            ? t('Chưa tải được bản mới. Bạn đang xem bản cũ.')
            : t('Bản này vừa thay đổi. Đọc lại trước khi gửi.')}
          {!action && review}
        </div>
      )}
      {changes[0]}
      {changes.length > 1 && (
        <details>
          <summary>
            {t('Còn {0} việc trong lần lưu này', changes.length - 1)} <ChevronDown size={14} />
          </summary>
          {changes.slice(1)}
        </details>
      )}
      {item.version > 0 && (
        <div className="pg-proof-note">
          {!masked && item.note ? (
            <p>{item.note}</p>
          ) : (
            <small>{t('Nội dung minh chứng đã được ẩn.')}</small>
          )}
          {url && (
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer nofollow ugc"
              referrerPolicy="no-referrer"
            >
              <ExternalLink size={14} />
              {new URL(url).hostname}
            </a>
          )}
          {item.submittedAt && !sentWithSave && (
            <small>
              <time dateTime={item.submittedAt} title={timeZone}>
                {t('Gửi lúc {0}', when(item.submittedAt))}
              </time>
              {item.version > 1 ? ' · ' + t('Bản {0}', item.version) : ''}
            </small>
          )}
        </div>
      )}
      {item.earlierQuestions > 0 && (
        <small>{t('Đã có {0} yêu cầu làm rõ ở các bản cũ.', item.earlierQuestions)}</small>
      )}
      {!retry &&
        reviews.map((check) => (
          <div className="pg-check-line" key={check.actor.key}>
            {check.decision === 'confirm' ? (
              <ShieldCheck size={15} />
            ) : (
              <MessageCircleQuestion size={15} />
            )}
            <span>
              <b>{showActor(check.actor)}</b> ·{' '}
              {check.decision === 'confirm' ? t('Đã xác nhận') : t('Cần làm rõ')}
              <small>
                <time dateTime={check.at} title={timeZone}>
                  {when(check.at)}
                </time>
              </small>
              {!masked && check.reason && <p>{check.reason}</p>}
            </span>
          </div>
        ))}
      {actions && (
        <>
          {!action && !retry && item.mine && (
            <button
              type="button"
              disabled={pending}
              className="pt-link"
              data-edit="submit"
              onClick={() => choose('submit')}
            >
              {item.version ? t('Thay minh chứng') : t('Bổ sung minh chứng')}
            </button>
          )}
          {!action && !retry && eligible(actions.me, item) && (
            <div className="wf-actions">
              {mine?.decision !== 'confirm' && (
                <button
                  type="button"
                  disabled={pending}
                  className="pt-quiet"
                  data-edit="confirm"
                  onClick={() => choose('confirm')}
                >
                  <Check size={15} />
                  {t('Xác nhận')}
                </button>
              )}
              {mine?.decision !== 'question' && (
                <button
                  type="button"
                  disabled={pending}
                  className="pt-link"
                  data-edit="question"
                  onClick={() => choose('question')}
                >
                  {t('Yêu cầu làm rõ')}
                </button>
              )}
            </div>
          )}
          {action === 'submit' && item.version > 0 && (
            <small role="status">
              {t(
                'Khi bạn gửi lại, đồng đội cần xác nhận bản mới. Các liên kết báo cáo sẽ tạm dừng đến khi chủ dự án cập nhật.',
              )}
            </small>
          )}
          {action === 'submit' && (
            <ProofFields
              initial={item.version ? { note: item.note ?? '', url: item.url ?? '' } : undefined}
              busy={pending}
              save={async (proof) => {
                if (await actions.submit(proof)) cancel()
              }}
              cancel={discard}
              onEdit={edit}
              review={review}
              submit={t('Gửi minh chứng')}
            />
          )}
          {(action === 'confirm' || action === 'question') && (
            <form
              className="pg-proof-fields"
              onSubmit={async (e) => {
                e.preventDefault()
                if (pending || review || (action === 'question' && reason.trim().length < 4)) return
                if (await actions.check(action, reason.trim())) cancel()
              }}
            >
              {action === 'question' && (
                <small role="status">
                  {t(
                    'Yêu cầu này sẽ tạm dừng các liên kết báo cáo. Chủ dự án có thể cập nhật để chia sẻ lại.',
                  )}
                </small>
              )}
              <label className="field">
                <span>
                  {action === 'confirm'
                    ? t('Bạn đã xem kết quả và xác nhận phần việc này?')
                    : t('Bạn muốn đồng đội làm rõ điều gì?')}
                </span>
                <textarea
                  rows={2}
                  placeholder={
                    action === 'confirm'
                      ? t('Ghi chú (nếu có)')
                      : t('Ví dụ, mình chưa thấy trang thứ hai.')
                  }
                  maxLength={360}
                  required={action === 'question'}
                  value={reason}
                  onChange={(e) => {
                    change(e.target.value)
                    edit(!!e.target.value)
                  }}
                  disabled={pending}
                />
              </label>
              <div className="pt-actions">
                <button type="button" className="pt-ghost" onClick={discard} disabled={pending}>
                  {t('Hủy')}
                </button>
                {review || (
                  <button
                    type="submit"
                    className="primary-action"
                    disabled={pending || (action === 'question' && reason.trim().length < 4)}
                  >
                    {action === 'confirm' ? t('Tôi đã kiểm tra') : t('Gửi yêu cầu')}
                  </button>
                )}
              </div>
            </form>
          )}
        </>
      )}
    </article>
  )
}
