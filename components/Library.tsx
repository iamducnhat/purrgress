'use client'

import { temporaryTab } from '@/lib/browser-storage'
import {progressUnits} from '@/lib/subtasks'
import { remaining, partCount } from '@/lib/progress-label'
import { useLanguage } from '@/components/Language'
import { BookOpen } from 'lucide-react'
import { hubRpc, type Page } from '@/lib/hub'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  ArrowRight,
  ArrowRightLeft,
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
import { sandbox, type SharedEntry } from '@/lib/cloud/client'
import ProjectShelf from './cloud/ProjectShelf'
import { ProgressDial } from './Progress'
import { searchText } from './board/board-logic'
import type { Entry } from '@/lib/library'
import { indexPlan, periodLabel } from './board/board-logic'
import { nextTask } from './board/view'
import BoardDialog from './board/BoardDialog'
import SchedulePreview from './SchedulePreview'
import { Agenda, PlanTools, type NewCopy } from './PlannerTools'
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

// The projects page already knows who is signed in. Check only the person's
// recently updated templates, never upload the contents of their projects.
function TemplateNews({open}:{open:(id:string)=>void}) {
  const tr=useLanguage()
  const [latest,change]=useState<Page['items'][number]>()
  useEffect(()=>{
    let mounted=true
    void hubRpc<Page>('list',{scope:'used',sort:'recent',offset:0}).then(page=>{
      if (!mounted) return
      change(page.items.find(row=>!row.builtIn && row.name && row.followed && row.followed<row.revision))
    }).catch(()=>{ /* Optional. The library stays usable offline. */ })
    return ()=>{mounted=false}
  },[])
  if (!latest) return null
  return <button className="pg-template-news" type="button" onClick={()=>open(latest.id)}>
    <BookOpen size={16}/><span>{tr('Có phiên bản mới')} · <strong>{latest.name}</strong> · v{latest.followed} → v{latest.revision}</span>
    <span>{tr('So sánh với dự án')} <ArrowRight size={15}/></span>
  </button>
}

