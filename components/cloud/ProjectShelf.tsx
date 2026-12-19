'use client'

import { useState } from 'react'
import { Archive, ArchiveRestore, ArrowRight, ArrowUpRight, ChevronDown, X } from 'lucide-react'
import { roleText, type SharedEntry } from '@/lib/cloud/client'
import type { Cloud } from '@/lib/cloud/use-cloud'
import BoardDialog from '../board/BoardDialog'
import { ProgressDial } from '../Progress'
import { periodLabel } from '../board/board-logic'

const states = { ready: 'Có thể bắt đầu', in_progress: 'Đang làm', blocked: 'Đang chờ' }

export default function ProjectShelf({
  projects,
  cloud,
  enter,
  searching,
}: {
  projects: SharedEntry[]
  cloud: Cloud
  enter: (taskId?: string) => void
  searching: boolean
}) {
  const [target, setTarget] = useState<SharedEntry | null>(null)
  const [issue, setIssue] = useState('')
  const [busy, setBusy] = useState(false)
  const current = projects.filter((p) => !p.archived)
  const archived = projects.filter((p) => p.archived)
  const saving = cloud.busy || busy

  async function open(p: SharedEntry, taskId?: string) {
    if (saving) return
    if (!(await cloud.open(p.id))) enter(taskId)
  }
  function close() {
    if (saving) return
    setIssue('')
    setTarget(null)
  }
  async function change() {
    if (!target || saving) return
    setBusy(true)
    try {
      const problem = await cloud.changeArchive(target)
      setIssue(problem ?? '')
      if (!problem) setTarget(null)
    } finally {
      setBusy(false)
    }
  }
  function card(p: SharedEntry) {
    const { next, role } = p
    const action = p.archived ? 'Khôi phục' : 'Lưu trữ'
    const Act = p.archived ? ArchiveRestore : Archive
    const allDone = p.total > 0 && p.done === p.total
    const note = p.archived
      ? 'Đã lưu trữ'
      : allDone
        ? 'Tất cả công việc đã xong'
        : p.person
          ? 'Bạn chưa có việc cần làm'
          : !p.total
            ? 'Bảng đang trống'
            : ''
    return (
      <article key={p.id} className="pt-entry">
        <div className="pt-entry-main pt-account-project">
          <ProgressDial done={p.done} total={p.total} label={p.name} />
          <div className="pt-entry-title">
            <h3>
              <button
                type="button"
                aria-label={roleText[role] + ' · ' + p.name}
                disabled={saving}
                onClick={() => void open(p)}
              >
                {p.name}
                <ArrowUpRight size={16} />
              </button>
            </h3>
            <span>
              {roleText[role]}
              {p.total ? ' · ' + p.done + '/' + p.total + ' việc đã xong' : ''}
            </span>
            {p.startDate && p.endDate && <span>{periodLabel(p.startDate, p.endDate)}</span>}
          </div>
          <button
            className="pt-next-work"
            type="button"
            disabled={saving}
            aria-haspopup={next ? 'dialog' : undefined}
            onClick={() => void open(p, next?.id)}
          >
            <span>{next ? states[next.state] + ' · ' + next.period : note}</span>
            <strong>
              {next?.title ?? (p.archived || allDone ? 'Xem lại dự án' : 'Mở bảng')}
              <ArrowRight size={15} />
            </strong>
          </button>
          {role === 'owner' && (
            <button
              type="button"
              className="pt-ghost"
              disabled={saving}
              onClick={() => setTarget(p)}
              aria-label={action + ' ' + p.name}
              title={action + ' dự án'}
              aria-haspopup="dialog"
            >
              <Act size={18} />
            </button>
          )}
        </div>
      </article>
    )
  }

  return (
    <>
      {!!current.length && <div className="pt-shelf">{current.map(card)}</div>}
      {!!archived.length && (
        <details className="pt-archived" open={searching || !current.length}>
          <summary>
            <Archive size={16} /> Đã lưu trữ <span>{archived.length}</span>
            <ChevronDown size={15} />
          </summary>
          <div className="pt-shelf">{archived.map(card)}</div>
        </details>
      )}
      {target && (
        <BoardDialog title={target.archived ? 'Khôi phục dự án' : 'Lưu trữ dự án'} onClose={close}>
          <div className="pt-modal-head">
            <h2>{target.archived ? 'Khôi phục dự án?' : 'Lưu trữ dự án?'}</h2>
            <button
              className="pt-ghost"
              type="button"
              aria-label="Đóng"
              onClick={close}
              disabled={saving}
            >
              <X size={18} />
            </button>
          </div>
          <strong className="pt-project-ref">{target.name}</strong>
          <p className="pt-hint">
            {target.archived
              ? 'Dự án sẽ được tính vào hạn mức của bạn. Các thành viên có thể tiếp tục làm việc theo quyền đã cấp.'
              : 'Cả nhóm vẫn xem và tải JSON được. Mọi người chỉ có thể sửa sau khi bạn khôi phục. Dự án sẽ ngừng tính vào hạn mức, các thành viên vẫn giữ chỗ trong nhóm.'}
          </p>
          {issue && (
            <p className="form-error" role="alert">
              {issue}
            </p>
          )}
          <div className="pt-actions">
            <button className="pt-quiet" type="button" disabled={saving} onClick={close}>
              Hủy
            </button>
            <button
              type="button"
              className="primary-action"
              disabled={saving}
              onClick={() => void change()}
            >
              {saving ? 'Đang lưu…' : target.archived ? 'Khôi phục dự án' : 'Lưu trữ dự án'}
            </button>
          </div>
        </BoardDialog>
      )}
    </>
  )
}
