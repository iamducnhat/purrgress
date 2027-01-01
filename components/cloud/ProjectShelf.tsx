'use client'

import { remaining } from '@/lib/progress-label'
import { useLanguage } from '@/components/Language'
import { useId, useState } from 'react'
import {
  Archive,
  ArchiveRestore,
  ArrowRight,
  ArrowRightLeft,
  ArrowUpRight,
  TriangleAlert,
  Ellipsis,
  X,
} from 'lucide-react'
import { roleText, type SharedEntry } from '@/lib/cloud/client'
import type { Cloud } from '@/lib/cloud/use-cloud'
import BoardDialog from '../board/BoardDialog'
import { ProgressDial } from '../Progress'
import { periodLabel } from '../board/board-logic'
import { BackButton } from '../Navigation'

const states = { ready: 'Sẵn sàng', in_progress: 'Đang làm', blocked: 'Đang chờ' }

export default function ProjectShelf({
  projects,
  cloud,
  enter,
  onStorage,
}: {
  projects: SharedEntry[]
  cloud: Cloud
  enter: (taskId?: string) => void
  onStorage: ((entry: SharedEntry) => void) | null
}) {
  const tr = useLanguage()
  const linkNote = useId()
  const [selected, select] = useState<string>()
  const options = projects.find((p) => p.id === selected)
  const [target, setTarget] = useState<SharedEntry | null>(null)
  const [issue, setIssue] = useState('')
  const [busy, setBusy] = useState(false)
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
  function back() {
    if (saving) return
    select(target?.id)
    close()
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
        ? tr('Đã xong')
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
                <bdi data-user-content>{p.name}</bdi>
                <ArrowUpRight size={16} />
              </button>
            </h3>
            <span className="pg-project-range">
              {p.startDate && p.endDate && (
                <span data-user-content>{periodLabel(p.startDate, p.endDate, tr.language)}</span>
              )}
              {!!p.total && (
                <span title={tr('{0}/{1} việc đã xong', p.done, p.total)}>
                  {p.done}/{p.total}
                </span>
              )}
              {role !== 'owner' && <span>{tr.message(roleText[role])}</span>}
            </span>
          </div>
          <button
            className="pt-next-work"
            type="button"
            disabled={saving}
            aria-haspopup={next ? 'dialog' : undefined}
            onClick={() => void open(p, next?.id)}
          >
            {next && (
              <span>
                {tr.message(states[next.state])}
                {' · '}
                {remaining(next.parts, tr) ?? <span data-user-content>{next.period}</span>}
              </span>
            )}
            <strong data-user-content={!!next || undefined}>
              {next?.title ?? (note || tr('Mở bảng'))}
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
                aria-label={tr('Tùy chọn {0}', p.name) + ' · ' + tr('Trên tài khoản')}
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
      <div className="pt-shelf">{projects.map(card)}</div>
      {options && (
        <BoardDialog title={tr('Tùy chọn dự án')} onClose={() => select(undefined)}>
          <div className="pt-modal-head">
            <h2 data-user-content>{options.name}</h2>
            <button
              type="button"
              className="pt-ghost"
              aria-label={tr('Đóng')}
              onClick={() => select(undefined)}
            >
              <X size={18} />
            </button>
          </div>
          <p className="pt-hint">
            {tr('Trên tài khoản')} · {tr.message(roleText[options.role])}
          </p>
          <div className="tool-line">
            {onStorage && (
              <button
                type="button"
                className="pt-quiet"
                disabled={saving}
                aria-haspopup="dialog"
                onClick={() => {
                  select(undefined)
                  onStorage(options)
                }}
              >
                <ArrowRightLeft size={16} />
                {tr('Đổi nơi lưu')}
              </button>
            )}
            {options.role === 'owner' && (
              <button
                className="pt-quiet"
                disabled={saving}
                type="button"
                onClick={() => {
                  select(undefined)
                  setTarget(options)
                }}
                aria-haspopup="dialog"
              >
                {options.archived ? <ArchiveRestore size={16} /> : <Archive size={16} />}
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
          onBack={back}
        >
          <div className="pt-modal-head">
            <BackButton onBack={back} disabled={saving} />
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
          <strong data-user-content className="pt-project-ref">
            {target.name}
          </strong>
          <p className="pt-hint">
            {target.archived
              ? tr('Nhóm có thể sửa theo quyền cũ. Dự án tính vào hạn mức.')
              : tr('Chỉ xem và tải. Dự án và các chỗ chỉ dùng ở đây sẽ không tính vào hạn mức.')}
          </p>
          <p className="pg-report-link-notice" id={linkNote} role="note">
            <TriangleAlert size={16} />
            {target.archived
              ? tr('Liên kết báo cáo cũ vẫn bị vô hiệu.')
              : tr('Liên kết báo cáo cũ sẽ hết hiệu lực vĩnh viễn.')}
          </p>
          {issue && (
            <p className="form-error" role="alert">
              {tr.message(issue)}
            </p>
          )}
          <div className="pt-actions">
            <button className="pt-quiet" type="button" disabled={saving} onClick={back}>
              {tr('Hủy')}
            </button>
            <button
              type="button"
              className="primary-action"
              aria-describedby={linkNote}
              disabled={saving}
              onClick={() => void change()}
            >
              {saving ? tr('Đang lưu…') : target.archived ? tr('Khôi phục dự án') : tr('Lưu trữ')}
            </button>
          </div>
        </BoardDialog>
      )}
    </>
  )
}
