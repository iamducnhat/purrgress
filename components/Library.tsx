'use client'

import { useMemo, useState } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  CalendarRange,
  ChevronDown,
  CirclePlay,
  Cloud as CloudIcon,
  Download,
  Ellipsis,
  FileJson2,
  FilePenLine,
  Laptop,
  MailPlus,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react'
import type { Cloud } from '@/lib/cloud/use-cloud'
import { sandbox } from '@/lib/cloud/client'
import ProjectShelf from './cloud/ProjectShelf'
import { ProgressDial } from './Progress'
import { searchText } from './board/board-logic'
import type { Entry } from '@/lib/library'
import { indexPlan, periodLabel } from './board/board-logic'
import { nextTask } from './board/view'
import BoardDialog from './board/BoardDialog'
import SchedulePreview from './SchedulePreview'
import { download } from './Files'

function upcoming(entry: Entry) {
  const { plan } = entry
  const lookup = indexPlan(plan)
  const count = plan.tasks.filter((t) => t.status === 'done').length
  const next = nextTask(plan, lookup)
  return {
    count,
    next,
    total: plan.tasks.length,
    period: next && lookup.periods.get(next.periodId),
  }
}

export default function Library({
  entries,
  resume,
  onRemove,
  onCopy,
  hasDraft,
  onDraft,
  onClearDraft,
  onCreate,
  onImport,
  onSample,
  draftName,
  draftHint,
  cloud,
  enter,
  onInvite,
}: {
  cloud: Cloud
  enter: (taskId?: string) => void
  onInvite: () => void
  draftName: string
  draftHint: string
  entries: Entry[]
  resume: (entry: Entry, taskId?: string, periodId?: string) => void
  onRemove: (entry: Entry) => string | null
  onCopy: ((entry: Entry) => Promise<string | null>) | null
  hasDraft: boolean
  onDraft: (() => void) | null
  onClearDraft: () => void
  onCreate: () => void
  onImport: () => void
  onSample: () => void
}) {
  const [query, setQuery] = useState('')
  const term = searchText(query.trim())
  const projects = cloud.info?.projects ?? []
  const shared = projects.filter((p) => searchText(p.name).includes(term))
  const shelf = useMemo(() => entries.map((entry) => ({ entry, ...upcoming(entry) })), [entries])
  const local = shelf.filter(({ entry }) => searchText(entry.plan.project.name).includes(term))
  const [manage, setManage] = useState<Entry | 'draft' | null>(null)
  const [remove, setRemove] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  function close() {
    if (busy) return
    setManage(null)
    setError('')
    setRemove(false)
  }
  const target = manage && manage !== 'draft' ? manage : null
  const discard = () => {
    const message = target ? onRemove(target) : onClearDraft()
    if (message) setError(message)
    else close()
  }
  return (
    <section className="pt-library">
      <div className="pt-library-heading">
        <h1>Dự án của bạn</h1>
        <div className="pt-actions">
          <button
            className="pt-quiet"
            aria-haspopup={hasDraft ? 'dialog' : undefined}
            onClick={onImport}
          >
            <FileJson2 size={16} />
            Nhập JSON
          </button>
          <button
            className="primary-action"
            aria-haspopup={hasDraft ? 'dialog' : undefined}
            onClick={() => onCreate()}
          >
            <Plus size={17} />
            Tạo dự án
          </button>
        </div>
      </div>
      {hasDraft && (
        <div className="pt-recent-draft">
          <FilePenLine size={21} />
          <div>
            <span>{draftHint}</span>
            <strong>{draftName || 'Dự án chưa đặt tên'}</strong>
          </div>
          <button className="pt-quiet" onClick={() => onDraft?.()}>
            Tiếp tục bản nháp <ArrowRight size={15} />
          </button>
          <button
            className="pt-ghost pt-remove"
            title="Bỏ nháp"
            aria-label="Bỏ nháp"
            aria-haspopup="dialog"
            onClick={() => setManage('draft')}
          >
            <Trash2 size={16} />
          </button>
        </div>
      )}
      {(entries.length + projects.length > 3 || query) && (
        <label className="pt-search-projects">
          <Search size={16} />
          <input
            type="search"
            aria-label="Tìm dự án"
            placeholder="Tìm theo tên dự án"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
      )}
      {cloud.account && (
        <section className="pt-library-section">
          <div className="pt-library-sub">
            <h2 className="pt-section-title">
              <CloudIcon size={16} />
              Trên tài khoản <span>{projects.length}</span>
            </h2>
            <div className="pt-actions">
              <button
                className="pt-link"
                type="button"
                disabled={cloud.busy}
                aria-haspopup="dialog"
                onClick={onInvite}
              >
                <MailPlus size={16} />
                Nhập mã mời
              </button>
              <button
                className="pt-ghost"
                title="Làm mới"
                aria-label="Làm mới"
                disabled={cloud.busy}
                onClick={() => void cloud.refresh()}
              >
                <RefreshCw size={15} />
              </button>
            </div>
          </div>
          {!!shared.length && (
            <ProjectShelf projects={shared} cloud={cloud} enter={enter} searching={!!term} />
          )}
          {!projects.length && (
            <p className="pt-no-projects">
              {cloud.info
                ? sandbox
                  ? 'Khi tạo dự án mới, chọn “Tài khoản của tôi” để thử chia sẻ với một tài khoản khác trên máy này.'
                  : 'Khi tạo dự án mới, chọn “Tài khoản của tôi” để mở trên nhiều thiết bị hoặc chia sẻ với nhóm.'
                : cloud.problem
                  ? 'Chưa tải được dự án.'
                  : 'Đang mở danh sách…'}
            </p>
          )}
        </section>
      )}
      {!!local.length && (
        <section className="pt-library-section">
          <div className="pt-library-sub">
            <h2 className="pt-section-title">
              <Laptop size={16} />
              Trên trình duyệt này <span>{entries.length}</span>
            </h2>
          </div>
          <div className="pt-shelf">
            {local.map(({ entry, count, total, next, period }) => {
              const p = entry.plan
              return (
                <article key={entry.id} className="pt-entry">
                  <div className="pt-entry-main">
                    <ProgressDial done={count} total={total} label={p.project.name} />
                    <div className="pt-entry-title">
                      <h3>
                        <button type="button" onClick={() => resume(entry)}>
                          {p.project.name}
                          <ArrowUpRight size={16} />
                        </button>
                      </h3>
                      <span>
                        {periodLabel(p.project.startDate, p.project.endDate)}
                        {total ? ' · ' + count + '/' + total + ' việc đã xong' : ''}
                      </span>
                    </div>
                    <button
                      className="pt-next-work"
                      type="button"
                      aria-haspopup={next ? 'dialog' : undefined}
                      onClick={() => resume(entry, next?.id)}
                    >
                      <span>
                        {next
                          ? (next.status === 'in_progress' ? 'Đang làm' : 'Có thể bắt đầu') +
                            ' · ' +
                            period?.label
                          : total
                            ? 'Tất cả công việc đã xong'
                            : 'Bảng đang trống'}
                      </span>
                      <strong>
                        {next ? next.title : total ? 'Xem lại dự án' : 'Mở bảng để thêm việc'}{' '}
                        <ArrowRight size={15} />
                      </strong>
                    </button>
                    <button
                      type="button"
                      className="pt-ghost"
                      aria-label={'Tùy chọn ' + p.project.name}
                      title="Tùy chọn dự án"
                      aria-haspopup="dialog"
                      onClick={() => setManage(entry)}
                    >
                      <Ellipsis size={19} />
                    </button>
                  </div>
                  <details className="pt-entry-calendar" open={entries.length === 1 && !shared.length}>
                    <summary>
                      <CalendarRange size={15} />
                      Lịch dự án{' '}
                      <span>
                        {p.periods.length} kỳ · {p.milestones.length} mốc
                      </span>
                      <ChevronDown size={15} />
                    </summary>
                    <SchedulePreview
                      periods={p.periods}
                      milestones={p.milestones}
                      tasks={p.tasks}
                      openPeriod={(id) => resume(entry, undefined, id)}
                    />
                  </details>
                </article>
              )
            })}
          </div>
        </section>
      )}
      {term && !shared.length && !local.length && (
        <p className="pt-no-projects" role="status">
          Không tìm thấy dự án nào.{' '}
          <button type="button" className="pt-link" onClick={() => setQuery('')}>
            Xóa tìm kiếm
          </button>
        </p>
      )}
      <button type="button" className="pt-sample-link pt-link" onClick={() => onSample()}>
        <CirclePlay size={17} />
        Thử bảng mẫu
      </button>
      {manage !== null && (
        <BoardDialog title={target ? 'Tùy chọn dự án' : 'Bỏ bản nháp'} onClose={close}>
          <div className="pt-modal-head">
            <h2>{target ? target.plan.project.name : 'Bỏ bản nháp?'}</h2>
            <button type="button" className="pt-ghost" aria-label="Đóng" onClick={close}>
              <X size={18} />
            </button>
          </div>
          {target && (
            <>
              <p className="pt-hint">{target.plan.project.objective}</p>
              <div className="tool-line">
                <button
                  type="button"
                  className="pt-quiet"
                  onClick={() => download(target.plan, 'project-plan.json')}
                >
                  <Download size={16} /> Tải JSON
                </button>
                {onCopy && (
                  <button
                    className="pt-quiet"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true)
                      const issue = await onCopy(target)
                      setBusy(false)
                      if (issue) setError(issue)
                    }}
                  >
                    <UploadCloud size={16} />
                    {busy ? 'Đang chép…' : 'Tạo bản sao trên tài khoản'}
                  </button>
                )}
              </div>
            </>
          )}
          {(remove || !target) && (
            <p className="pt-hint">
              {target
                ? 'Xóa bản lưu trên trình duyệt này? Hãy tải JSON trước nếu bạn muốn giữ một bản.'
                : 'Các câu trả lời và công việc chưa lưu trong thẻ này sẽ bị xóa.'}
            </p>
          )}
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <div className="pt-actions">
            <button type="button" className="pt-quiet" onClick={close} disabled={busy}>
              Hủy
            </button>
            <button
              type="button"
              className={remove || !target ? 'primary-action pt-delete' : 'pt-quiet pt-remove'}
              disabled={busy}
              onClick={() => (!remove && target ? setRemove(true) : discard())}
            >
              {target ? (remove ? 'Xác nhận xóa' : 'Xóa khỏi máy') : 'Bỏ nháp'}
            </button>
          </div>
        </BoardDialog>
      )}
    </section>
  )
}
