import { useLanguage } from '@/components/Language'
import { progressLabel } from '@/lib/progress-label'
import { metrics } from '@/lib/subtasks'
import type { Pace } from '@/lib/pace'
import { ChartNoAxesCombined, ListChecks, SlidersHorizontal } from 'lucide-react'
import { duration } from '@/lib/duration'
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  CheckCheck,
  CalendarDays,
  ChevronRight,
  Pencil,
  CircleDashed,
  CircleCheck,
  CircleDot,
  CirclePause,
  Clock3,
  CornerDownRight,
  LockKeyhole,
  Minus,
  SignalHigh,
  SignalLow,
  SignalMedium,
  Square,
} from 'lucide-react'
import type { PlanTask, PlanTaskIO } from '@/lib/types'
import { cardAction, timeLabel, type BoardIndex } from './board-logic'
import { tintFor } from './overview-data'
import { allColumns, type VisibleColumns } from '@/lib/display'
import { score } from '@/lib/priority'
import { initials, isLate, taskState, waitingFor } from './view'

const flags = { P0: SignalHigh, P1: SignalMedium, P2: SignalLow }
export const statusIcons = {
  ready: CircleDashed,
  in_progress: CircleDot,
  blocked: CirclePause,
  done: CircleCheck,
}
const labels = { ready: 'Sẵn sàng', in_progress: 'Đang làm', blocked: 'Đang chờ', done: 'Đã xong' }

export function StateMark({
  task,
  lookup,
  compact,
}: {
  task: PlanTask
  lookup: BoardIndex
  compact?: boolean
}) {
  const tr = useLanguage()
  const value = taskState(task, lookup)
  const Icon = statusIcons[value]
  return (
    <span
      className="pt-state"
      data-state={value}
      title={compact ? tr.message(labels[value]) : undefined}
    >
      <Icon size={15} />
      {compact ? (
        <span className="visually-hidden">{tr.message(labels[value])}</span>
      ) : (
        tr.message(labels[value])
      )}
    </span>
  )
}

export function IOList({
  label,
  items,
  preview = false,
}: {
  label: string
  items: PlanTaskIO[]
  preview?: boolean
}) {
  const tr = useLanguage()
  if (!items.length && preview) return null
  const shown = preview ? items.slice(0, 2) : items
  return (
    <section className="pt-io">
      <div className="pt-section-title">
        {label} <span>{items.length}</span>
      </div>
      {shown.length ? (
        <ul>
          {shown.map((item, i) => (
            <li key={i}>
              <strong data-user-content>{item.title}</strong>
              <p data-user-content>{item.details}</p>
            </li>
          ))}
        </ul>
      ) : (
        <p>{tr('Chưa có mục nào.')}</p>
      )}
      {items.length > shown.length && <small>{tr('+{0} mục', items.length - shown.length)}</small>}
    </section>
  )
}

export type EditField =
  | 'tracking'
  | 'weights'
  | 'review'
  | 'links'
  | 'title'
  | 'priority'
  | 'effort'
  | 'people'
  | 'due'
  | 'repeat'
  | 'start'
  | 'goal'
  | 'period'
  | 'description'
  | 'criteria'
type EditTask = (field: EditField) => void

function EditCell({
  label,
  open,
  pending,
}: {
  label: string
  open: () => void
  pending?: boolean
}) {
  return (
    <button
      type="button"
      className="pg-edit-cell"
      disabled={pending}
      title={label}
      aria-label={label}
      aria-haspopup="dialog"
      onClick={open}
    />
  )
}

export function Owners({
  task,
  lookup,
  edit,
  pending,
}: {
  task: PlanTask
  lookup: BoardIndex
  edit?: EditTask
  pending?: boolean
}) {
  const tr = useLanguage()
  const names = task.assigneeIds
    .map((id) => lookup.people.get(id)?.name)
    .filter((name): name is string => !!name)
  const pen = edit && lookup.people.size > 0 && (
    <EditCell
      pending={pending}
      label={[
        tr('Sửa công việc'),
        task.title,
        tr('Phụ trách'),
        names.join(', ') || tr('Chưa giao'),
      ].join(' · ')}
      open={() => edit('people')}
    />
  )
  if (!names.length)
    return (
      <span className="pt-owners no-owner">
        {pen}
        {lookup.people.size ? tr('Chưa giao') : tr('Bạn')}
      </span>
    )
  return (
    <span className="pt-owners" title={names.join(', ')}>
      {pen}
      <span className="pt-owner-stack" data-user-content aria-hidden="true">
        {names.slice(0, 2).map((name, i) => (
          <span
            className="pt-avatar"
            key={i}
            data-tint={(lookup.people.get(task.assigneeIds[i])?.index ?? 0) % 3}
            data-person-tone={tintFor(lookup.people.get(task.assigneeIds[i])?.index)}
          >
            {initials(name)}
          </span>
        ))}
      </span>
      <span className="pt-owner-names" data-user-content>
        {names[0]}
      </span>
      {names.length > 1 && (
        <>
          <span aria-hidden="true" className="pt-owner-more">
            +{names.length - 1}
          </span>
          <span className="visually-hidden">{', ' + names.slice(1).join(', ')}</span>
        </>
      )}
    </span>
  )
}

