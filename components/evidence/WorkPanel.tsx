import { useState, useEffect, useLayoutEffect, useRef, useCallback } from 'react'
import { ChevronDown, RotateCw, ShieldCheck } from 'lucide-react'
import { useLanguage } from '../Language'
import BoardDialog, { DiscardChanges } from '../board/BoardDialog'
import { SheetHeader } from '../board/ProjectInfo'
import { cloudMessage, rpc, type SharedBoard } from '@/lib/cloud/client'
import type { Policy, Receipt, WorkLog } from '@/lib/evidence'
import { ReceiptCard } from './Receipt'

export default function WorkPanel({
  board,
  task,
  close,
  update,
  share,
}: {
  board: SharedBoard
  task?: string
  close: () => void
  update: (id: string, proof: Policy) => void
  share?: () => void
}) {
  const t = useLanguage()
  const [log, setLog] = useState<WorkLog>()
  const [working, busy] = useState(false)
  const [loading, load] = useState(false)
  const [unavailable, missing] = useState<ReadonlySet<number>>(() => new Set())
  const [problem, warn] = useState('')
  const [filter, setFilter] = useState(task ?? '')
  const [queue, review] = useState(false)
  const [cursor, saveCursor] = useState<number>()
  const [ask, confirm] = useState(false)
  const body = useRef<HTMLDivElement>(null)
  const drafts = useRef(new Set<number>())
  const [leaving, askToLeave] = useState<{ next: () => void; revision?: number } | null>(null)
  const writing = useRef<HTMLElement | null>(null)
  const resume = useRef<HTMLElement | null>(null)
  // The dismissing control can be a filter, a dialog close button or a
  // receipt in a long list. Keep editing returns to the draft itself.
  function keepEditing() {
    const active = writing.current
    const edited = Number(active?.closest<HTMLElement>('[data-revision]')?.dataset.revision)
    const line =
      leaving?.revision ?? (drafts.current.has(edited) ? edited : [...drafts.current].at(-1))
    resume.current =
      (line && line === edited && active && body.current?.contains(active)
        ? active
        : body.current?.querySelector<HTMLElement>(
            line ? `[data-revision="${line}"] textarea` : '.pg-proof-guide input',
          )) ?? null
    askToLeave(null)
  }
  useLayoutEffect(() => {
    if (leaving || !resume.current) return
    const target = resume.current
    resume.current = null
    if (target.isConnected && !target.closest('[inert]')) {
      target.focus({ preventScroll: true })
      target.scrollIntoView({ block: 'nearest' })
    }
  }, [leaving])
  const recordDraft = useCallback((revision: number, changed: boolean) => {
    if (changed) drafts.current.add(revision)
    else drafts.current.delete(revision)
  }, [])
  // Several receipts can be open. Cancel on a single receipt must leave
  // edits in its siblings alone. Filtering or leaving dismisses the list.
  function leave(next: () => void, revision?: number) {
    if (working) return
    if (revision !== undefined ? drafts.current.has(revision) : drafts.current.size || ask)
      askToLeave({ next, revision })
    else next()
  }
  const dismiss = () => leave(close)
  const returnTo = useRef<number | 'policy' | 'reload' | 'filter' | 'queue' | null>(null)
  const id = board.id
  // A successful review remounts its row (or removes it in the queue).
  // Return keyboard focus inside the active sheet, without taking it from
  // another editor the reviewer has already moved to.
  useLayoutEffect(() => {
    const target = returnTo.current
    const area = body.current
    if (target === null || !area || working || loading || (!log && !problem)) return
    returnTo.current = null
    if (area.closest('[inert]')) return
    const selected = document.activeElement
    if (selected !== document.body && selected !== area.closest('[role=dialog]')) return
    const row =
      typeof target === 'number'
        ? area.querySelector<HTMLElement>(`[data-revision="${target}"]`)
        : null
    const policy =
      target === 'policy' ? area.querySelector<HTMLElement>('.pg-proof-guide input') : null
    const tool =
      typeof target === 'number' || target === 'policy'
        ? null
        : area.querySelector<HTMLElement>(
            target === 'filter'
              ? '.pg-log-header select'
              : target === 'queue'
                ? '.pg-log-header input'
                : '.pg-log-header button',
          )
    const focus =
      (problem && notice.current) ||
      policy ||
      row ||
      tool ||
      area.querySelector<HTMLElement>('.pg-receipt, .pg-proof-empty') ||
      area.querySelector<HTMLElement>('.pg-log-header button')
    focus?.focus({ preventScroll: true })
    focus?.scrollIntoView({ block: 'nearest' })
  }, [working, loading, log, problem])
  const notice = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    if (problem) notice.current?.scrollIntoView({ block: 'nearest' })
  }, [problem])
  const lock = useRef(false)
  const previous = useRef<{ data: string; id: string } | undefined>(undefined)
  const seq = useRef(0)
  const invalidate = useCallback(() => {
    seq.current++
  }, [])
  const refresh = useCallback(
    async (before?: number) => {
      const key = ++seq.current
      load(true)
      warn('')
      try {
        const result = await rpc<WorkLog>('work_log', {
          id,
          ...(before && { before }),
          ...(filter && { taskId: filter }),
          review: queue,
        })
        if (key !== seq.current) return
        update(id, result)
        if (!before) missing(new Set())
        saveCursor(result.receipts.at(-1)?.revision)
        setLog((old) =>
          before && old ? { ...result, receipts: [...old.receipts, ...result.receipts] } : result,
        )
      } catch (e) {
        if (key === seq.current) warn(cloudMessage(e))
      } finally {
        if (key === seq.current) load(false)
      }
    },
    [id, filter, queue, update],
  )
  useEffect(() => {
    const n = window.setTimeout(() => void refresh(), 0)
    return () => {
      window.clearTimeout(n)
      invalidate()
    }
  }, [refresh, invalidate])
  // Read the affected revision only, even when the user has paged back.
  // Do not reload the list: other rows can contain unsent notes.
  async function reconcile(revision: number, acknowledged = false) {
    const key = ++seq.current
    returnTo.current = revision
    load(true)
    try {
      const state = await rpc<WorkLog>('work_log', {
        id,
        before: revision + 1,
        review: false,
        ...(filter && { taskId: filter }),
      })
      if (key !== seq.current) return
      const row = state.receipts.find((r) => r.revision === revision)
      if (!row) throw Error('missing_receipt')
      update(id, state)
      if (state.required !== log?.required) confirm(false)
      missing((previous) => {
        const next = new Set(previous)
        next.delete(revision)
        return next
      })
      setLog(
        (old) =>
          old && {
            ...old,
            me: state.me,
            required: state.required,
            revision: state.revision,
            receipts:
              acknowledged && queue
                ? old.receipts.filter((r) => r.revision !== revision)
                : old.receipts.map((r) => (r.revision === revision ? row : r)),
          },
      )
      return row
    } catch {
      if (key === seq.current) missing((previous) => new Set(previous).add(revision))
    } finally {
      if (key === seq.current) load(false)
    }
  }
  async function post(
    op: 'require_proof' | 'submit_proof' | 'check_proof',
    data: { revision: number; [key: string]: unknown },
  ) {
    if (lock.current || loading) return false
    lock.current = true
    busy(true)
    warn('')
    const key = JSON.stringify([id, op, data])
    if (previous.current?.data !== key) previous.current = { data: key, id: crypto.randomUUID() }
    try {
      const result = await rpc<Policy & { receipt?: Receipt }>(op, {
        id,
        ...data,
        requestId: previous.current.id,
      })
      previous.current = undefined
      update(id, result)
      if (op === 'require_proof' || result.required !== log?.required) confirm(false)
      if (result.receipt) {
        const next = result.receipt
        returnTo.current = next.revision
        setLog((old) =>
          !old
            ? old
            : {
                ...old,
                required: result.required,
                revision: result.revision,
                receipts: queue
                  ? old.receipts.filter((e) => e.revision !== next.revision)
                  : old.receipts.map((e) => (e.revision === next.revision ? next : e)),
              },
        )
      } else if (op === 'require_proof') {
        // Keep expanded pages and their unsent drafts. Only the policy changed.
        returnTo.current = 'policy'
        setLog((old) => old && { ...old, required: result.required, revision: result.revision })
      } else {
        // A retried save may be acknowledged without returning a receipt.
        await reconcile(data.revision, true)
      }
      return true
    } catch (e) {
      if (
        op !== 'require_proof' &&
        e instanceof Error &&
        (e.message === 'stale_proof' ||
          e.message === 'already_checked' ||
          e.message === 'already_submitted')
      ) {
        const fresh = await reconcile(data.revision)
        if (
          !fresh ||
          fresh.version !== data.version ||
          fresh.checks.find((c) => c.mine)?.at !== data.previousCheckAt
        )
          return false
      }
      returnTo.current = 'reload'
      warn(cloudMessage(e))
      return false
    } finally {
      busy(false)
      lock.current = false
    }
  }
  const canEdit = board.role !== 'viewer' && !board.archived
  const owner = board.role === 'owner' && canEdit
  const inactive = loading || working
  const title = t('Minh chứng và xác nhận')
  function fields(r: Receipt) {
    return { revision: r.revision, version: r.version }
  }
  return (
    <BoardDialog sheet title={title} onClose={dismiss}>
      <SheetHeader icon={ShieldCheck} name={title} close={dismiss} pending={working} />
      <div
        ref={body}
        className="pt-sheet-content pg-evidence"
        onFocusCapture={(e) => {
          if (e.target.matches('textarea,input[type="url"]')) writing.current = e.target
        }}
      >
        <section className="pg-proof-guide">
          <strong>{board.plan.project.name}</strong>
          <details className="pg-proof-rules">
            <summary>
              {t('Ai được xác nhận?')}
              <ChevronDown size={15} aria-hidden />
            </summary>
            <p>
              {t(
                'Chỉ người khác trong nhóm đã nhận vai trò mới có thể xác nhận. Một ý kiến cần làm rõ sẽ tạm bỏ trạng thái đã xác nhận.',
              )}
            </p>
            <p>{t('Lịch sử từ trình duyệt hoặc tệp không kèm xác nhận của nhóm.')}</p>
          </details>
          {log && !owner && log.required && <small>{t('Minh chứng bắt buộc')}</small>}
          {log && owner && (
            <label className="pg-opt-in">
              <input
                type="checkbox"
                checked={ask ? !log.required : log.required}
                disabled={inactive}
                onChange={() => confirm(!ask)}
              />
              <span>{t('Yêu cầu minh chứng mỗi khi thay đổi công việc')}</span>
            </label>
          )}
          {ask && log && (
            <div className="pg-proof-fields">
              <p>
                {log.required
                  ? t('Mọi người vẫn có thể tự gửi minh chứng. Xác nhận cũ vẫn còn.')
                  : t(
                      'Áp dụng từ lần lưu tiếp theo cho cả nhóm, kể cả bạn. Mọi người vẫn làm tiếp trong lúc chờ xác nhận.',
                    )}
              </p>
              <div className="wf-actions">
                <button
                  type="button"
                  className="pt-quiet"
                  disabled={inactive}
                  onClick={() => confirm(false)}
                >
                  {t('Hủy')}
                </button>
                <button
                  type="button"
                  className="primary-action"
                  disabled={inactive}
                  onClick={() =>
                    void post('require_proof', {
                      required: !log.required,
                      revision: log.revision,
                    })
                  }
                >
                  {t('Lưu thay đổi')}
                </button>
              </div>
            </div>
          )}
          {owner && share && !ask && (
            <button type="button" className="pt-link" disabled={inactive} onClick={share}>
              {t('Chia sẻ báo cáo')}
            </button>
          )}
        </section>
        <div className="pg-log-header">
          <div className="wf-actions">
            <h3>{t('Lịch sử cập nhật')}</h3>
            <button
              type="button"
              className="pt-quiet"
              disabled={inactive}
              aria-label={t('Tải lại')}
              onClick={() =>
                leave(() => {
                  returnTo.current = 'reload'
                  if (drafts.current.size) setLog(undefined)
                  confirm(false)
                  void refresh()
                })
              }
            >
              <RotateCw size={15} />
            </button>
          </div>
          <select
            disabled={inactive}
            aria-label={t('Công việc')}
            value={filter}
            onChange={(e) => {
              const value = e.target.value
              leave(() => {
                returnTo.current = 'filter'
                setLog(undefined)
                setFilter(value)
                confirm(false)
              })
            }}
          >
            <option value="">{t('Tất cả')}</option>
            {filter && !board.plan.tasks.some((task) => task.id === filter) && (
              <option value={filter}>{t('Việc đã xóa')}</option>
            )}
            {board.plan.tasks.map((task) => (
              <option value={task.id} key={task.id}>
                {task.title}
              </option>
            ))}
          </select>
          {canEdit && board.person && (
            <label className="pg-opt-in">
              <input
                type="checkbox"
                disabled={inactive}
                checked={queue}
                onChange={() =>
                  leave(() => {
                    returnTo.current = 'queue'
                    setLog(undefined)
                    review(!queue)
                    confirm(false)
                  })
                }
              />
              <span>{t('Chờ tôi kiểm tra')}</span>
            </label>
          )}

          {canEdit && !board.person && (
            <small>
              {t('Liên kết tài khoản với một vai trò trong dự án để xác nhận việc của đồng đội.')}
            </small>
          )}
        </div>
        {problem && (
          <p ref={notice} tabIndex={-1} className="form-error" role="alert">
            {t.message(problem)}
          </p>
        )}
        {log?.receipts.map((row) => (
          <ReceiptCard
            key={row.revision}
            item={row}
            timeZone={board.plan.project.timeZone}
            actions={
              !canEdit
                ? undefined
                : {
                    me: log.me,
                    pending: inactive,
                    recordDraft,
                    retry: unavailable.has(row.revision)
                      ? () => void reconcile(row.revision)
                      : undefined,
                    leave,
                    submit: (proof) => post('submit_proof', { ...fields(row), proof }),
                    check: (decision, reason) =>
                      post('check_proof', {
                        ...fields(row),
                        previousCheckAt: row.checks.find((check) => check.mine)?.at,
                        decision,
                        ...(reason && { reason }),
                      }),
                  }
            }
          />
        ))}
        {loading ? (
          <p role="status">{t('Đang tải…')}</p>
        ) : !problem && log && !log.receipts.length ? (
          <p className="pg-proof-empty" tabIndex={-1} role="status">
            {queue
              ? t('Bạn đã xem hết các minh chứng đang chờ.')
              : t('Khi có người thêm hoặc sửa việc, lần cập nhật sẽ xuất hiện ở đây.')}
          </p>
        ) : null}
        {log?.hasMore && (
          <button
            type="button"
            disabled={inactive}
            className="pt-quiet"
            onClick={() => void refresh(cursor)}
          >
            {t('Xem thêm')}
          </button>
        )}
      </div>
      {leaving && (
        <DiscardChanges
          onKeep={keepEditing}
          onDiscard={() => {
            askToLeave(null)
            leaving.next()
          }}
        />
      )}
    </BoardDialog>
  )
}
