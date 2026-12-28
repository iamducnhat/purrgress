'use client'

import { remaining } from '@/lib/progress-label'
import { useLanguage } from '@/components/Language'
import { useId, useState } from 'react'
import { Archive, ArchiveRestore, ArrowRight, ArrowRightLeft, ArrowUpRight, ChevronDown, Ellipsis, X } from 'lucide-react'
import { roleText, type SharedEntry } from '@/lib/cloud/client'
import type { Cloud } from '@/lib/cloud/use-cloud'
import BoardDialog from '../board/BoardDialog'
import { ProgressDial } from '../Progress'
import { periodLabel } from '../board/board-logic'
import ReportLinkNotice from './ReportLinkNotice'

const states = { ready: 'Có thể bắt đầu', in_progress: 'Đang làm', blocked: 'Đang chờ' }

export default function ProjectShelf({
  projects,
  cloud,
  enter,
  searching,
  onStorage,
}: {
  projects: SharedEntry[]
  cloud: Cloud
  enter: (taskId?: string) => void
  searching: boolean
  onStorage: ((entry: SharedEntry) => void) | null
}) {
  const tr = useLanguage()
  const linkNote = useId()
  const [selected, select] = useState<string>()
  const options = projects.find(p=>p.id===selected)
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
    const allDone = p.total > 0 && p.done === p.total
    const note = p.archived
      ? tr('Đã lưu trữ')
      : allDone
        ? tr('Tất cả công việc đã xong')
        : p.person
          ? tr('Bạn chưa có việc cần làm')
          : !p.total
            ? tr('Bảng đang trống')
            : ''
    return (
      <article key={p.id} className="pt-entry">
        <div className="pt-entry-main pt-account-project">
          <ProgressDial units={p.progressUnits} done={p.done} total={p.total} label={p.name} />
          <div className="pt-entry-title">
            <h3>
              <button
                type="button"
                aria-label={tr.message(roleText[role]) + ' · ' + p.name}
                disabled={saving}
                onClick={() => void open(p)}
              >
                {p.name}
                <ArrowUpRight size={16} />
              </button>
            </h3>
            <span>
              {tr.message(roleText[role])}
              {p.total ? ' ' + tr('· {0}/{1} việc đã xong', p.done, p.total) : ''}
            </span>
            {p.startDate && p.endDate && <span>{periodLabel(p.startDate, p.endDate, tr.language)}</span>}
          </div>
          <button
            className="pt-next-work"
            type="button"
            disabled={saving}
            aria-haspopup={next ? 'dialog' : undefined}
            onClick={() => void open(p, next?.id)}
          >
            <span>{next ? tr.message(states[next.state]) + ' · ' + (remaining(next.parts, tr) ?? next.period) : note}</span>
            <strong>
              {next?.title ?? (p.archived || allDone ? tr('Xem lại dự án') : tr('Mở bảng'))}
              <ArrowRight size={15} />
            </strong>
          </button>
          <div className="pg-shelf-tools">
            {(onStorage || role === 'owner') && (
              <button
                type="button"
                className="pt-ghost"
                disabled={saving}
                aria-haspopup="dialog"
                onClick={() => select(p.id)}
                aria-label={tr('Tùy chọn {0}',p.name)+' · '+tr('Trên tài khoản')}
                title={tr('Tùy chọn dự án')}
              >
                <Ellipsis size={19} />
              </button>
            )}
          </div>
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
            <Archive size={16} /> {tr('Đã lưu trữ')} <span>{archived.length}</span>
            <ChevronDown size={15} />
          </summary>
          <div className="pt-shelf">{archived.map(card)}</div>
        </details>
      )}
      {options && (
        <BoardDialog title={tr('Tùy chọn dự án')} onClose={()=>select(undefined)}>
          <div className="pt-modal-head">
            <h2>{options.name}</h2>
            <button type="button" className="pt-ghost" aria-label={tr('Đóng')} onClick={()=>select(undefined)}>
              <X size={18}/>
            </button>
          </div>
          <p className="pt-hint">{tr('Trên tài khoản')} · {tr.message(roleText[options.role])}</p>
          <div className="tool-line">
            {onStorage && (
              <button type="button" className="pt-quiet" disabled={saving} aria-haspopup="dialog"
                onClick={()=>{select(undefined);onStorage(options)}}>
                <ArrowRightLeft size={16} />{tr('Đổi nơi lưu')}
              </button>
            )}
            {options.role==='owner' && (
              <button className="pt-quiet" disabled={saving} type="button"
                onClick={()=>{select(undefined);setTarget(options)}} aria-haspopup="dialog">
                {options.archived?<ArchiveRestore size={16} />:<Archive size={16} />}
                {options.archived ? tr('Khôi phục dự án') : tr('Lưu trữ dự án')}
              </button>
            )}
          </div>
        </BoardDialog>
      )}
      {target && (
        <BoardDialog
          title={target.archived ? tr('Khôi phục dự án') : tr('Lưu trữ dự án')}
          onClose={close}
        >
          <div className="pt-modal-head">
            <h2>{target.archived ? tr('Khôi phục dự án?') : tr('Lưu trữ dự án?')}</h2>
            <button
              className="pt-ghost"
              type="button"
              aria-label={tr('Đóng')}
              onClick={close}
              disabled={saving}
            >
              <X size={18} />
            </button>
          </div>
          <strong className="pt-project-ref">{target.name}</strong>
          <p className="pt-hint">
            {target.archived
              ? tr(
                  'Dự án sẽ được tính vào hạn mức của bạn. Các thành viên có thể tiếp tục làm việc theo quyền đã cấp.',
                )
              : tr(
                  'Cả nhóm vẫn xem và tải JSON được. Dự án sẽ ngừng tính vào hạn mức. Người chỉ được mời vào dự án này sẽ không còn chiếm chỗ. Để sửa tiếp, bạn cần khôi phục dự án.',
                )}
          </p>
          {target.archived ? (
            <p className="pt-hint" id={linkNote}>
              {tr('Các liên kết báo cáo cũ vẫn không mở được. Hãy tạo liên kết mới để chia sẻ lại.')}
            </p>
          ) : (
            <ReportLinkNotice id={linkNote} />
          )}
          {issue && (
            <p className="form-error" role="alert">
              {tr.message(issue)}
            </p>
          )}
          <div className="pt-actions">
            <button className="pt-quiet" type="button" disabled={saving} onClick={close}>
              {tr('Hủy')}
            </button>
            <button
              type="button"
              className="primary-action"
              aria-describedby={linkNote}
              disabled={saving}
              onClick={() => void change()}
            >
              {saving ? tr('Đang lưu…') : target.archived ? tr('Khôi phục dự án') : tr('Lưu trữ dự án')}
            </button>
          </div>
        </BoardDialog>
      )}
    </>
  )
}