export function TaskTick({
  task,
  lookup,
  restricted,
  onToggle,
  onOpen,
}: {
  task: PlanTask
  lookup: BoardIndex
  restricted: string | null
  onOpen: (id: string) => void
  onToggle: () => void
}) {
  const tr = useLanguage()
  const problem = restricted ?? cardAction(task, lookup, tr)
  const info = task.subtasks ? metrics(task.subtasks, task.workflow) : null
  const first = waitingFor(task, lookup)[0]
  const linear = task.subtasks?.length === 1 && task.subtasks[0].kind === 'slider'
  return info ? (
    <button
      type="button"
      className="pt-tick pt-parts-open"
      title={problem ?? tr('Xem tiến độ từng phần')}
      aria-haspopup="dialog"
      aria-label={tr('Tiến độ của {0}, {1}%', task.title, info.percent)}
      onClick={() => onOpen(task.id)}
    >
      {first ? (
        <LockKeyhole size={16} />
      ) : info.done === info.total ? (
        <Check size={19} />
      ) : linear ? (
        <SlidersHorizontal size={18} />
      ) : (
        <ListChecks size={19} />
      )}
    </button>
  ) : (
    <label
      className="pt-tick"
      title={problem ?? (task.status === 'done' ? tr('Mở lại') : tr('Đánh dấu xong'))}
    >
      <input
        type="checkbox"
        checked={task.status === 'done'}
        disabled={!!problem}
        aria-label={
          task.status === 'done'
            ? tr('Mở lại “{0}”', task.title)
            : tr('Đánh dấu xong “{0}”', task.title)
        }
        onChange={onToggle}
      />
      <span aria-hidden="true">
        {task.status === 'done' ? (
          <Check size={14} strokeWidth={2.6} />
        ) : first ? (
          <LockKeyhole size={12} />
        ) : null}
      </span>
    </label>
  )
}

export function WaitingLink({
  waiting,
  lookup,
  onOpen,
  inline = false,
}: {
  inline?: boolean
  waiting: string[]
  lookup: BoardIndex
  onOpen: (id: string) => void
}) {
  const tr = useLanguage()
  const first = lookup.byId.get(waiting[0])
  if (!first) return null
  const contact = first.assigneeIds.map((id) => lookup.people.get(id)?.name).filter(Boolean)
  return (
    <button
      type="button"
      className="pt-waiting"
      aria-haspopup="dialog"
      onClick={() => onOpen(first.id)}
      title={[first.title, contact.join(', ')].filter(Boolean).join(' · ')}
    >
      <CornerDownRight size={14} />
      <span>
        {inline && (
          <bdi className="pt-prior" aria-hidden data-user-content>
            {first.title}
          </bdi>
        )}
        <bdi className={inline ? 'pt-prior-label' : undefined}>
          {(contact.length ? tr('Chờ {0} · “{1}”', '%owner%', '%task%') : tr('Chờ “{0}”', '%task%'))
            .split(/(%owner%|%task%)/)
            .map((chunk, i) =>
              chunk === '%task%' ? (
                <bdi key={i} data-user-content>
                  {first.title}
                </bdi>
              ) : chunk === '%owner%' ? (
                <bdi key={i}>
                  <bdi data-user-content>{contact[0]}</bdi>
                  {contact.length > 1 ? ' +' + (contact.length - 1) : ''}
                </bdi>
              ) : (
                chunk
              ),
            )}
        </bdi>
        {waiting.length > 1 && (
          <>
            {' '}
            <bdi className={inline ? 'visually-hidden' : undefined}>
              {tr('và {0} việc khác', waiting.length - 1)}
            </bdi>
            {inline && <bdi aria-hidden>+{waiting.length - 1}</bdi>}
          </>
        )}
      </span>
      <ArrowUpRight size={13} />
    </button>
  )
}

