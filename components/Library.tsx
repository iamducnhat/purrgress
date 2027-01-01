'use client'

import { temporaryTab } from '@/lib/browser-storage'
import { progressUnits } from '@/lib/subtasks'
import { remaining, partCount } from '@/lib/progress-label'
import { useLanguage } from '@/components/Language'
import { BookOpen, Archive } from 'lucide-react'
import { usePhoneBoard } from './board/usePhoneBoard'
import { atAnchor, readingPages } from '@/lib/reading-pages'
import { PageTurn } from './board/PageTurn'
import FocusPanel from './board/FocusPanel'
import { hubRpc, type Page } from '@/lib/hub'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  ArrowRight,
  ArrowRightLeft,
  ArrowUpRight,
  CalendarRange,
  ChevronRight,
  CirclePlay,
  Cloud as CloudIcon,
  Download,
  Ellipsis,
  FileUp,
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
import NightCover from './NightCover'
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
function TemplateNews({ open }: { open: (id: string) => void }) {
  const tr = useLanguage()
  const [latest, change] = useState<Page['items'][number]>()
  useEffect(() => {
    let mounted = true
    void hubRpc<Page>('list', { scope: 'used', sort: 'recent', offset: 0 })
      .then((page) => {
        if (!mounted) return
        change(
          page.items.find(
            (row) => !row.builtIn && row.name && row.followed && row.followed < row.revision,
          ),
        )
      })
      .catch(() => {
        /* Optional. The library stays usable offline. */
      })
    return () => {
      mounted = false
    }
  }, [])
  if (!latest) return null
  return (
    <button className="pg-template-news" type="button" onClick={() => open(latest.id)}>
      <BookOpen size={16} />
      <span>
        {tr('Có phiên bản mới')} · <strong data-user-content>{latest.name}</strong> · v
        {latest.followed} → v{latest.revision}
      </span>
      <span>
        {tr('So sánh với dự án')} <ArrowRight size={16} />
      </span>
    </button>
  )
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
  play,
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
  onTemplateUpdate: (id: string) => void
  resume: (entry: Entry, taskId?: string, periodId?: string) => void
  onRemove: (entry: Entry) => string | null
  onCopy: ((view: () => void) => void) | null
  onStorage: ((entry: Entry | SharedEntry) => void) | null
  hasDraft: boolean
  onDraft: (() => void) | null
  onClearDraft: () => void
  onCreate: () => void
  onImport: () => void
  onSample: () => void
  play?: () => void
}) {
  const tr = useLanguage()
  const [query, setQuery] = useState('')
  const term = searchText(query.trim())
  const projects = cloud.info?.projects ?? []
  const shared = projects.filter((p) => searchText(p.name).includes(term))
  const shelf = useMemo(() => entries.map((entry) => ({ entry, ...upcoming(entry) })), [entries])
  const local = shelf.filter(({ entry }) => searchText(entry.plan.project.name).includes(term))
  const [calendar, showCalendar] = useState<string>()
  const [place, showPlace] = useState<'account' | 'browser' | 'archived'>()
  const [anchor, turn] = useState(0)
  const phone = usePhoneBoard()
  const accountTab = useRef<HTMLButtonElement>(null)
  const dates = entries.find((entry) => entry.id === calendar)
  const current = shared.filter((p) => !p.archived)
  const archived = shared.filter((p) => p.archived)
  // A registration never moves a local board. Keep both locations visible
  // and select the one with matches instead of showing an empty shelf.
  const locations = (
    [
      { id: 'account', icon: CloudIcon, label: tr('Tài khoản'), count: current.length },
      {
        id: 'browser',
        icon: Laptop,
        label: temporaryTab ? tr('Phiên tạm') : tr('Trình duyệt'),
        count: local.length,
      },
      { id: 'archived', icon: Archive, label: tr('Đã lưu trữ'), count: archived.length },
    ] as const
  ).filter((x) => x.count > 0)
  const location = locations.find((x) => x.id === place) ?? locations[0]
  const onDevice = location?.id === 'browser'
  const source = location?.id === 'archived' ? archived : current
  const [manage, setManage] = useState<Entry | 'draft' | null>(null)
  const [remove, setRemove] = useState(false)
  const [error, setError] = useState('')
  const hasCopy = onDevice && onCopy && entries.some((entry) => !entry.sample)
  const total = location?.count ?? 0
  const pageSize = phone ? (hasDraft ? 1 : 2) : 4
  const pages = readingPages(
    Array.from({ length: total }, (_, i) => i),
    pageSize,
    () => 1,
  )
  const index = atAnchor(pages, Math.min(total - 1, anchor))
  const first = pages[index]?.first ?? 0
  const empty =
    !entries.length &&
    !projects.length &&
    !hasDraft &&
    cloud.hydrated &&
    (!cloud.account || cloud.info)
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
            {tr('Mẫu')}
          </button>
          <button
            className="pt-quiet"
            aria-haspopup={hasDraft ? 'dialog' : undefined}
            onClick={onImport}
          >
            <FileUp size={16} />
            {tr('Nhập kế hoạch')}
          </button>
          <button className="primary-action" aria-haspopup="dialog" onClick={() => onCreate()}>
            <Plus size={17} />
            {tr('Tạo dự án')}
          </button>
        </div>
      </div>
      {empty && (
        <section className="pg-empty-shelf">
          {play ? (
            <button type="button" className="pg-play-sample" onClick={play} aria-haspopup="dialog">
              <NightCover />
              <span>
                <CirclePlay size={18} />
                {tr('Xem và thử')} <small>0:24</small>
              </span>
            </button>
          ) : (
            <NightCover />
          )}
          <button type="button" className="pt-link" onClick={() => onSample()}>
            {tr('Thử bảng mẫu')}
            <ArrowRight size={16} />
          </button>
        </section>
      )}
      {cloud.account && <TemplateNews key={cloud.account.id} open={onTemplateUpdate} />}
      <Agenda key={cloud.account?.id ?? 'local'} {...{ entries, cloud, resume, enter }} />
      {hasDraft && (
        <div className="pt-recent-draft">
          <FilePenLine size={21} />
          <div>
            <span>{draftHint}</span>
            <strong data-user-content={!!draftName || undefined}>
              {draftName || tr('Dự án chưa đặt tên')}
            </strong>
            {draftOptions}
          </div>
          <button className="pt-quiet" onClick={() => onDraft?.()}>
            {tr('Tiếp tục bản nháp')} <ArrowRight size={16} />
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
            placeholder={tr('Tìm dự án')}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              turn(0)
            }}
          />
        </label>
      )}

      {(location || cloud.account) && (
        <section className="pt-library-section">
          <div className="pt-library-sub pg-shelves">
            {locations.length > 1 ? (
              <div className="pt-segments pg-places" role="group" aria-label={tr('Nơi lưu')}>
                {locations.map(({ id, label, count, icon: Icon }) => (
                  <button
                    key={id}
                    ref={id === 'account' ? accountTab : undefined}
                    aria-pressed={id === location.id}
                    type="button"
                    onClick={() => {
                      showPlace(id)
                      turn(0)
                    }}
                  >
                    <Icon size={15} />
                    {label} <span>{count}</span>
                  </button>
                ))}
              </div>
            ) : location ? (
              <h2 className="pt-section-title">
                <location.icon size={16} />
                {location.label} <span>{total}</span>
              </h2>
            ) : (
              <h2 className="pt-section-title">
                <CloudIcon size={16} />
                {tr('Tài khoản')}
              </h2>
            )}
            {cloud.account && (
              <div className="pt-actions">
                {hasCopy && (
                  <button
                    type="button"
                    className="pt-link"
                    onClick={() =>
                      onCopy(() => {
                        setQuery('')
                        showPlace('account')
                        turn(0)
                        requestAnimationFrame(() => accountTab.current?.focus())
                      })
                    }
                    aria-haspopup="dialog"
                    disabled={cloud.busy}
                  >
                    <UploadCloud size={16} />
                    {tr('Chép lên tài khoản')}
                  </button>
                )}
                <button
                  type="button"
                  className="pt-link"
                  disabled={cloud.busy}
                  onClick={onInvite}
                  aria-haspopup="dialog"
                  aria-label={tr('Nhập mã mời')}
                >
                  <MailPlus size={16} />
                  {tr('Mã mời')}
                </button>
                <button
                  type="button"
                  className="pt-ghost"
                  title={tr('Làm mới')}
                  aria-label={tr('Làm mới')}
                  disabled={cloud.busy}
                  onClick={() => void cloud.refresh()}
                >
                  <RefreshCw size={16} />
                </button>
              </div>
            )}
            {pages.length > 1 && <PageTurn index={index} pages={pages} move={turn} total={total} />}
          </div>
          {cloud.account && !cloud.info && (
            <p role="status" className="pt-hint">
              {cloud.problem ? tr('Chưa tải được dự án.') : tr('Đang mở danh sách…')}
            </p>
          )}
          {cloud.account && empty && (
            <p className="pt-hint">
              {sandbox
                ? tr(
                    'Khi tạo dự án mới, chọn “Tài khoản của tôi” để thử chia sẻ với một tài khoản khác trên máy này.',
                  )
                : tr('Bạn có thể tạo dự án trên tài khoản để làm chung.')}
            </p>
          )}
          {cloud.account && !onDevice && total > 0 && (
            <ProjectShelf
              projects={source.slice(first, first + pageSize)}
              cloud={cloud}
              enter={enter}
              onStorage={onStorage}
            />
          )}
          {onDevice && (
            <div className="pt-shelf">
              {local.slice(first, first + pageSize).map(({ entry, count, total, next, period }) => {
                const p = entry.plan
                return (
                  <article key={entry.id} className="pt-entry">
                    <div className="pt-entry-main">
                      <ProgressDial
                        units={progressUnits(p.tasks)}
                        done={count}
                        total={total}
                        label={p.project.name}
                      />
                      <div className="pt-entry-title">
                        <h3>
                          <button type="button" data-user-content onClick={() => resume(entry)}>
                            {p.project.name}
                            <ArrowUpRight size={16} />
                          </button>
                        </h3>
                        <span className="pg-project-range">
                          {entry.sample && <span className="sr-shelf">{tr('Bản thử')}</span>}
                          <span data-user-content>
                            {periodLabel(p.project.startDate, p.project.endDate, tr.language)}
                          </span>
                          {total > 0 && (
                            <span title={tr('{0}/{1} việc đã xong', count, total)}>
                              {count}/{total}
                            </span>
                          )}
                        </span>
                      </div>
                      <button
                        className="pt-next-work"
                        type="button"
                        aria-haspopup={next ? 'dialog' : undefined}
                        onClick={() => resume(entry, next?.id)}
                      >
                        {next && (
                          <span>
                            {next.status === 'in_progress' ? tr('Đang làm') : tr('Sẵn sàng')}
                            {next.subtasks?.length ? (
                              <>
                                {' · '}
                                {remaining(partCount(next.subtasks, next.workflow), tr)}
                              </>
                            ) : period ? (
                              <>
                                {' · '}
                                <span data-user-content>{period.label}</span>
                              </>
                            ) : null}
                          </span>
                        )}
                        <strong data-user-content={!!next || undefined}>
                          {next
                            ? next.title
                            : total && total === count
                              ? tr('Đã xong')
                              : tr('Mở bảng')}
                          <ArrowRight size={16} />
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
                    {(p.periods.length > 1 || p.milestones.length > 0) && (
                      <button
                        type="button"
                        aria-haspopup="dialog"
                        className="pt-entry-calendar pg-dates-button"
                        onClick={() => showCalendar(entry.id)}
                      >
                        <CalendarRange size={16} />
                        {tr('Lịch')} <ChevronRight size={16} />
                      </button>
                    )}
                  </article>
                )
              })}
            </div>
          )}
        </section>
      )}
      {dates && (
        <FocusPanel
          title={tr('Lịch dự án')}
          close={() => showCalendar(undefined)}
          back={() => showCalendar(undefined)}
        >
          <div className="pg-shelf-calendar">
            <h3 data-user-content>{dates.plan.project.name}</h3>
            <SchedulePreview
              periods={dates.plan.periods}
              milestones={dates.plan.milestones}
              tasks={dates.plan.tasks}
              openPeriod={(id) => {
                showCalendar(undefined)
                resume(dates, undefined, id)
              }}
            />
          </div>
        </FocusPanel>
      )}
      {term && !shared.length && !local.length && (
        <p className="pt-no-projects" role="status">
          {tr('Không tìm thấy dự án nào.')}{' '}
          <button type="button" className="pt-link" onClick={() => setQuery('')}>
            {tr('Xóa tìm kiếm')}
          </button>
        </p>
      )}
      {!empty && (
        <button type="button" className="pt-sample-link pt-link" onClick={() => onSample()}>
          <CirclePlay size={18} />
          {tr('Thử bảng mẫu')}
        </button>
      )}
      {manage !== null && (
        <BoardDialog title={target ? tr('Tùy chọn dự án') : tr('Bỏ bản nháp')} onClose={close}>
          <div className="pt-modal-head">
            <h2 data-user-content={!!target || undefined}>
              {target ? target.plan.project.name : tr('Bỏ bản nháp?')}
            </h2>
            <button type="button" className="pt-ghost" aria-label={tr('Đóng')} onClick={close}>
              <X size={18} />
            </button>
          </div>
          {target && (
            <>
              {target.plan.project.objective !== target.plan.project.name && (
                <p data-user-content className="pt-hint">
                  {target.plan.project.objective}
                </p>
              )}
              {!remove && (
                <PlanTools
                  plan={target.plan}
                  boardId={target.id}
                  create={onTemplate}
                  leaveSource={close}
                />
              )}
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
