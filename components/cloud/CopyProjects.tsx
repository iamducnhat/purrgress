'use client'
import { useState } from 'react'
import { Check, CloudUpload, FolderClosed, X } from 'lucide-react'
import type { Cloud } from '@/lib/cloud/use-cloud'
import { planAccountCopies, snapshotMatches, type Entry } from '@/lib/library'
import BoardDialog from '../board/BoardDialog'
import { useLanguage } from '../Language'
import { periodLabel } from '../board/board-logic'

export type CopyChoice = {
  user: { id: string; email: string }
  personal: string
  projects: Entry[]
  direct: boolean
}

export default function CopyProjects({
  choice,
  cloud,
  close,
  open,
}: {
  choice: CopyChoice
  cloud: Cloud
  close: () => void
  open: () => void
}) {
  const tr = useLanguage()
  const { user, projects, personal, direct } = choice
  const [selected, setSelected] = useState<string[]>(direct ? [projects[0].id] : [])
  const [copied, setCopied] = useState(new Map<string, string>())
  const [pending, setPending] = useState(false)
  const [issue, setIssue] = useState('')
  const [finished, setFinished] = useState(false)
  const info = cloud.info
  const free = cloud.projectSlots
  const queued = projects.filter((p) => selected.includes(p.id) && !copied.has(p.id))
  const tooMany = free !== null && queued.length > free
  const disabled =
    pending || cloud.busy || !info || info.personal !== personal || user.id !== cloud.account?.id
  const [names] = useState(
    () => info?.projects.filter((p) => p.workspaceId === personal).map((p) => p.name) ?? [],
  )
  const proposals = planAccountCopies(queued, [...names, ...copied.values()])
  const duplicate = queued.some(
    (entry) => proposals.get(entry.id)?.project.name !== entry.plan.project.name,
  )
  const title = finished ? tr('Đã lưu trên tài khoản') : tr('Chép lên tài khoản')
  function dismiss() {
    if (!pending) close()
  }
  async function copy() {
    if (disabled || !queued.length || tooMany) return
    setPending(true)
    setIssue('')
    try {
      for (const entry of queued) {
        // Never substitute a newer edit, another account or an unselected board.
        if (!snapshotMatches(localStorage, entry)) {
          setIssue('Bản trên máy vừa thay đổi. Đóng cửa sổ này và chọn lại dự án.')
          return
        }
        const plan = proposals.get(entry.id)!
        const error = await cloud.create(plan, personal, {
          userId: user.id,
          localId: entry.id,
          open: direct,
        })
        if (error) {
          setIssue(error)
          return
        }
        setCopied((done) => new Map(done).set(entry.id, plan.project.name))
      }
      cloud.dismissOffer()
      if (direct) open()
      else setFinished(true)
    } catch {
      setIssue('Chưa lưu được thay đổi. Hãy thử lại.')
    } finally {
      setPending(false)
      void cloud.refresh()
    }
  }
  return (
    <BoardDialog title={title} onClose={dismiss}>
      <div className="pg-copy-projects">
        <div className="pt-modal-head">
          <h2>{title}</h2>
          <button
            type="button"
            className="pt-ghost"
            onClick={dismiss}
            disabled={pending}
            aria-label={tr('Đóng')}
          >
            <X size={18} />
          </button>
        </div>
        <p className="pg-copy-who">
          <CloudUpload size={17} />
          {user.email}
        </p>
        {finished ? (
          <p className="pt-hint" role="status">
            {tr(
              'Mở bản trong mục “Trên tài khoản” để dùng trên thiết bị khác. Bản gốc vẫn ở trình duyệt này.',
            )}
          </p>
        ) : (
          <p className="pt-hint">
            {tr(
              'Purrgress chép kế hoạch và tiến độ hiện tại. Lịch sử chỉ có ở bản gốc trên máy. Hai bản không tự đồng bộ.',
            )}
          </p>
        )}
        <div className="pg-copy-list">
          {projects
            .filter((p) => !finished || copied.has(p.id))
            .map((entry) => {
              const done = copied.has(entry.id)
              const name = copied.get(entry.id) ?? proposals.get(entry.id)?.project.name
              const plan = entry.plan
              const summary = (
                <span>
                  <strong>{done ? name : plan.project.name}</strong>
                  {!done && name && name !== plan.project.name && (
                    <small className="pg-copy-title">{tr('Tên trên tài khoản · {0}', name)}</small>
                  )}
                  <small>
                    {periodLabel(plan.project.startDate, plan.project.endDate, tr.language)} ·{' '}
                    {tr(
                      '{0}/{1} việc đã xong',
                      plan.tasks.filter((t) => t.status === 'done').length,
                      plan.tasks.length,
                    )}
                  </small>
                </span>
              )
              return direct || done ? (
                <div key={entry.id} className="pg-copy-entry">
                  {done ? (
                    <Check size={18} aria-label={tr('Đã sao chép')} />
                  ) : (
                    <FolderClosed size={18} />
                  )}
                  {summary}
                </div>
              ) : (
                <label key={entry.id} className="pg-copy-entry">
                  <input
                    type="checkbox"
                    disabled={disabled}
                    checked={selected.includes(entry.id)}
                    onChange={(e) => {
                      setIssue('')
                      setSelected(
                        e.target.checked
                          ? [...selected, entry.id]
                          : selected.filter((k) => k !== entry.id),
                      )
                    }}
                  />
                  {summary}
                </label>
              )
            })}
        </div>
        {!finished && (
          <>
            <p className="pt-hint">
              {tr(
                'Ai dùng chung trình duyệt này cũng có thể mở bản gốc, kể cả khi bạn đã đăng xuất.',
              )}
            </p>
            {duplicate && !pending && (
              <p className="pg-login-notice">
                {tr(
                  'Đã có dự án trùng tên. Bản mới có thêm số để dễ phân biệt. Bản cũ vẫn giữ nguyên.',
                )}
              </p>
            )}
            {!pending && (tooMany || free === 0) && (
              <p className="form-error" role="alert">
                {free === 0
                  ? tr(
                      'Đã đủ số dự án đang theo dõi. Lưu trữ một dự án trước khi thêm hoặc khôi phục dự án khác.',
                    )
                  : tr('Tài khoản còn chỗ cho {0} dự án. Hãy chọn ít hơn.', free)}
              </p>
            )}
            {issue && (
              <p className="form-error" role="alert">
                {tr.message(issue)}
              </p>
            )}
          </>
        )}
        <div className="pt-actions">
          {finished ? (
            <button type="button" className="primary-action" onClick={dismiss}>
              {tr('Xem danh sách dự án')}
            </button>
          ) : (
            <>
              <button className="pt-quiet" type="button" disabled={pending} onClick={dismiss}>
                {tr('Hủy')}
              </button>
              <button
                className="primary-action"
                type="button"
                disabled={disabled || !queued.length || tooMany}
                onClick={() => void copy()}
              >
                {pending
                  ? tr('Đang chép…')
                  : direct
                    ? tr('Chép và mở bản sao')
                    : tr('Chép lên tài khoản') + (queued.length ? ' (' + queued.length + ')' : '')}
              </button>
            </>
          )}
        </div>
      </div>
    </BoardDialog>
  )
}
