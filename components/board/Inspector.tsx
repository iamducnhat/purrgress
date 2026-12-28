import { Weights } from '../workflow/Weights'
import { useLayoutEffect, useRef, type ReactNode } from 'react'
import type { EditField } from './TaskRow'
import { Steps } from '../workflow/Steps'
import { LibraryLink } from '../templates/LibraryLink'
import { extractProcedure } from '@/lib/workflow'
import { procedureTemplate } from '@/lib/templates'
import { progressLabel } from '@/lib/progress-label'
import { useLanguage } from '@/components/Language'
import Tracking from './Tracking'
import {ReviewEntry} from '../evidence/Entry'
import Discussion from '../cloud/Discussion'
import { metrics } from '@/lib/subtasks'
import { duration } from '@/lib/duration'
import {
  ArrowLeft,
  ArrowUpRight,
  CalendarDays,
  Check,
  CheckCheck,
  Clock3,
  CornerDownRight,
  Flag,
  Pause,
  Pencil,
  Play,
  GitBranchPlus,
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
import { SlidersHorizontal,ChevronRight } from 'lucide-react'
import {PaceNote} from './Pace'
import type { Pace, PaceTrial } from '@/lib/pace'
import { countHint, suggestReview } from '@/lib/task-presets'
import { useDisplay } from '../Display'
import { score } from '@/lib/priority'
import { waitingFor } from './view'
import BoardDialog from './BoardDialog'
import GanttDates, { type DateEditorProps } from './GanttDates'
import { IOList, StateMark } from './TaskRow'

export function TaskReference({
  item,
  lookup,
  open,
}: {
  item: PlanTask
  lookup: BoardIndex
  open: (id: string) => void
}) {
  const tr = useLanguage()
  const progress = progressLabel(item, tr)
  return (
    <button type="button" className="pt-reference board-link" onClick={() => open(item.id)}>
      <span>
        <strong>{item.title}</strong>
        <small>
          {[
            progress?.text ?? lookup.periods.get(item.periodId)?.label,
            ...item.assigneeIds.map((id) => lookup.people.get(id)?.name),
          ].join(' · ')}
        </small>
      </span>
      <StateMark task={item} lookup={lookup} />
      <ArrowUpRight size={15} />
    </button>
  )
}

type Props = {
  dates?: DateEditorProps
  forecast?:Pace|null
  onTryDates?: (trial: PaceTrial) => void
  follow: () => void
  assist?: () => void
  sharedProject?: string
  item: PlanTask
  lookup: BoardIndex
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
  const tr = useLanguage()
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
  const inDates = !!dates
  useLayoutEffect(() => {
    const sheet = detail.current?.closest<HTMLElement>('.pt-sheet')
    if (!sheet) return
    if (inDates) {
      sheet.scrollTop = 0
      returnFromDates.current?.focus({ preventScroll: true })
    } else if (previousScroll.current !== null) {
      sheet.scrollTop = previousScroll.current
      previousScroll.current = null
      const target = detail.current?.querySelector<HTMLButtonElement>('.pg-pace-trial button:enabled')
      const destination = target ?? sheet
      destination.focus({ preventScroll: true })
      target?.scrollIntoView({ block: 'nearest' })
    }
  }, [inDates])
  useLayoutEffect(() => {
    returnField.current?.scrollIntoView({ block: 'nearest' })
  }, [resume])
  function field(key: EditField, label: string, content: ReactNode, enabled = true) {
    if (!editable || !enabled) return content
    const name = tr('Sửa công việc') + ' · ' + label
    return (
      <button
        type="button"
        className="pg-fact-edit"
        disabled={pending}
        title={name}
        ref={resume === key ? returnField : undefined}
        data-start-focus={resume === key || undefined}
        onClick={() => edit(key)}
      >
        <span>
          {key!=='priority'&&key!=='tracking'&&<span className="sr-only">{name} · </span>}
          {content}
        </span>
        <Pencil size={12} />
      </button>
    )
  }
  const hint = !t.subtasks&&!t.workflow?countHint(t.title):undefined
  const estimate = forecast && <PaceNote pace={forecast} pending={pending}
    onTryDates={onTryDates && ((trial) => {
      previousScroll.current = detail.current?.closest('.pt-sheet')?.scrollTop ?? 0
      onTryDates(trial)
    })} />
  const done = t.status === 'done'
  const progress = t.subtasks ? metrics(t.subtasks, t.workflow).percent : null
  return (
    <BoardDialog title={inDates ? tr('Thử dời lịch') : tr('Chi tiết {0}', t.title)}
      onClose={inDates ? () => returnFromDates.current?.click() : close} sheet>
      {dates && <GanttDates {...dates} back={returnFromDates} />}
      <div className="pt-sheet-head" hidden={inDates}>
        {previous ? (
          <button type="button" className="pt-prev" onClick={back}>
            <ArrowLeft size={15} />
            <span>{previous.title}</span>
          </button>
        ) : (
          <span className="pt-detail-period">
            {field('period', tr('Kỳ'), period?.label, lookup.periods.size > 1)}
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
      <div className="pt-sheet-content pt-inspector" ref={detail} hidden={inDates}>
        <div className="pt-description">
          <div className="pt-description-state">
            <StateMark task={t} lookup={lookup} />
            <span>
              {field(
                'priority',
                tr('Ưu tiên'),
                <>
                  <Flag size={13} /> {tr('Ưu tiên')} · {score(t.priority)}/100
                </>,
              )}
            </span>
            {editable && !!t.subtasks?.length && (
              <span>
                {field('tracking', tr('Cách theo dõi'), <>
                  <SlidersHorizontal size={14} aria-hidden />
                  {t.workflow ? tr('Quy trình') : tr('Cách theo dõi')}
                </>)}
              </span>
            )}
          </div>
          <h2>{t.title}</h2>
          {t.description !== t.title && <p>{field('description', tr('Mô tả'), t.description)}</p>}
        </div>
        {editable&&!done&&!t.subtasks&&<button type="button" className="pg-track-shortcut" data-count={!!hint}
          ref={resume==='tracking'?returnField:undefined} data-start-focus={resume==='tracking'||undefined}
          onClick={()=>edit('tracking')} disabled={pending}>
          <SlidersHorizontal size={16} aria-hidden="true"/>
          <span>{hint?tr('Theo dõi {0} {1}',hint.steps,hint.unit):tr('Chia nhỏ công việc')}</span>
          {hint?<strong>0/{hint.steps}</strong>:<ChevronRight size={16}/>}
        </button>}
        {forecast?.stepTitle !== undefined && estimate}
        {t.workflow && t.subtasks ? (
          <Steps
            countPartId={countPartId}
            parentTitle={t.title}
            workflow={t.workflow}
            subtasks={t.subtasks}
            locked={!!obstacle && !pending}
            pending={pending}
            onProgress={onProgress}
          />
        ) : (
          t.subtasks && (
            <Tracking
              countPartId={countPartId}
              heading={t.title}
              parts={t.subtasks}
              locked={!!obstacle && !pending}
              pending={pending}
              onProgress={onProgress}
            />
          )
        )}
        {sharedProject && t.workflow && t.subtasks?.some(part => part.kind === 'choice') && (
          <p className="wf-weight-hint">{tr('Chọn ở đây chỉ cập nhật quy trình. Đồng đội xác nhận riêng trong phần Minh chứng.')}</p>
        )}
        {forecast?.stepTitle === undefined && estimate}
        {t.subtasks && <Weights parts={t.subtasks} workflow={t.workflow} />}
        {editable && !done && t.subtasks && !t.workflow && (
          t.subtasks.length>1 && !t.subtasks.some(p=>p.weight||p.minutes) ? (
            <button className="pg-track-shortcut pg-next-part" type="button" disabled={pending}
              onClick={()=>edit('weights')} aria-haspopup="dialog">
              <SlidersHorizontal size={16}/><span>{tr('Cách tính tiến độ')} · {tr('Chia đều từng phần')}</span><ChevronRight size={15}/>
            </button>
          ) : settings.workflows && suggestReview(t) ? (
            <button className="pg-track-shortcut pg-next-part" type="button" disabled={pending}
              onClick={()=>edit('review')} aria-haspopup="dialog">
              <GitBranchPlus size={16}/><span>{tr('Thêm bước duyệt mà vẫn giữ phần đã làm')}</span><ChevronRight size={15}/>
            </button>
          ) : null
        )}
        {t.workflow && t.subtasks && !t.subtasks.some(s=>s.weight || s.minutes) && !t.workflow.nodes.some(n=>n.when) && t.subtasks.length !== t.workflow.nodes.length && (
          <p className="wf-weight-hint">
            {tr('Mỗi việc con chiếm 1/{0} tổng tiến độ.', t.subtasks.length)}
          </p>
        )}
        {editable && !pending && t.workflow && (
          <div className="wf-actions wf-save-recipe">
            <LibraryLink
              source={procedureTemplate(
                extractProcedure(t),
                tr.language,
                t.workflow.nodes[0].instructions.slice(0, 460),
              )}
            />
          </div>
        )}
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
                people.join(', ') || (lookup.people.size ? tr('Chưa phân công') : tr('Bạn')),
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
                  {t.dueDate ? timeLabel(t.dueDate, tr.language) : tr('Chưa đặt hạn')}
                  {t.repeat && ' · ' + (t.repeat === 'weekly' ? tr('Hằng tuần') : tr('Hằng ngày'))}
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
                t.effortMinutes === null
                  ? tr('Chưa ước lượng')
                  : duration(t.effortMinutes, tr.language),
              )}
            </dd>
          </div>
          <div>
            <dt>
              <Target size={15} />
              {tr('Mục tiêu của việc')}
            </dt>
            <dd>{field('goal', tr('Mục tiêu của việc'), goal?.name, lookup.goals.size > 1)}</dd>
          </div>
        </dl>
        <div className="pg-task-actions">
          {editable && (
            <button type="button" className="pt-quiet" disabled={pending} onClick={follow}>
              <GitBranchPlus size={16} />
              {tr('Thêm việc phụ thuộc')}
            </button>
          )}
          {assist && (
            <button type="button" className="pt-quiet" disabled={pending} onClick={assist}>
              <WandSparkles size={15} />
              {tr('Điều chỉnh việc này với AI')}
            </button>
          )}
        </div>
        {t.definitionOfDone !== t.title && (
          <div className="pt-condition">
            <h3>
              <CheckCheck size={17} />
              {tr('Tiêu chí hoàn thành')}
            </h3>
            <p>{field('criteria', tr('Tiêu chí hoàn thành'), t.definitionOfDone)}</p>
          </div>
        )}
        {before.length > 0 && (
          <section>
            <h3>
              {tr('Việc cần xong trước')}{' '}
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
            <IOList label={tr('Đầu vào')} items={t.inputs} />
            <IOList label={tr('Đầu ra')} items={t.outputs} />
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
        <ReviewEntry task={t.id}/>
        {sharedProject && (
          <Discussion key={sharedProject + ':' + t.id} project={sharedProject} task={t.id} />
        )}
      </div>
      <footer className="pt-sheet-foot" hidden={inDates}>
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
        {obstacle && (!pending || !t.subtasks) && <p className="pt-blocking">{obstacle}</p>}
        <div className="pt-sheet-tools">
          {progress !== null && (
            <span className="pt-parts-hint" role="status" data-done={done}>
              {pending
                ? tr('Đang lưu…')
                : done
                  ? tr('Đã xong mọi phần')
                  : t.workflow
                    ? tr('Tiến độ chung · {0}%', progress)
                    : tr('{0}% hoàn thành', progress)}
              <span className="pt-rollup" aria-hidden="true">
                <i style={{ width: progress + '%' }} />
              </span>
            </span>
          )}
          {waiting.length > 0 ? (
            <button className="pt-quiet" type="button" onClick={() => open(waiting[0])}>
              <CornerDownRight size={15} />
              {tr('Xem việc cần làm')}
            </button>
          ) : (
            !t.subtasks &&
            !done &&
            !restriction && (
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
            )
          )}
          {t.subtasks ? (
            <button
              type="button"
              className="pt-quiet pt-close-detail"
              disabled={pending}
              onClick={close}
            >
              {tr('Đóng chi tiết')}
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