export default function Library({
  entries,
  onTemplate,
  onTemplates,
  onTemplateUpdate,
  resume,
  onRemove,
  onCopy,
  onStorage,
  hasDraft,
  onDraft,
  onClearDraft,
  onCreate,
  onImport,
  onSample,
  draftName,
  draftOptions,
  draftHint,
  cloud,
  enter,
  onInvite,
}: {
  cloud: Cloud
  enter: (taskId?: string) => void
  onInvite: () => void
  draftName: string
  draftOptions: ReactNode
  draftHint: string
  entries: Entry[]
  onTemplate: NewCopy
  onTemplates: () => void
  onTemplateUpdate: (id:string)=>void
  resume: (entry: Entry, taskId?: string, periodId?: string) => void
  onRemove: (entry: Entry) => string | null
  onCopy: (() => void) | null
  onStorage: ((entry: Entry | SharedEntry) => void) | null
  hasDraft: boolean
  onDraft: (() => void) | null
  onClearDraft: () => void
  onCreate: () => void
  onImport: () => void
  onSample: () => void
}) {
  const tr = useLanguage()
  const [query, setQuery] = useState('')
  const term = searchText(query.trim())
  const projects = cloud.info?.projects ?? []
  const shared = projects.filter((p) => searchText(p.name).includes(term))
  const shelf = useMemo(() => entries.map((entry) => ({ entry, ...upcoming(entry) })), [entries])
  const local = shelf.filter(({ entry }) => searchText(entry.plan.project.name).includes(term))
  const [manage, setManage] = useState<Entry | 'draft' | null>(null)
  const [remove, setRemove] = useState(false)
  const [error, setError] = useState('')
  const offer = cloud.offerCopy && !!cloud.account && entries.some((entry) => !entry.sample)
  function close() {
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
        <h1>{tr('Dự án của bạn')}</h1>
        <div className="pt-actions">
          <button className="pt-quiet" type="button" onClick={onTemplates}>
            <BookOpen size={16} />
            {tr('Thư viện mẫu')}
          </button>
          <button
            className="pt-quiet"
            aria-haspopup={hasDraft ? 'dialog' : undefined}
            onClick={onImport}
          >
            <FileJson2 size={16} />
            {tr('Dùng kế hoạch từ AI hoặc tệp JSON')}
          </button>
          <button className="primary-action" aria-haspopup="dialog" onClick={() => onCreate()}>
            <Plus size={17} />
            {tr('Tạo dự án')}
          </button>
        </div>
      </div>
      {!entries.length && !hasDraft && !cloud.account && cloud.hydrated && (
        <section className="pg-empty-shelf">
          <BookOpen size={25} aria-hidden="true" />
          <h2>{tr('Chưa có dự án trên trình duyệt này.')}</h2>
          <p>{tr('Tạo dự án mới hoặc thử bảng mẫu để xem cách theo dõi công việc.')}</p>
          <button type="button" className="pt-quiet" onClick={onSample}>
            <CirclePlay size={16} />{tr('Thử bảng mẫu')}
          </button>
        </section>
      )}
      {cloud.account && <TemplateNews key={cloud.account.id} open={onTemplateUpdate}/>}
      <Agenda key={cloud.account?.id ?? 'local'} {...{ entries, cloud, resume, enter }} />
      {hasDraft && (
        <div className="pt-recent-draft">
          <FilePenLine size={21} />
          <div>
            <span>{draftHint}</span>
            <strong>{draftName || tr('Dự án chưa đặt tên')}</strong>
            {draftOptions}
          </div>
          <button className="pt-quiet" onClick={() => onDraft?.()}>
            {tr('Tiếp tục bản nháp')} <ArrowRight size={15} />
          </button>
          <button
            className="pt-ghost pt-remove"
            title={tr('Bỏ nháp')}
            aria-label={tr('Bỏ nháp')}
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
            aria-label={tr('Tìm dự án')}
            placeholder={tr('Tìm theo tên dự án')}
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
              {tr('Trên tài khoản')} <span>{projects.length}</span>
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
                {tr('Nhập mã mời')}
              </button>
              <button
                className="pt-ghost"
                title={tr('Làm mới')}
                aria-label={tr('Làm mới')}
                disabled={cloud.busy}
                onClick={() => void cloud.refresh()}
              >
                <RefreshCw size={15} />
              </button>
            </div>
          </div>
          {offer && (
            <aside className="pg-local-choice">
              <Laptop size={21} />
              <div>
                <strong>{tr('Bạn muốn mở dự án trên thiết bị khác?')}</strong>
                <p>{temporaryTab ? tr('Tải lại hoặc đóng tab sẽ xóa các bản chỉ lưu ở đây.') : tr('Chọn dự án để chép lên tài khoản. Bản gốc vẫn ở trình duyệt này.')}</p>
              </div>
              <div className="pt-actions">
                <button type="button" className="pt-quiet" onClick={cloud.dismissOffer}>
                  {tr('Giữ trên máy')}
                </button>
                <button
                  type="button"
                  className="primary-action"
                  disabled={!onCopy || cloud.busy}
                  aria-haspopup="dialog"
                  onClick={() => onCopy?.()}
                >
                  {tr('Chọn dự án')}
                </button>
              </div>
            </aside>
          )}
          {!!shared.length && (
            <ProjectShelf onStorage={onStorage} projects={shared} cloud={cloud} enter={enter} searching={!!term} />
          )}
          {!projects.length && (!offer || !cloud.info) && (
            <p className="pt-no-projects">
              {cloud.info
                ? sandbox
                  ? tr(
                      'Khi tạo dự án mới, chọn “Tài khoản của tôi” để thử chia sẻ với một tài khoản khác trên máy này.',
                    )
                  : tr(
                      'Khi tạo dự án mới, chọn “Tài khoản của tôi” để mở trên nhiều thiết bị hoặc chia sẻ với nhóm.',
                    )
                : cloud.problem
                  ? tr('Chưa tải được dự án.')
                  : tr('Đang mở danh sách…')}
            </p>
          )}
        </section>
      )}
      {!!local.length && (
        <section className="pt-library-section">
          <div className="pt-library-sub">
            <h2 className="pt-section-title">
              <Laptop size={16} />
              {tr('Trên trình duyệt này')} <span>{entries.length}</span>
            </h2>
            {!offer && onCopy && entries.some((entry) => !entry.sample) && (
              <button
                type="button"
                className="pt-link"
                disabled={cloud.busy}
                aria-haspopup="dialog"
                onClick={() => onCopy()}
              >
                <UploadCloud size={15} />
                {tr('Chép lên tài khoản')}
              </button>
            )}
          </div>
          <div className="pt-shelf">
            {local.map(({ entry, count, total, next, period }) => {
              const p = entry.plan
              return (
                <article key={entry.id} className="pt-entry">
                  <div className="pt-entry-main">
                    <ProgressDial units={progressUnits(p.tasks)} done={count} total={total} label={p.project.name} />
                    <div className="pt-entry-title">
                      <h3>
                        <button type="button" onClick={() => resume(entry)}>
                          {p.project.name}
                          <ArrowUpRight size={16} />
                        </button>
                      </h3>
                      <span className="pg-project-range">
                        <span>
                          {periodLabel(p.project.startDate, p.project.endDate, tr.language)}
                        </span>
                        {total > 0 && <span>{tr('{0}/{1} việc đã xong', count, total)}</span>}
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
                          ? (next.status === 'in_progress'
                              ? tr('Đang làm')
                              : tr('Có thể bắt đầu')) +
                            ' · ' +
                            (remaining(partCount(next.subtasks, next.workflow), tr) ?? period?.label ?? '')
                          : total
                            ? tr('Tất cả công việc đã xong')
                            : tr('Bảng đang trống')}
                      </span>
                      <strong>
                        {next
                          ? next.title
                          : total
                            ? tr('Xem lại dự án')
                            : tr('Mở bảng để thêm việc')}{' '}
                        <ArrowRight size={15} />
                      </strong>
                    </button>
                    <button
                      type="button"
                      className="pt-ghost"
                      aria-label={tr('Tùy chọn {0}', p.project.name)}
                      title={tr('Tùy chọn dự án')}
                      aria-haspopup="dialog"
                      onClick={() => setManage(entry)}
                    >
                      <Ellipsis size={19} />
                    </button>
                  </div>
                  <details
                    className="pt-entry-calendar"
                    open={
                      entries.length === 1 &&
                      !shared.length &&
                      (p.periods.length > 1 || p.milestones.length > 0)
                    }
                  >
                    <summary>
                      <CalendarRange size={15} />
                      {tr('Lịch dự án')}{' '}
                      <span> {tr('{0} kỳ · {1} mốc', p.periods.length, p.milestones.length)} </span>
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
          {tr('Không tìm thấy dự án nào.')}{' '}
          <button type="button" className="pt-link" onClick={() => setQuery('')}>
            {tr('Xóa tìm kiếm')}
          </button>
        </p>
      )}
      {(!!entries.length || hasDraft || !!cloud.account) && <button type="button" className="pt-sample-link pt-link"  onClick={() => onSample()}>
        <CirclePlay size={17} />
        {tr('Thử bảng mẫu')}
      </button>}
      {manage !== null && (
        <BoardDialog title={target ? tr('Tùy chọn dự án') : tr('Bỏ bản nháp')} onClose={close}>
          <div className="pt-modal-head">
            <h2>{target ? target.plan.project.name : tr('Bỏ bản nháp?')}</h2>
            <button type="button" className="pt-ghost" aria-label={tr('Đóng')} onClick={close}>
              <X size={18} />
            </button>
          </div>
          {target && (
            <>
              <p className="pt-hint">{target.plan.project.objective}</p>
              {!remove && <PlanTools plan={target.plan} boardId={target.id} create={onTemplate} />}
              <div className="tool-line">
                <button
                  type="button"
                  className="pt-quiet"
                  onClick={() => download(target.plan, 'project-plan.json')}
                >
                  <Download size={16} /> {tr('Tải JSON')}
                </button>
                {onStorage && !target.sample && (
                  <button
                    className="pt-quiet"
                    type="button"
                    aria-haspopup="dialog"
                    disabled={cloud.busy}
                    onClick={() => {
                      close()
                      onStorage(target)
                    }}
                  >
                    <ArrowRightLeft size={16} />
                    {tr('Đổi nơi lưu')}
                  </button>
                )}
              </div>
            </>
          )}
          {(remove || !target) && (
            <p className="pt-hint">
              {target
                ? tr(
                    'Xóa bản lưu trên trình duyệt này? Hãy tải JSON trước nếu bạn muốn giữ một bản.',
                  )
                : tr('Các câu trả lời và công việc chưa lưu trong thẻ này sẽ bị xóa.')}
            </p>
          )}
          {error && (
            <p className="form-error" role="alert">
              {tr.message(error)}
            </p>
          )}
          <div className="pt-actions">
            <button type="button" className="pt-quiet" onClick={close}>
              {tr('Hủy')}
            </button>
            <button
              type="button"
              className={remove || !target ? 'primary-action pt-delete' : 'pt-quiet pt-remove'}

              onClick={() => (!remove && target ? setRemove(true) : discard())}
            >
              {target ? (remove ? tr('Xác nhận xóa') : tr('Xóa khỏi máy')) : tr('Bỏ nháp')}
            </button>
          </div>
        </BoardDialog>
      )}
    </section>
  )
}
