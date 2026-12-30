import { useState, useEffect, useRef, useCallback } from 'react'
import { RotateCw, ShieldCheck } from 'lucide-react'
import { useLanguage } from '../Language'
import BoardDialog from '../board/BoardDialog'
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
  const [problem, warn] = useState('')
  const [filter, setFilter] = useState(task ?? '')
  const [queue, review] = useState(false)
  const [cursor, saveCursor] = useState<number>()
  const [ask, confirm] = useState(false)
  const id = board.id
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
    // Only refresh on navigation. Never replace a vote form under someone’s cursor.
    const n = window.setTimeout(() => void refresh(), 0)
    return () => {
      window.clearTimeout(n)
      invalidate()
    }
  }, [refresh, invalidate])
  async function post(op: 'require_proof' | 'submit_proof' | 'check_proof', data: object) {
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
      confirm(false)
      if (result.receipt) {
        const next = result.receipt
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
      } else await refresh()
      return true
    } catch (e) {
      if (
        op === 'check_proof' &&
        e instanceof Error &&
        (e.message === 'stale_proof' || e.message === 'already_checked')
      ) {
        await refresh()
      }
      warn(cloudMessage(e))
      return false
    } finally {
      busy(false)
      lock.current = false
    }
  }
  const canEdit = board.role !== 'viewer' && !board.archived
  const owner = board.role === 'owner' && canEdit
  const title = t('Minh chứng và xác nhận')
  const inactive = loading || working
  function fields(r: Receipt) {
    return { revision: r.revision, version: r.version }
  }
  return (
    <BoardDialog
      sheet
      title={title}
      onClose={() => {
        if (!working) close()
      }}
    >
      <SheetHeader icon={ShieldCheck} name={title} close={close} pending={working} />
      <div className="pt-sheet-content pg-evidence">
        <section className="pg-proof-guide">
          <strong>{board.plan.project.name}</strong>
          <p>
            {t(
              'Chỉ người khác trong nhóm đã nhận vai trò mới có thể xác nhận. Một ý kiến cần làm rõ sẽ tạm bỏ trạng thái đã xác nhận.',
            )}
          </p>
          <p>{t('Lịch sử nhập từ tệp không có xác nhận của nhóm.')}</p>
          {log && (
            <label className="pg-opt-in">
              <input
                type="checkbox"
                checked={ask ? !log.required : log.required}
                disabled={!owner || inactive}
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
                    void post('require_proof', { required: !log.required, revision: log.revision })
                  }
                >
                  {t('Lưu thay đổi')}
                </button>
              </div>
            </div>
          )}
          {owner && share && (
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
              onClick={() => void refresh()}
            >
              <RotateCw size={15} />
            </button>
          </div>
          <select
            disabled={inactive}
            aria-label={t('Công việc')}
            value={filter}
            onChange={(e) => {
              setLog(undefined)
              setFilter(e.target.value)
              confirm(false)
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
                onChange={() => {
                  setLog(undefined)
                  review(!queue)
                  confirm(false)
                }}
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
          <p ref={notice} className="form-error" role="alert">
            {t.message(problem)}
          </p>
        )}
        {log?.receipts.map((row) => (
          <ReceiptCard
            key={[row.revision, row.version, row.checks.find((check) => check.mine)?.at].join('-')}
            item={row}
            timeZone={board.plan.project.timeZone}
            actions={
              !canEdit
                ? undefined
                : {
                    me: log.me,
                    pending: inactive,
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
          <p className="pg-proof-empty">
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
    </BoardDialog>
  )
}
