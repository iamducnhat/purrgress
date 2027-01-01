'use client'
import { browserStorage, temporaryTab } from '@/lib/browser-storage'
import { useState } from 'react'
import { Check, CloudUpload, ArrowRight } from 'lucide-react'
import type { Cloud } from '@/lib/cloud/use-cloud'
import { planAccountCopies, snapshotMatches, type Entry } from '@/lib/library'
import FocusPanel from '../board/FocusPanel'
import { PageTurn } from '../board/PageTurn'
import { usePhoneBoard } from '../board/usePhoneBoard'
import { atAnchor, readingPages } from '@/lib/reading-pages'
import { useLanguage } from '../Language'
import { periodLabel } from '../board/board-logic'

export type CopyChoice = {
  user: { id: string; email: string }
  personal: string
  projects: Entry[]
  view: () => void
}

export default function CopyProjects({
  choice,
  cloud,
  close,
}: {
  choice: CopyChoice
  cloud: Cloud
  close: () => void
}) {
  const tr = useLanguage()
  const { user, projects, personal } = choice
  const single = projects.length === 1
  const [selected, setSelected] = useState<string[]>(() => (single ? [projects[0].id] : []))
  const [review, setReview] = useState(single)
  const [anchor, turn] = useState(0)
  const phone = usePhoneBoard()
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
  const entries = finished ? projects.filter((p) => copied.has(p.id)) : review ? queued : projects
  const pages = readingPages(entries, phone ? 24 : 48, () => 8)
  const index = atAnchor(pages, anchor)
  const title = finished ? tr('Đã lưu trên tài khoản') : tr('Chép lên tài khoản')
  function back() {
    if (pending) return
    if (finished || single || !review) return dismiss()
    setReview(false)
    setIssue('')
    turn(0)
  }
  function dismiss() {
    if (!pending) close()
  }
  async function copy() {
    if (disabled || !queued.length || tooMany) return
    setPending(true)
    turn(0)
    setIssue('')
    try {
      for (const entry of queued) {
        // Never substitute a newer edit, another account or an unselected board.
        if (!snapshotMatches(browserStorage(), entry)) {
          setIssue('Bản trên máy vừa thay đổi. Đóng cửa sổ này và chọn lại dự án.')
          return
        }
        const plan = proposals.get(entry.id)!
        const error = await cloud.create(plan, personal, {
          userId: user.id,
          localId: entry.id,
        })
        if (error) {
          setIssue(error)
          return
        }
        setCopied((done) => new Map(done).set(entry.id, plan.project.name))
      }
      cloud.dismissOffer()
      turn(0)
      setFinished(true)
    } catch {
      setIssue('Chưa lưu được thay đổi. Hãy thử lại.')
    } finally {
      setPending(false)
      void cloud.refresh()
    }
  }
  const limit = free === 0 || tooMany
  return (
    <FocusPanel title={title} close={dismiss} back={back} pending={pending}>
      <div className="pg-copy-projects">
        <p className="pg-copy-who">
          <CloudUpload size={17} />
          <bdi data-user-content>{user.email}</bdi>
        </p>
        <div className="pg-copy-list" aria-live={pending ? 'off' : undefined}>
          {pages[index]?.rows.map((entry) => {
            const done = copied.has(entry.id)
            const name = copied.get(entry.id) ?? proposals.get(entry.id)?.project.name
            const plan = entry.plan
            const renamed = !!name && name !== plan.project.name
            const summary = (
              <span>
                <strong data-user-content>{done ? name : plan.project.name}</strong>
                {!done && renamed && (
                  <small className="pg-copy-title">
                    <ArrowRight size={14} aria-label={tr('Tên bản sao')} />
                    <bdi data-user-content>{name}</bdi>
                  </small>
                )}
                {!review && (
                  <small>
                    <span data-user-content>
                      {periodLabel(plan.project.startDate, plan.project.endDate, tr.language)}
                    </span>
                    {' · '}
                    {plan.tasks.filter((t) => t.status === 'done').length}/{plan.tasks.length}
                  </small>
                )}
              </span>
            )
            return done || review ? (
              <div key={entry.id} className="pg-copy-entry">
                {done && <Check size={18} aria-label={tr('Đã sao chép')} />}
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
        <PageTurn pages={pages} index={index} total={entries.length} move={turn} />
        {!finished &&
          !pending &&
          (issue || limit ? (
            <p className="form-error" role="alert">
              {issue
                ? tr.message(issue)
                : free === 0
                  ? tr(
                      'Đã đủ số dự án đang theo dõi. Lưu trữ một dự án trước khi thêm hoặc khôi phục dự án khác.',
                    )
                  : tr('Tài khoản còn chỗ cho {0} dự án. Hãy chọn ít hơn.', free!)}
            </p>
          ) : (
            review && (
              <>
                <p>{tr('Giữ tiến độ và ghi chú. Lịch sử ở bản gốc. Hai bản không đồng bộ.')}</p>
                <p className="pt-hint">
                  {temporaryTab
                    ? tr('Tải lại hoặc đóng tab sẽ xóa bản gốc.')
                    : tr('Ai dùng máy này vẫn xem được bản gốc sau khi bạn đăng xuất.')}
                </p>
              </>
            )
          ))}
        <div className="pt-actions">
          {finished ? (
            <button
              type="button"
              className="primary-action"
              onClick={() => {
                dismiss()
                choice.view()
              }}
            >
              {tr('Xem trên tài khoản')}
            </button>
          ) : (
            <button
              className="primary-action"
              type="button"
              disabled={disabled || !queued.length || limit}
              onClick={() => {
                if (!review) {
                  turn(0)
                  setReview(true)
                } else if (issue) {
                  setIssue('')
                } else void copy()
              }}
            >
              {pending
                ? tr('Đang chép…')
                : issue
                  ? tr('Xem lại')
                  : !review
                    ? tr('Tiếp tục') + (queued.length ? ' (' + queued.length + ')' : '')
                    : queued.length === 1
                      ? tr('Chép dự án')
                      : tr('Chép {0} dự án', queued.length)}
            </button>
          )}
        </div>
      </div>
    </FocusPanel>
  )
}
