import { roleText } from '@/lib/cloud/client'
import type { assignmentHistory } from '@/lib/review-history'
import { memberCode } from '@/lib/evidence'
import { corroboration } from '@/lib/evidence'
import { readingPages, atAnchor } from '@/lib/reading-pages'
import { PageTurn } from '../board/PageTurn'
import { useImperativeHandle, type Ref, useLayoutEffect, useRef, useState } from 'react'
import { eventTime, eventOffset } from '@/lib/calendar-format'
import { Check, ChevronDown, ExternalLink, MessageCircleQuestion, ShieldCheck } from 'lucide-react'
import FocusPanel from '../board/FocusPanel'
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
export function receiptAction(line: Receipt['changes'][number], t: Translator) {
  return t.message(eventNames[line.kind])
}
export function actorName(actor: Persona, t: Translator) {
  if (actor.label || actor.name) return actor.label || actor.name!
  const code = memberCode(actor.key)
  const role = t.message(roleText[actor.role] ?? 'Thành viên')
  return code ? role + ' · ' + code : role
}
export function PeerStrength({ item, short }: { item: Receipt; short?: boolean }) {
  const t = useLanguage()
  const { state, confirmations, questions } = strength(item)
  const text =
    state === 'disputed'
      ? short
        ? t('Cần làm rõ') + ' · ' + questions
        : [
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
  problem?: string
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
  assignments,
  focusTask,
  reviewPage,
}: {
  reviewPage?: Ref<{ back: () => boolean }>
  focusTask?: string
  assignments?: ReturnType<typeof assignmentHistory>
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
  const [replacement, prepare] = useState<Evidence>()
  const [revisionList, revise] = useState<boolean>(false)
  const confirmRef = useRef<HTMLTextAreaElement>(null)
  const [reason, change] = useState('')
  const row = useRef<HTMLElement>(null)
  const editing = useRef<typeof action>(undefined)
  const record = actions?.recordDraft
  useLayoutEffect(() => {
    if (!record) return
    const previous = editing.current
    editing.current = action
    if (action) confirmRef.current?.focus()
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
  const [viewers, showReview] = useState(false)
  const [reviewStart, toReview] = useState(0)
  // Show an unresolved question first. The signed order of the record stays intact.
  const current = readingPages(
    reviewPage
      ? [...reviews].sort(
          (a, b) => Number(b.decision === 'question') - Number(a.decision === 'question'),
        )
      : [],
    1,
    () => 1,
  )
  const index = atAnchor(current, reviewStart)
  const toggler = useRef<HTMLButtonElement>(null)
  const canBrowse = !!reviewPage && !actions && reviews.length > 0
  const reading = canBrowse && viewers
  useImperativeHandle(reviewPage, () => ({
    back() {
      if (!reading) return false
      showReview(false)
      toggler.current?.focus()
      return true
    },
  }))
  const mine = reviews.find((v) => v.mine)
  const url = !masked && evidenceURL(item.url)
  const pending = !!actions?.pending
  // Keep the text local to this revision. A changed proof or a review from
  // another session needs a fresh decision, never an automatic re-submit.
  const version = item.version + '/' + (mine?.at ?? '')
  const changed = !!action && seen !== version
  function choose(next: typeof action) {
    prepare(undefined)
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
        prepare(undefined)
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
      <span data-user-content={!!p.name || undefined}>
        {actorName(p, t)}
        {p.label && p.name && p.name !== p.label ? ' · ' + p.name : ''}
      </span>
    </>
  )
  function responsibility(line: Receipt['changes'][number]) {
    const roles = assignments?.(line)
    if (!roles) return
    // No inference from identities or a role's current account link.
    if (line.kind !== 'assigned' && !line.fields?.includes('assigneeIds')) return
    return (
      <small className="pg-work-source">
        {t('Phụ trách khi lưu')} · {roles.roles}
        {roles.by && (
          <>
            {' '}
            ·{' '}
            {t(
              '{0} phân công ở lần lưu #{1}',
              actorName(roles.by.actor, t),
              roles.by.revision,
            ).replace(/ (?=#[0-9]+$)/u, '\u00a0')}
          </>
        )}
      </small>
    )
  }
  // A receipt can cover a batch. Present the requested task first while
  // leaving the receipt and its verification scope intact.
  const ordered = focusTask
    ? [...item.changes].sort((a, b) => Number(b.task === focusTask) - Number(a.task === focusTask))
    : item.changes
  const changes = ordered.map((line, i) => (
    <div key={i} className="pg-receipt-change">
      <span>{receiptAction(line, t)}</span>
      {open && line.kind !== 'removed' && (!linkable || linkable(line.task)) ? (
        <button type="button" className="pt-link" onClick={() => open(line.task)}>
          <span data-user-content>{line.title}</span>
        </button>
      ) : (
        <strong data-user-content>{line.title}</strong>
      )}
      {responsibility(line)}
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
        {!retry &&
          (canBrowse ? (
            <button
              ref={toggler}
              type="button"
              className="pg-see-checks"
              aria-expanded={reading}
              onClick={() => showReview(!reading)}
            >
              <PeerStrength item={item} short />
              <ChevronDown size={15} />
            </button>
          ) : (
            <PeerStrength item={item} />
          ))}
      </header>
      {review && (
        <div className="pg-proof-recheck" role="alert">
          {retry
            ? t('Chưa tải được bản mới. Bạn đang xem bản cũ.')
            : t('Bản này vừa thay đổi. Đọc lại trước khi gửi.')}
          {!action && review}
        </div>
      )}
      {!reading && (
        <>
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
                <p data-user-content>{item.note}</p>
              ) : (
                <small>
                  {reviewPage ? t('Minh chứng đã ẩn') : t('Nội dung minh chứng đã được ẩn.')}
                </small>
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
        </>
      )}
      {!retry &&
        (canBrowse ? (reading ? (current[index]?.rows ?? []) : []) : reviews).map((check) => (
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
              {!masked && check.reason && <p data-user-content>{check.reason}</p>}
            </span>
          </div>
        ))}
      {reading && <PageTurn pages={current} index={index} total={reviews.length} move={toReview} />}
      {actions && (
        <>
          {!action && !retry && item.mine && (
            <button
              type="button"
              disabled={pending}
              className="pt-link"
              data-edit="submit"
              aria-haspopup="dialog"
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
                  aria-haspopup="dialog"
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
                  aria-haspopup="dialog"
                  onClick={() => choose('question')}
                >
                  {t('Yêu cầu làm rõ')}
                </button>
              )}
            </div>
          )}
          {action && (
            <FocusPanel
              title={
                action === 'submit'
                  ? item.version
                    ? t('Thay minh chứng')
                    : t('Minh chứng')
                  : action === 'confirm'
                    ? t('Xác nhận')
                    : t('Yêu cầu làm rõ')
              }
              close={discard}
              back={discard}
            >
              <div className="pg-proof-editor" data-revision={item.revision}>
                <p className="pg-proof-context">
                  <strong data-user-content>{ordered[0]?.title}</strong>
                  {ordered.length > 1 && (
                    <button
                      type="button"
                      aria-haspopup="dialog"
                      className="pt-link"
                      onClick={() => revise(true)}
                    >
                      +{ordered.length - 1}
                    </button>
                  )}
                  <span>#{item.revision}</span>
                </p>
                {revisionList && (
                  <FocusPanel
                    title={t('Các việc thay đổi')}
                    back={() => revise(false)}
                    close={() => revise(false)}
                  >
                    <ul className="pg-proof-list">
                      {ordered.map((line, i) => (
                        <li key={i} data-user-content>
                          {line.title}
                        </li>
                      ))}
                    </ul>
                  </FocusPanel>
                )}
                {actions.problem && !review && (
                  <p role="alert" className="form-error">
                    {actions.problem}
                  </p>
                )}
                {review && (
                  <p role="alert" className="form-error">
                    {retry
                      ? t('Chưa tải được bản mới. Bạn đang xem bản cũ.')
                      : t('Bản này vừa thay đổi. Đọc lại trước khi gửi.')}
                  </p>
                )}
                {action === 'submit' && (
                  <ProofFields
                    initial={
                      item.version ? { note: item.note ?? '', url: item.url ?? '' } : undefined
                    }
                    busy={pending}
                    save={async (proof) => {
                      if (item.version) return prepare(proof)
                      if (await actions.submit(proof)) cancel()
                    }}
                    cancel={discard}
                    onEdit={edit}
                    review={review}
                    submit={item.version ? t('Tiếp tục') : t('Gửi minh chứng')}
                  />
                )}
                {replacement && !review && (
                  <FocusPanel
                    title={t('Thay minh chứng')}
                    back={() => {
                      if (!pending) prepare(undefined)
                    }}
                    close={() => {
                      if (!pending) prepare(undefined)
                    }}
                  >
                    <div className="pg-proof-editor">
                      <p>
                        {t(
                          'Cần đồng đội xác nhận lại. Liên kết báo cáo sẽ tạm dừng đến khi chủ dự án cập nhật.',
                        )}
                      </p>
                      <p data-user-content>{replacement.note}</p>
                      {replacement.url && <small data-user-content>{replacement.url}</small>}
                      {actions.problem && (
                        <p role="alert" className="form-error">
                          {actions.problem}
                        </p>
                      )}
                      <button
                        type="button"
                        className="primary-action"
                        disabled={pending}
                        onClick={async () => {
                          if (!pending && !review && (await actions.submit(replacement))) cancel()
                        }}
                      >
                        {t('Thay minh chứng')}
                      </button>
                    </div>
                  </FocusPanel>
                )}
                {(action === 'confirm' || action === 'question') && (
                  <form
                    className="pg-proof-fields"
                    onSubmit={async (e) => {
                      e.preventDefault()
                      if (pending || review || (action === 'question' && reason.trim().length < 4))
                        return
                      if (await actions.check(action, reason.trim())) cancel()
                    }}
                  >
                    {action === 'question' && (
                      <small role="status">
                        {t('Liên kết báo cáo sẽ tạm dừng đến khi chủ dự án cập nhật.')}
                      </small>
                    )}
                    <label className="field">
                      <span>
                        {action === 'confirm'
                          ? t('Bạn đã xem kết quả và xác nhận phần việc này?')
                          : t('Cần làm rõ điều gì?')}
                      </span>
                      <textarea
                        rows={3}
                        ref={confirmRef}
                        data-start-focus
                        placeholder={
                          action === 'confirm' ? t('Ghi chú (nếu có)') : t('4 ký tự trở lên')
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
                      <button
                        type="button"
                        className="pt-ghost"
                        onClick={discard}
                        disabled={pending}
                      >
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
              </div>
            </FocusPanel>
          )}
        </>
      )}
    </article>
  )
}

export function ReviewTotals({
  entries,
  showSaves,
}: {
  entries: { item: Receipt }[]
  showSaves: boolean
}) {
  const t = useLanguage()
  const saves = corroboration(entries.map((e) => e.item))
  if (!saves.entries || !showSaves) return null
  return (
    <div role="status" className="pg-report-hint pg-report-outputs">
      <span>{t('{0}/{1} lần lưu được xác nhận', saves.confirmed, saves.entries)}</span>
    </div>
  )
}
