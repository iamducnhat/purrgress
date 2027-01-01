import { Weights } from '../workflow/Weights'
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import type { EditField } from './TaskRow'
import { Steps } from '../workflow/Steps'
import { LibraryLink } from '../templates/LibraryLink'
import { extractProcedure } from '@/lib/workflow'
import { procedureTemplate } from '@/lib/templates'
import { progressLabel } from '@/lib/progress-label'
import { useLanguage } from '@/components/Language'
import Tracking from './Tracking'
import { ReviewEntry } from '../evidence/Entry'
import Discussion from '../cloud/Discussion'
import { metrics } from '@/lib/subtasks'
import { duration } from '@/lib/duration'
import {
  ArrowLeft,
  ArrowUpRight,
  CalendarDays,
  ChartNoAxesCombined,
  TriangleAlert,
  Workflow,
  Check,
  CheckCheck,
  Clock3,
  CornerDownRight,
  Flag,
  Pause,
  Pencil,
  Play,
  GitBranchPlus,
  GitFork,
  RotateCcw,
  Target,
  Trash2,
  Users,
  WandSparkles,
  X,
} from 'lucide-react'
import type { PlanTask, TaskStatus } from '@/lib/types'
import type { BoardIndex } from './board-logic'
import { cardAction, timeLabel } from './board-logic'
import { SlidersHorizontal, ChevronRight } from 'lucide-react'
import { PaceNote } from './Pace'
import type { Pace, PaceTrial } from '@/lib/pace'
import { countHint, suggestReview } from '@/lib/task-presets'
import { useDisplay } from '../Display'
import { score } from '@/lib/priority'
import { waitingFor } from './view'
import { SheetHeader } from './SheetHeader'
import { MessageCircle, CalendarClock } from 'lucide-react'
import BoardDialog from './BoardDialog'
import GanttDates, { type DateEditorProps } from './GanttDates'
import { IOList, StateMark } from './TaskRow'

export function TaskReference({
  compact,
  item,
  lookup,
  open,
}: {
  item: PlanTask
  compact?: boolean
  lookup: BoardIndex
  open: (id: string) => void
}) {
  const tr = useLanguage()
  const progress = progressLabel(item, tr)
  return (
    <button type="button" className="pt-reference board-link" onClick={() => open(item.id)}>
      <span>
        <strong data-user-content>{item.title}</strong>
        <small data-user-content>
          {[
            progress?.text ?? lookup.periods.get(item.periodId)?.label,
            ...item.assigneeIds.map((id) => lookup.people.get(id)?.name),
          ].join(' · ')}
        </small>
      </span>
      <StateMark task={item} lookup={lookup} compact={compact} />
      <ArrowUpRight size={15} />
    </button>
  )
}

type Props = {
  dates?: DateEditorProps
  forecast?: Pace | null
  onTryDates?: (trial: PaceTrial) => void
  follow: () => void
  assist?: () => void
  sharedProject?: string
  item: PlanTask
  lookup: BoardIndex
  timeZone?: string
  editable: boolean
  pending: boolean
  message: string
  retry?: () => void
  restriction: string | null
  previous?: PlanTask
  close: () => void
  edit: (field?: EditField) => void
  resume?: EditField
  countPartId?: string
  remove: () => void
  open: (id: string) => void
  back: () => void
  onProgress: (id: string, value: number) => void
  status: (next: TaskStatus) => void
}