export default function TaskRow({
  task,
  lookup,
  onOpen,
  onToggle,
  edit,
  pending,
  showPeriod,
  compact = false,
  showStateLabel = false,
  count,
  forecast,
  showGoal = true,
  columns = allColumns,
  priorityAlways = false,
  restricted,
  expanded,
  today,
}: {
  restricted: string | null
  showPeriod: boolean
  compact?: boolean
  showStateLabel?: boolean
  count?: import('@/lib/task-presets').CountHint
  forecast?: Pace
  showGoal?: boolean
  columns?: VisibleColumns
  priorityAlways?: boolean
  expanded: boolean
  today: string
  task: PlanTask
  lookup: BoardIndex
  onOpen: (id: string) => void
  edit?: EditTask
  pending?: boolean
  onToggle: () => void
}) {
  const tr = useLanguage()
  const goal = lookup.goals.get(task.goalId)
  const waiting = waitingFor(task, lookup)
  const info = task.subtasks ? metrics(task.subtasks, task.workflow) : null
  const label = progressLabel(task, tr)
  const value = score(task.priority)
  const Flag = flags[value >= 75 ? 'P0' : value < 50 ? 'P2' : 'P1']
  const priorityName = tr('Ưu tiên') + ' · ' + value + '/100'
  const late = isLate(task, today)
  const field = (key: EditField, name: string) =>
    edit && (
      <EditCell
        pending={pending}
        label={[tr('Sửa công việc'), task.title, name].join(' · ')}
        open={() => edit(key)}
      />
    )
  const priority = (
    <>
      {field('priority', priorityName)}
      <Flag size={16} strokeWidth={2.6} />
      {compact && tr('Ưu tiên') + ' '}
      <bdi data-user-content>{value}</bdi>
    </>
  )
  const effort =
    task.effortMinutes === null ? null : (
      <>
        <Clock3 size={13} />
        <bdi data-user-content>{duration(task.effortMinutes, tr.language)}</bdi>
      </>
    )
  const estimate = field(
    'effort',
    tr('Ước lượng') +
      ' · ' +
      (task.effortMinutes === null
        ? tr('Chưa ước lượng')
        : duration(task.effortMinutes, tr.language)),
  )
  return (
    <article
      className={'pt-task' + (expanded ? ' pt-expanded' : '')}
      data-state={taskState(task, lookup)}
      onClick={(e) => {
        if ((e.target as HTMLElement).closest('button,label,input,a')) return
        e.currentTarget
          .querySelector<HTMLButtonElement>('.board-card-open')
          ?.focus({ preventScroll: true })
        onOpen(task.id)
      }}
    >
      <TaskTick
        task={task}
        lookup={lookup}
        restricted={restricted}
        onOpen={onOpen}
        onToggle={onToggle}
      />
      <div className="pt-task-copy">
        <h3>
          <button
            type="button"
            className="board-card-open"
            aria-haspopup="dialog"
            onClick={() => onOpen(task.id)}
          >
            <bdi data-user-content>{task.title}</bdi>
          </button>
        </h3>
        {edit && count && (
          <button
            type="button"
            className="pg-count-inline"
            disabled={pending}
            aria-haspopup="dialog"
            onClick={() => edit('tracking')}
          >
            <SlidersHorizontal size={14} aria-hidden="true" />
            {tr('Theo dõi {0} {1}', count.steps, count.unit)}
            <ChevronRight size={14} aria-hidden="true" />
          </button>
        )}
        <div className="pt-task-meta">
          {((info && label) || forecast) && (
            <span className="pg-row-progress">
              {info && label && (
                <>
                  <span
                    className="pt-parts-inline"
                    title={[
                      label.detail,
                      info.total > 1
                        ? tr('{0}/{1} việc con đã xong', info.done, info.total)
                        : label.text,
                      info.percent + '%',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  >
                    <span aria-hidden="true">
                      <i style={{ width: info.percent + '%' }} />
                    </span>
                    {label.detail && <span className="visually-hidden">{label.detail}</span>}
                    <bdi>
                      {label.text === tr('{0}/{1} việc con đã xong', info.done, info.total) ? (
                        <>
                          <span aria-hidden="true">{info.done}/{info.total}</span>
                          <span className="visually-hidden">{label.text}</span>
                        </>
                      ) : label.text}
                    </bdi>
                  </span>
                  {label.pending && (
                    <span className="pg-check-due" title={tr('Chưa tích “{0}”', label.pending)}>
                      <Square size={12} aria-hidden="true" />
                      <bdi>
                        <span className="visually-hidden">{tr('Chưa tích “{0}”', label.pending)}</span>
                        <span aria-hidden="true">{label.pending}</span>
                      </bdi>
                    </span>
                  )}
                </>
              )}
              {forecast && (
                <span
                  className="pg-row-forecast"
                  title={tr('Với tốc độ này, có thể xong ngày {0}', timeLabel(forecast.finish, tr.language, true))}
                  data-late={!!forecast.target && forecast.target < forecast.finish}
                >
                  <ChartNoAxesCombined size={14} aria-hidden="true" />
                  <time dateTime={forecast.finish}>
                    {tr('Dự kiến xong {0}', timeLabel(forecast.finish, tr.language, false))}
                  </time>
                </span>
              )}
            </span>
          )}
          {showPeriod && <span data-user-content>{lookup.periods.get(task.periodId)?.label}</span>}
          {showGoal && <span data-user-content>{goal?.name}</span>}
          {compact && task.status === 'in_progress' && !info && (
            <span>
              <CircleDot size={13} />
              {tr('Đang làm')}
            </span>
          )}
          {compact && columns.due && (task.startDate || task.dueDate) && (
            <span className="pt-compact-stat" data-late={late}>
              {field(task.dueDate ? 'due' : 'start', task.dueDate ? tr('Hạn') : tr('Ngày bắt đầu'))}
              <CalendarDays size={13} />
              {late && tr('Quá hạn') + ' · '}
              {task.startDate && (
                <time data-user-content dateTime={task.startDate}>
                  {timeLabel(task.startDate, tr.language, false)}
                </time>
              )}
              {task.startDate && task.dueDate && ' – '}
              {task.dueDate && (
                <time data-user-content dateTime={task.dueDate}>
                  {timeLabel(task.dueDate, tr.language, false)}
                </time>
              )}
            </span>
          )}
          {columns.priority &&
            (!compact || priorityAlways || task.priority !== 'P1' || task.urgency) && (
              <span
                className="pt-compact-stat"
                title={priorityName}
                role={edit ? undefined : 'img'}
                aria-label={edit ? undefined : priorityName}
              >
                {priority}
              </span>
            )}
          {columns.priority && task.urgency === 'urgent' && task.status !== 'done' && (
            <span className="pg-urgent-note">{tr('Gấp')}</span>
          )}
          {columns.estimate && effort && (
            <span className="pt-compact-stat">
              {estimate}
              {effort}
            </span>
          )}
          {!waiting.length && task.status !== 'done' && !!lookup.next.get(task.id)?.length && (
            <span className="pt-next-number" title={tr('Số việc cần đầu ra này')}>
              <CornerDownRight size={13} />{' '}
              <span className="visually-hidden">
                {tr('{0} việc tiếp theo', lookup.next.get(task.id)?.length)}
              </span>
              <span aria-hidden="true">{lookup.next.get(task.id)?.length}</span>{' '}
            </span>
          )}
        </div>
        <WaitingLink inline waiting={waiting} lookup={lookup} onOpen={onOpen} />
      </div>
      <StateMark task={task} lookup={lookup} compact={!showStateLabel} />
      {columns.priority && (
        <span
          className="pt-wide"
          title={priorityName}
          role={edit ? undefined : 'img'}
          aria-label={edit ? undefined : priorityName}
        >
          {priority}
        </span>
      )}
      {columns.estimate && (
        <span className="pt-wide">
          {estimate}
          {effort ?? <Minus size={14} aria-label={tr('Chưa ước lượng')} />}
        </span>
      )}
      {columns.owner && <Owners task={task} lookup={lookup} edit={edit} pending={pending} />}
      {columns.due && (
        <span
          className="pt-task-due"
          data-late={late}
          title={task.dueDate ? timeLabel(task.dueDate, tr.language) : tr('Chưa đặt hạn')}
        >
          {field(
            'due',
            tr('Hạn') +
              ' · ' +
              (task.dueDate ? timeLabel(task.dueDate, tr.language) : tr('Chưa đặt hạn')),
          )}
          {late && <small>{tr('Quá hạn')}</small>}
          {task.dueDate ? (
            <time data-user-content dateTime={task.dueDate}>
              {timeLabel(task.dueDate, tr.language, false)}
            </time>
          ) : (
            <Minus size={14} aria-label={tr('Chưa đặt hạn')} />
          )}
        </span>
      )}
      {edit ? (
        <button
          type="button"
          className="pg-edit-row pt-row-end"
          disabled={pending}
          aria-haspopup="dialog"
          aria-label={tr('Sửa “{0}”', task.title)}
          title={tr('Sửa công việc')}
          onClick={() => edit('title')}
        >
          <Pencil size={14} />
        </button>
      ) : (
        <ChevronRight className="pt-row-end" size={15} />
      )}
      {expanded && (
        <div className="pt-transfer">
          {task.inputs.length + task.outputs.length > 0 ? (
            <>
              <IOList label={tr('Đầu vào')} items={task.inputs} preview />
              {!!task.inputs.length && !!task.outputs.length && (
                <ArrowRight className="pt-flow-arrow" size={18} />
              )}
              <IOList label={tr('Đầu ra')} items={task.outputs} preview />
            </>
          ) : (
            task.description !== task.title && <p data-user-content>{task.description}</p>
          )}
          <p className="pt-done-when" title={tr('Tiêu chí hoàn thành')}>
            <CheckCheck size={16} aria-label={tr('Tiêu chí hoàn thành')} />
            <span data-user-content>{task.definitionOfDone}</span>
          </p>
        </div>
      )}
    </article>
  )
}
