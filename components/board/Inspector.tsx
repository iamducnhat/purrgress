import { useLayoutEffect, useRef, type ReactNode } from 'react'
import type { EditField } from './TaskRow'
import { Steps } from '../workflow/Steps'
import { LibraryLink } from '../templates/LibraryLink'
import { extractProcedure } from '@/lib/workflow'
import { procedureTemplate } from '@/lib/templates'
import { progressLabel } from '@/lib/progress-label'
import { useLanguage } from '@/components/Language'
import Tracking from './Tracking'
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
import { score } from '@/lib/priority'
import { waitingFor } from './view'
import BoardDialog from './BoardDialog'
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
  remove: () => void
  open: (id: string) => void
  back: () => void
  onProgress: (id: string, value: number) => void
  status: (next: TaskStatus) => void
}

export default function Inspector({
  item: t,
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
  remove,
  open,
  back,
  status,
  onProgress,
}: Props) {
  const tr = useLanguage()
  const before = t.dependsOn.map((id) => lookup.byId.get(id)!).filter(Boolean)
  const after = lookup.next.get(t.id) ?? []
  const waiting = waitingFor(t, lookup)
  const obstacle = restriction ?? cardAction(t, lookup, tr)
  const people = t.assigneeIds.map((id) => lookup.people.get(id)?.name ?? id)
  const period = lookup.periods.get(t.periodId)
  const goal = lookup.goals.get(t.goalId)
  const returnField = useRef<HTMLButtonElement>(null)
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
          <span className="sr-only">{name} · </span>
          {content}
        </span>
        <Pencil size={12} />
      </button>
    )
  }
  const done = t.status === 'done'
  const progress = t.subtasks ? metrics(t.subtasks).percent : null
  return (
    <BoardDialog title={tr('Chi tiết {0}', t.title)} onClose={close} sheet>
      <div className="pt-sheet-head">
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
      <div className="pt-sheet-content pt-inspector">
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
          </div>
          <h2>{t.title}</h2>
          {t.description !== t.title && <p>{field('description', tr('Mô tả'), t.description)}</p>}
        </div>
        {t.workflow && t.subtasks ? (
          <Steps
            workflow={t.workflow}
            subtasks={t.subtasks}
            locked={!!obstacle && !pending}
            pending={pending}
            onProgress={onProgress}
          />
        ) : (
          t.subtasks && (
            <Tracking
              parts={t.subtasks}
              locked={!!obstacle && !pending}
              pending={pending}
              onProgress={onProgress}
            />
          )
        )}
        {t.workflow && t.subtasks && t.subtasks.length !== t.workflow.nodes.length && (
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
        {sharedProject && (
          <Discussion key={sharedProject + ':' + t.id} project={sharedProject} task={t.id} />
        )}
      </div>
      <footer className="pt-sheet-foot">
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