export default function Inspector({
  dates,
  item: t,
  forecast,
  onTryDates,
  assist,
  follow,
  sharedProject,
  lookup,
  editable,
  pending,
  message,
  retry,
  restriction,
  previous,
  close,
  edit,
  resume,
  countPartId,
  remove,
  open,
  back,
  status,
  onProgress,
}: Props) {
  const msg = useLanguage()

  const tr = msg
  const { settings } = useDisplay()
  const before = t.dependsOn.map((id) => lookup.byId.get(id)!).filter(Boolean)
  const after = lookup.next.get(t.id) ?? []
  const waiting = waitingFor(t, lookup)
  const obstacle = restriction ?? cardAction(t, lookup, tr)
  const people = t.assigneeIds.map((id) => lookup.people.get(id)?.name ?? id)
  const period = lookup.periods.get(t.periodId)
  const goal = lookup.goals.get(t.goalId)
  const returnField = useRef<HTMLButtonElement>(null)
  const detail = useRef<HTMLDivElement>(null)
  const returnFromDates = useRef<HTMLButtonElement>(null)
  const previousScroll = useRef<number | null>(null)
  const [selectedStep, pickStep] = useState<string | undefined>()
  const selectedFromMethod = useRef(false)
  const hasTools = !!t.workflow
  type Pane = 'tools' | 'facts' | 'links' | 'discussion' | 'forecast' | 'method'
  const [pane, show] = useState<Pane | undefined>(() =>
    resume === 'links'
      ? 'links'
      : resume && ['people', 'start', 'due', 'repeat', 'goal', 'effort'].includes(resume)
        ? 'facts'
        : undefined,
  )
  const lastPane = useRef(pane)
  const priorPosition = useRef({ main: 0, tools: 0 })
  const returnToTools = useRef(!!pane && hasTools)
  function stepOut() {
    show(pane !== 'tools' && returnToTools.current ? 'tools' : undefined)
  }
  const heading = useRef<HTMLButtonElement>(null)
  const titles = {
    tools: tr('Chi tiết công việc'),
    forecast: tr('Dự báo'),
    method: tr('Chi tiết quy trình'),
    facts: tr('Người và lịch'),
    links: tr('Việc liên quan'),
    discussion: tr('Thảo luận'),
  }
  const inDates = !!dates
  function more(part: Pane) {
    returnToTools.current = pane === 'tools'
    priorPosition.current[returnToTools.current ? 'tools' : 'main'] =
      detail.current?.closest('.pt-sheet')?.scrollTop ?? 0
    show(part)
  }
  // Keep a single sheet and its unposted reply mounted. Return to the exact
  // row and scroll offset rather than reopening the detail from scratch.
  useLayoutEffect(() => {
    const from = lastPane.current
    if (pane === from) return
    lastPane.current = pane
    const sheet = detail.current?.closest('.pt-sheet')
    if (!sheet) return
    if (pane && !(pane === 'tools' && from && returnToTools.current)) {
      sheet.scrollTop = 0
      heading.current?.focus({ preventScroll: true })
    } else {
      sheet.scrollTop = priorPosition.current[pane === 'tools' ? 'tools' : 'main']
      if (selectedFromMethod.current) {
        selectedFromMethod.current = false
        const picker = sheet.querySelector<HTMLSelectElement>('.wf-current select')
        if (picker) {
          picker.focus({ preventScroll: true })
          picker.scrollIntoView({ block: 'nearest' })
          return
        }
      }
      const origin = sheet.querySelector<HTMLButtonElement>('[data-open-task="' + from + '"]')
      origin?.focus({ preventScroll: true })
      origin?.scrollIntoView({ block: 'nearest' })
    }
  }, [pane])
  useLayoutEffect(() => {
    const sheet = detail.current?.closest<HTMLElement>('.pt-sheet')
    if (!sheet) return
    if (inDates) {
      sheet.scrollTop = 0
      returnFromDates.current?.focus({ preventScroll: true })
    } else if (previousScroll.current !== null) {
      sheet.scrollTop = previousScroll.current
      previousScroll.current = null
      const target = sheet.querySelector<HTMLButtonElement>('.pg-pace-trial button:enabled')
      const destination = target ?? sheet
      destination.focus({ preventScroll: true })
      target?.scrollIntoView({ block: 'nearest' })
    }
  }, [inDates])
  useLayoutEffect(() => {
    returnField.current?.scrollIntoView({ block: 'nearest' })
  }, [resume])
  function field(key: EditField, label: string, content: ReactNode, enabled = true, icon = false) {
    if (!editable || !enabled) return content
    const name = tr('Sửa công việc') + ' · ' + label
    return (
      <button
        type="button"
        className="pg-fact-edit"
        disabled={pending}
        title={name}
        aria-label={icon || content === label ? name : undefined}
        ref={resume === key ? returnField : undefined}
        data-start-focus={resume === key || undefined}
        onClick={() => edit(key)}
      >
        <span>
          {key !== 'priority' && key !== 'tracking' && content !== label && (
            <span className="sr-only">{name} · </span>
          )}
          {content}
        </span>
        {!icon && <Pencil size={12} />}
      </button>
    )
  }
  const body = t,
    own = t.subtasks
  const hint = !body.subtasks && !t.workflow ? countHint(t.title) : undefined
  const estimate = forecast && (
    <PaceNote
      pace={forecast}
      pending={pending}
      onTryDates={
        onTryDates &&
        ((trial) => {
          previousScroll.current = detail.current?.closest('.pt-sheet')?.scrollTop ?? 0
          onTryDates(trial)
        })
      }
    />
  )
  const done = t.status === 'done'
  const actions = (
    <div className="pt-inspect-menu">
      {forecast && (
        <button type="button" data-open-task="forecast" onClick={() => more('forecast')}>
          <ChartNoAxesCombined size={17} />
          <span>
            {titles.forecast}
            {forecast.stepTitle !== undefined && (
              <>
                {' '}
                · <span data-user-content>{forecast.stepTitle}</span>
              </>
            )}
          </span>
          <small data-late={!!forecast.target && forecast.target < forecast.finish}>
            {forecast.target && forecast.target < forecast.finish && (
              <>
                <TriangleAlert size={14} />
                <span className="sr-only">
                  {tr('Muộn hơn hạn {0}.', timeLabel(forecast.target, tr.language))}
                </span>
              </>
            )}
            {timeLabel(forecast.finish, tr.language)}
          </small>
          <ChevronRight size={16} />
        </button>
      )}
      {t.workflow && (
        <button type="button" data-open-task="method" onClick={() => more('method')}>
          <Workflow size={17} />
          <span>{titles.method}</span>
          <ChevronRight size={16} />
        </button>
      )}
      <button type="button" data-open-task="facts" onClick={() => more('facts')}>
        <CalendarClock size={17} />
        <span>{titles.facts}</span>
        <small>
          {people.length > 0 && <span data-user-content>{people.join(', ')}</span>}
          {t.dueDate && <span>{timeLabel(t.dueDate, tr.language)}</span>}
        </small>
        <ChevronRight size={16} />
      </button>
      {(before.length + after.length + t.inputs.length + t.outputs.length > 0 || editable) && (
        <button type="button" data-open-task="links" onClick={() => more('links')}>
          <GitFork size={17} />
          <span>{titles.links}</span>
          <small>{before.length + after.length || ''}</small>
          <ChevronRight size={16} />
        </button>
      )}
      {sharedProject && (
        <button type="button" data-open-task="discussion" onClick={() => more('discussion')}>
          <MessageCircle size={17} />
          <span>{titles.discussion}</span>
          <ChevronRight size={16} />
        </button>
      )}
      {assist && (
        <button
          type="button"
          disabled={pending}
          onClick={assist}
          aria-label={editable ? tr('Điều chỉnh việc này với AI') : tr('Nhờ AI đề xuất')}
        >
          <WandSparkles size={17} />
          <span>{tr('Nhờ AI đề xuất')}</span>
          <ChevronRight size={16} />
        </button>
      )}
    </div>
  )
  const progress = t.subtasks ? metrics(t.subtasks, t.workflow).percent : null
  return (
    <BoardDialog
      title={inDates ? tr('Thử dời lịch') : pane ? titles[pane] : tr('Chi tiết {0}', t.title)}
      onBack={!inDates && pane ? stepOut : undefined}
      onClose={inDates ? () => returnFromDates.current?.click() : close}
      sheet
    >
      {dates && <GanttDates {...dates} back={returnFromDates} />}
      {pane && !inDates && (
        <SheetHeader name={titles[pane]} back={stepOut} backRef={heading} close={close} />
      )}
      <div className="pt-sheet-head" hidden={inDates || !!pane}>
        {previous ? (
          <button type="button" className="pt-prev" onClick={back}>
            <ArrowLeft size={15} />
            <span data-user-content>{previous.title}</span>
          </button>
        ) : (
          <span className="pt-detail-period">
            {field(
              'period',
              tr('Kỳ'),
              <span data-user-content>{period?.label}</span>,
              lookup.periods.size > 1,
            )}
          </span>
        )}
        <div>
          {editable && (
            <>
              <button
                type="button"
                className="pt-quiet"
                disabled={pending}
                onClick={() => edit('title')}
                aria-label={tr('Sửa')}
              >
                <Pencil size={15} />
                {tr('Sửa')}
              </button>
              <button
                type="button"
                className="pt-ghost pt-remove"
                disabled={pending}
                aria-label={tr('Xóa')}
                title={tr('Xóa')}
                onClick={remove}
              >
                <Trash2 size={16} />
              </button>
            </>
          )}
          <button
            type="button"
            className="pt-ghost"
            aria-label={tr('Đóng')}
            title={tr('Đóng')}
            onClick={close}
          >
            <X size={20} />
          </button>
        </div>
      </div>
      <div className="pt-sheet-content pt-inspector" ref={detail} hidden={inDates || !!pane}>
        <div className="pt-description">
          <div className="pt-description-state">
            {waiting.length ? (
              <button
                type="button"
                className="pt-link pt-open-blocker"
                onClick={() => (waiting.length === 1 ? open(waiting[0]) : more('links'))}
              >
                <CornerDownRight size={15} />
                <span>
                  {tr('Đang chờ {0}', '%task%')
                    .split(/(%task%)/)
                    .map((part, i) =>
                      part === '%task%' ? (
                        <span data-user-content key={i}>
                          {lookup.byId.get(waiting[0])?.title}
                        </span>
                      ) : (
                        part
                      ),
                    )}
                  {waiting.length > 1 && <small> +{waiting.length - 1}</small>}
                </span>
                <ChevronRight size={15} />
              </button>
            ) : (
              <StateMark task={t} lookup={lookup} />
            )}
            <span>
              {field(
                'priority',
                tr('Ưu tiên'),
                <>
                  <Flag size={13} /> <span className="sr-only">{tr('Ưu tiên')} · </span>
                  {score(t.priority)}/100
                </>,
              )}
            </span>
            {editable && !!body.subtasks?.length && (
              <span>
                {field(
                  'tracking',
                  tr('Cách theo dõi'),
                  t.workflow ? (
                    <Workflow size={17} />
                  ) : (
                    <>
                      <SlidersHorizontal size={14} aria-hidden />
                      {tr('Theo dõi')}
                    </>
                  ),
                  true,
                  !!t.workflow,
                )}
              </span>
            )}
          </div>
          <h2 data-user-content>{t.title}</h2>
          {t.description !== t.title && (
            <p>
              {field('description', tr('Mô tả'), <span data-user-content>{t.description}</span>)}
            </p>
          )}
        </div>
        {editable && !done && !own?.length && !t.workflow && (
          <button
            type="button"
            className="pg-track-shortcut"
            data-count={!!hint}
            ref={resume === 'tracking' ? returnField : undefined}
            data-start-focus={resume === 'tracking' || undefined}
            onClick={() => edit('tracking')}
            disabled={pending}
          >
            <SlidersHorizontal size={16} aria-hidden="true" />
            <span>
              {hint ? tr('Theo dõi {0} {1}', hint.steps, hint.unit) : tr('Chia nhỏ công việc')}
            </span>
            {hint ? <strong>0/{hint.steps}</strong> : <ChevronRight size={16} />}
          </button>
        )}
        {t.workflow && own?.length ? (
          <Steps
            countPartId={countPartId}
            parentTitle={t.title}
            context={{
              description: t.description,
              criteria: t.definitionOfDone,
              shared: !!sharedProject,
              selectedStep,
              pickStep,
            }}
            workflow={t.workflow}
            subtasks={own}
            locked={!!obstacle && !pending}
            pending={pending}
            onProgress={onProgress}
          />
        ) : (
          !!own?.length && (
            <Tracking
              countPartId={countPartId}
              heading={t.title}
              parts={own}
              locked={!!obstacle && !pending}
              pending={pending}
              onProgress={onProgress}
            />
          )
        )}
        {!t.workflow && t.subtasks && <Weights parts={t.subtasks} />}
        {editable &&
          !done &&
          body.subtasks &&
          !t.workflow &&
          (body.subtasks.length > 1 && !body.subtasks.some((p) => p.weight || p.minutes) ? (
            <button
              className="pg-track-shortcut pg-next-part"
              type="button"
              disabled={pending}
              onClick={() => edit('weights')}
              aria-haspopup="dialog"
            >
              <SlidersHorizontal size={16} />
              <span>{tr('Cách tính tiến độ')}</span>
              <ChevronRight size={15} />
            </button>
          ) : settings.workflows && suggestReview(body) ? (
            <button
              className="pg-track-shortcut pg-next-part"
              type="button"
              disabled={pending}
              onClick={() => edit('review')}
              aria-haspopup="dialog"
            >
              <GitBranchPlus size={16} />
              <span>{tr('Thêm bước duyệt')}</span>
              <ChevronRight size={15} />
            </button>
          ) : null)}
        {t.definitionOfDone !== t.title && (
          <div className="pt-condition">
            <h3>
              <CheckCheck size={18} />
              {t.workflow ? tr('Xong khi') : tr('Tiêu chí hoàn thành')}
            </h3>
            <p>
              {field(
                'criteria',
                tr('Tiêu chí hoàn thành'),
                <span data-user-content>{t.definitionOfDone}</span>,
              )}
            </p>
          </div>
        )}
        {hasTools ? (
          <div className="pt-inspect-menu">
            <button type="button" data-open-task="tools" onClick={() => more('tools')}>
              <CalendarClock size={17} />
              <span>{tr('Chi tiết')}</span>
              <small>
                {!!people.length && <span data-user-content>{people.join(', ')}</span>}
                {t.dueDate && <span>{timeLabel(t.dueDate, tr.language, false)}</span>}
                {forecast?.target && forecast.target < forecast.finish && (
                  <span className="pt-warn-pace">
                    <TriangleAlert size={14} />
                    <span className="sr-only">
                      {tr('Muộn hơn hạn {0}.', timeLabel(forecast.target, tr.language))}
                    </span>
                  </span>
                )}
              </small>
              <ChevronRight size={16} />
            </button>
          </div>
        ) : (
          actions
        )}
        <ReviewEntry task={t.id} />
      </div>
      {pane === 'tools' && (
        <div className="pt-sheet-content pt-inspector pt-inspect-sub">
          <strong data-user-content>{t.title}</strong>
          {actions}
        </div>
      )}
      {pane === 'forecast' && (
        <div className="pt-sheet-content pt-inspector pt-inspect-sub" hidden={inDates}>
          <strong data-user-content>{t.title}</strong>
          {estimate}
        </div>
      )}
      {pane === 'method' && t.workflow && t.subtasks && (
        <div className="pt-sheet-content pt-inspector pt-inspect-sub pt-method">
          <strong data-user-content>{t.workflow.title}</strong>
          <Weights parts={t.subtasks} workflow={t.workflow} />
          {t.workflow &&
            t.subtasks &&
            !t.subtasks.some((s) => s.weight || s.minutes) &&
            !t.workflow.nodes.some((n) => n.when) &&
            t.subtasks.length !== t.workflow.nodes.length && (
              <p className="wf-weight-hint">
                {tr('Mỗi việc con chiếm 1/{0} tổng tiến độ.', t.subtasks.length)}
              </p>
            )}
          {editable && !pending && t.workflow && (
            <div className="wf-actions wf-save-recipe">
              <LibraryLink
                dismiss={close}
                source={procedureTemplate(
                  extractProcedure(body),
                  tr.language,
                  t.workflow.nodes[0].instructions.slice(0, 460),
                )}
              />
            </div>
          )}
          <Steps
            compact
            outline={(id) => {
              selectedFromMethod.current = true
              pickStep(id)
              show(undefined)
            }}
            workflow={t.workflow}
            subtasks={own ?? []}
            parentTitle={t.workflow.title}
          />
        </div>
      )}
      {pane === 'facts' && (
        <div className="pt-sheet-content pt-inspector pt-inspect-sub">
          <strong data-user-content>{t.title}</strong>
          <dl className="pt-facts">
            <div>
              <dt>
                <Users size={15} />
                {tr('Phụ trách')}
              </dt>
              <dd>
                {field(
                  'people',
                  tr('Phụ trách'),
                  people.length ? (
                    <span data-user-content>{people.join(', ')}</span>
                  ) : lookup.people.size ? (
                    tr('Chưa phân công')
                  ) : (
                    tr('Bạn')
                  ),
                  lookup.people.size > 0,
                )}
              </dd>
            </div>
            {t.startDate && (
              <div>
                <dt>
                  <CalendarDays size={15} />
                  {tr('Ngày bắt đầu')}
                </dt>
                <dd>
                  {field(
                    'start',
                    tr('Ngày bắt đầu'),
                    new Intl.DateTimeFormat(tr.language, {
                      dateStyle: 'medium',
                      timeZone: 'UTC',
                    }).format(new Date(t.startDate)),
                  )}
                </dd>
              </div>
            )}
            <div>
              <dt>
                <CalendarDays size={15} />
                {tr('Hạn')}
              </dt>
              <dd>
                {field(
                  'due',
                  tr('Hạn'),
                  <>
                    {t.dueDate ? timeLabel(t.dueDate, tr.language) : '—'}
                    {t.repeat &&
                      ' · ' + (t.repeat === 'weekly' ? tr('Hằng tuần') : tr('Hằng ngày'))}
                    {previous && period ? ' · ' + period.label : ''}
                  </>,
                )}
              </dd>
            </div>
            <div>
              <dt>
                <Clock3 size={15} />
                {tr('Ước lượng')}
              </dt>
              <dd>
                {field(
                  'effort',
                  tr('Ước lượng'),
                  t.effortMinutes === null ? '—' : duration(t.effortMinutes, tr.language),
                )}
              </dd>
            </div>
            <div>
              <dt>
                <Target size={15} />
                {tr('Mục tiêu')}
              </dt>
              <dd>
                {field(
                  'goal',
                  tr('Mục tiêu của việc'),
                  <span data-user-content>{goal?.name}</span>,
                  lookup.goals.size > 1,
                )}
              </dd>
            </div>
          </dl>
        </div>
      )}
      {pane === 'links' && (
        <div className="pt-sheet-content pt-inspector pt-inspect-sub">
          <strong data-user-content>{t.title}</strong>
          <div className="pg-task-actions">
            {editable && !before.length && !done && lookup.byId.size > 1 && (
              <button
                type="button"
                className="pt-quiet"
                disabled={pending}
                ref={resume === 'links' ? returnField : undefined}
                data-start-focus={resume === 'links' || undefined}
                onClick={() => edit('links')}
                aria-haspopup="dialog"
              >
                <GitFork size={16} />
                {tr('Việc nào cần xong trước?')}
              </button>
            )}
            {editable && (
              <button type="button" className="pt-quiet" disabled={pending} onClick={follow}>
                <GitBranchPlus size={16} />
                {tr('Thêm việc phụ thuộc')}
              </button>
            )}
          </div>
          {before.length > 0 && (
            <section>
              <h3>
                {field('links', tr('Việc cần xong trước'), tr('Việc cần xong trước'))}{' '}
                <small>
                  {before.length - waiting.length}/{before.length}
                </small>
              </h3>
              {before.map((item) => (
                <TaskReference key={item.id} item={item} lookup={lookup} open={open} />
              ))}
            </section>
          )}
          {!!(t.inputs.length + t.outputs.length) && (
            <div className="pt-io-pair">
              <IOList label={tr('Đầu vào')} items={t.inputs} preview={t.inputs.length === 0} />
              <IOList label={tr('Đầu ra')} items={t.outputs} preview={t.outputs.length === 0} />
            </div>
          )}
          {after.length > 0 && (
            <section>
              <h3>
                {tr('Công việc tiếp theo')} <small>{after.length}</small>
              </h3>
              {after.map((item) => (
                <TaskReference key={item.id} item={item} lookup={lookup} open={open} />
              ))}
            </section>
          )}
        </div>
      )}
      {sharedProject && (
        <div
          className="pt-sheet-content pt-inspector pt-inspect-sub"
          hidden={pane !== 'discussion'}
        >
          <Discussion key={sharedProject + ':' + t.id} project={sharedProject} task={t.id} />
        </div>
      )}
      <footer className="pt-sheet-foot" hidden={inDates || !!pane}>
        {message && (
          <p role="alert" className="form-error">
            {tr.message(message)}
            {retry && (
              <>
                {' '}
                <button type="button" disabled={pending} className="pt-link" onClick={retry}>
                  {tr('Thử lưu lại')}
                </button>
              </>
            )}
          </p>
        )}
        {obstacle && (!waiting.length || restriction) && (!pending || !t.subtasks) && (
          <p className="pt-blocking">{obstacle}</p>
        )}
        <div className="pt-sheet-tools">
          {progress !== null && (
            <span className="pt-parts-hint" role="status" data-done={done}>
              {pending
                ? tr('Đang lưu…')
                : done
                  ? tr('Đã xong')
                  : t.workflow
                    ? tr('Tiến độ chung · {0}%', progress)
                    : progress + '%'}
              <span className="pt-rollup" aria-hidden="true">
                <i style={{ width: progress + '%' }} />
              </span>
            </span>
          )}
          {!waiting.length && !t.subtasks && !done && !restriction && (
            <button
              className="pt-quiet"
              type="button"
              disabled={!!obstacle}
              onClick={() => status(t.status === 'todo' ? 'in_progress' : 'todo')}
            >
              {t.status === 'todo' ? (
                <>
                  <Play size={14} />
                  {tr('Bắt đầu')}
                </>
              ) : (
                <>
                  <Pause size={14} />
                  {tr('Tạm dừng')}
                </>
              )}
            </button>
          )}
          {t.subtasks ? (
            <button
              type="button"
              className="pt-quiet pt-close-detail"
              aria-label={tr('Đóng chi tiết')}
              disabled={pending}
              onClick={close}
            >
              {tr('Đóng')}
            </button>
          ) : (
            <button
              className="primary-action"
              disabled={!!obstacle || pending}
              type="button"
              onClick={() => status(done ? 'todo' : 'done')}
            >
              {done ? (
                <>
                  <RotateCcw size={15} />
                  {tr('Mở lại')}
                </>
              ) : (
                <>
                  <Check size={16} />
                  {tr('Đánh dấu xong')}
                </>
              )}
            </button>
          )}
        </div>
      </footer>
    </BoardDialog>
  )
}
