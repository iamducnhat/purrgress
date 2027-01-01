import { useMemo, useRef, useState } from 'react'
import FocusPanel from './FocusPanel'
import { SharedCount } from './SharedCount'
import { PageTurn } from './PageTurn'
import { usePhoneBoard } from './usePhoneBoard'
import { readingPages, atAnchor } from '@/lib/reading-pages'
import {
  ArrowRightLeft,
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  GitBranch,
  CircleHelp,
  X,
} from 'lucide-react'
import { useLanguage } from '../Language'
import type { PlanPeriod, PlanTask } from '@/lib/types'
import type { TaskEvent } from '@/lib/task-history'
import { offsetDate } from '@/lib/planner-tools'
import { type BoardIndex } from './board-logic'
import { shortPeriod } from '@/lib/calendar-format'
import { activityData, activityLevel, calendarWindow, activityLabels } from './activity-data'
import ActivityHistory from './ActivityHistory'
import ActivityGrid, { ActivityKey, useActivityColumns } from './ActivityGrid'
import OverviewSelect from './OverviewSelect'
import { tintFor } from './overview-data'

type Props = {
  events: TaskEvent[]
  tasks: PlanTask[]
  temporary: boolean
  shared: boolean
  reviewing: boolean
  example: boolean
  lookup: BoardIndex
  open: (id: string) => void
  today: string
  timeZone: string
  period?: PlanPeriod
}
type Selection = { id: string; day?: string }

export default function ProjectActivity({
  events,
  tasks,
  lookup,
  open,
  today,
  timeZone,
  period,
  temporary,
  reviewing,
  example,
  shared,
}: Props) {
  const tr = useLanguage()
  const [note, explain] = useState<'grid' | 'kept' | null>(null)
  const done = () => explain(null)
  const phone = usePhoneBoard()
  const [dueAnchor, turnDue] = useState(0)
  const [selection, select] = useState<Selection>()
  const [reading, showLog] = useState(false)
  const [peopleStart, changeRoster] = useState(0)
  const [moves, showMoves] = useState(false)
  const [start, setStart] = useState<string>()
  const chart = useRef<HTMLDivElement>(null)
  const count = useActivityColumns(chart)
  const describe = activityLabels(tr, lookup)
  const data = useMemo(() => activityData(tasks, events, timeZone), [tasks, events, timeZone])
  const team = useMemo(() => {
    const roster = [...lookup.people.keys()]
    if (!roster.length || data.rows.has('') || tasks.some((t) => !t.assigneeIds.length))
      roster.push('')
    return roster
  }, [lookup, data, tasks])
  const visible =
    selection &&
    team.includes(selection.id) &&
    (!selection.day || data.rows.get(selection.id)?.has(selection.day))
      ? selection
      : undefined
  const display = (id: string) =>
    lookup.people.get(id)?.name ?? (lookup.people.size ? tr('Chưa phân công') : tr('Công việc'))
  const { first, last, previous, next } = calendarWindow(
    today,
    count,
    period,
    data.rows,
    start,
    visible?.day,
  )
  const results = useRef<HTMLDivElement>(null)
  const tab = (value?: Selection, reveal = false) => {
    // Clearing a selection should leave the same dates in view, even after resize.
    if (visible?.day && !value?.day) setStart(first)
    turnDue(0)
    select(value)
    showMoves(false)
    if (reveal) showLog(true)
  }
  const endLog = () => {
    tab()
    showLog(false)
  }
  const rows = readingPages(team, phone ? 4 : 8, () => 1)
  const roster = atAnchor(rows, peopleStart)
  const days = Array.from({ length: count }, (_, i) => offsetDate(first, i))
  const dateFmt = new Intl.DateTimeFormat(tr.language, {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  })
  const fullFmt = new Intl.DateTimeFormat(tr.language, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })
  const date = (d: string) => dateFmt.format(new Date(d))
  const range = shortPeriod(first, last, tr.language)
  const filter = visible
    ? data.changes.filter(
        (e) => e.owners.includes(visible.id) && (!visible.day || e.day === visible.day),
      )
    : data.changes
  const canMove = filter.some((e) => e.kind === 'moved')
  const onlyMoves = moves && canMove
  const list = onlyMoves ? filter.filter((e) => e.kind === 'moved') : filter
  const due = visible?.day ? (data.rows.get(visible.id)?.get(visible.day)?.due ?? []) : []
  const tone = (id: string) => (lookup.people.size ? tintFor(lookup.people.get(id)?.index) : 1)
  function clearHistory() {
    // The clear button disappears when the filter is removed.
    results.current?.querySelector('h3')?.focus({ preventScroll: true })
    tab()
  }
  function paging(day?: string, control?: HTMLButtonElement) {
    if (visible?.day) tab()
    setStart(day)
    if (control?.matches(':focus-visible')) {
      requestAnimationFrame(() => {
        if (
          control.disabled &&
          (document.activeElement === document.body || document.activeElement === control)
        )
          chart.current
            ?.querySelector<HTMLButtonElement>('.pg-range')
            ?.focus({ preventScroll: true })
      })
    }
  }
  const counts = new Map<string, { total: number; done: number }>()
  for (const task of tasks)
    for (const id of task.assigneeIds.length ? task.assigneeIds : ['']) {
      const group = counts.get(id) ?? { total: 0, done: 0 }
      group.total++
      if (task.status === 'done') group.done++
      counts.set(id, group)
    }
  const blank = tasks.length === 0
  const duePages = readingPages(due, phone ? 3 : 6, () => 1)
  const duePage = atAnchor(duePages, dueAnchor)
  const showChart = !!data.rows.size
  const showHistory = !!(visible || list.length || due.length)
  const help = (field: 'grid' | 'kept') => {
    const title = field === 'grid' ? tr('Chú giải') : tr('Lịch sử thay đổi')
    return (
      <button
        type="button"
        className="pt-ghost pg-chart-info"
        aria-label={title}
        title={title}
        aria-haspopup="dialog"
        onClick={() => explain(field)}
      >
        <CircleHelp size={16} />
      </button>
    )
  }
  return (
    <section className="pg-activity" ref={chart}>
      {showChart && (
        <>
          <div className="pg-activity-head" data-scope={shared ? 'shared' : undefined}>
            <h3>
              <span className={shared ? 'visually-hidden' : undefined}>{tr('Hoạt động')}</span>{' '}
              {help('grid')}
            </h3>
            <div className="pg-week-nav">
              <button
                type="button"
                aria-label={tr('Xem các ngày trước')}
                title={tr('Xem các ngày trước')}
                disabled={!previous}
                onClick={(event) => paging(previous, event.currentTarget)}
              >
                <ChevronLeft size={16} />
              </button>
              <button
                type="button"
                className="pg-range"
                title={tr('Về khoảng ngày ban đầu')}
                aria-label={range + ' · ' + tr('Về khoảng ngày ban đầu')}
                onClick={() => paging()}
              >
                {range}
              </button>
              <button
                type="button"
                aria-label={tr('Xem các ngày sau')}
                title={tr('Xem các ngày sau')}
                disabled={!next}
                onClick={(event) => paging(next, event.currentTarget)}
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
          <ActivityGrid columns={count}>
            <div className="pg-grid-row pg-dates" role="row">
              <span role="columnheader" aria-label={tr('Đang phụ trách')} />
              {days.map((d, i) => (
                <span
                  role="columnheader"
                  key={d}
                  aria-label={fullFmt.format(new Date(d))}
                  title={fullFmt.format(new Date(d))}
                  data-today={d === today}
                >
                  {days.length <= 14 || i % 7 === 0 || d === today || i === days.length - 1
                    ? +d.slice(-2)
                    : ''}
                </span>
              ))}
            </div>
            {rows[roster]?.rows.map((id) => {
              const group = counts.get(id)
              const name = display(id)
              const score = [group?.done ?? 0, group?.total ?? 0] as const
              const assigned =
                (id ? tr('Đang phụ trách') + ' · ' : '') + tr('{0}/{1} việc đã xong', ...score)
              const owner = name + ' · ' + assigned
              return (
                <div key={id} role="row" className="pg-grid-row" data-person-tone={tone(id)}>
                  <span role="rowheader" aria-colindex={1}>
                    <button
                      tabIndex={-1}
                      type="button"
                      className="pg-grid-name"
                      aria-label={owner}
                      data-preview={name}
                      data-detail={assigned}
                      disabled={!lookup.people.size}
                      aria-pressed={visible?.id === id && !visible.day}
                      aria-haspopup="dialog"
                      onClick={() => tab({ id }, true)}
                    >
                      <i />
                      <strong data-user-content={!!id || undefined}>
                        {id || !lookup.people.size ? name : tr('Chưa giao')}
                      </strong>
                      <small>{score[1] ? score.join('/') : '–'}</small>
                    </button>
                  </span>
                  {days.map((day, index) => {
                    const item = data.rows.get(id)?.get(day)
                    if (!item)
                      return (
                        <span
                          className="pg-square"
                          key={day}
                          role="gridcell"
                          aria-colindex={index + 2}
                          aria-label={tr('Chưa ghi nhận thay đổi nào.')}
                        />
                      )
                    const n = item.changes.length
                    const heading = name + ' · ' + fullFmt.format(new Date(day))
                    const details = [
                      n ? tr('{0} thay đổi', n) : '',
                      item.finished ? tr('{0} việc đã xong', item.finished) : '',
                      ...item.due
                        .slice(0, 3)
                        .map((t) => (day < today ? tr('Quá hạn') : tr('Hạn')) + ' · ' + t.title),
                    ]
                      .filter(Boolean)
                      .join(' · ')
                    const note =
                      !item.due.length && n === 1
                        ? describe(item.changes[0], true) + ' · ' + item.changes[0].task.title
                        : details
                    const hint =
                      heading +
                      ' · ' +
                      details +
                      (item.due.length === 0 && n === 1 ? ' · ' + note : '')
                    const active = visible?.id === id && visible.day === day
                    return (
                      <span key={day} role="gridcell" aria-colindex={index + 2}>
                        <button
                          type="button"
                          className="pg-square"
                          tabIndex={-1}
                          data-preview={name}
                          data-preview-date={date(day)}
                          data-detail={note}
                          aria-label={hint}
                          aria-pressed={active}
                          data-level={activityLevel(n)}
                          data-finished={!!item.finished}
                          data-due={item.due.length ? (day < today ? 'late' : 'due') : undefined}
                          aria-haspopup="dialog"
                          onClick={() => tab({ id, day }, true)}
                        >
                          {!!item.finished && <Check size={12} strokeWidth={3} />}
                        </button>
                      </span>
                    )
                  })}
                </div>
              )
            })}
          </ActivityGrid>
          <PageTurn pages={rows} index={roster} move={changeRoster} total={team.length} />
        </>
      )}
      {note === 'grid' && (
        <FocusPanel title={tr('Chú giải')} close={done}>
          <div className="pg-chart-help">
            <ActivityKey kind="project" />
            {lookup.people.size > 0 && (
              <p>
                {tr(
                  'Việc chung tính cho từng người phụ trách. Dấu tích thuộc về người phụ trách lúc việc hoàn tất.',
                )}
              </p>
            )}
            {!!lookup.people.size && (
              <div className="pt-hint">
                <SharedCount tasks={tasks} />
              </div>
            )}
          </div>
        </FocusPanel>
      )}
      {showHistory ? (
        <div className="pg-saver-tools">
          <button
            className="pt-link"
            type="button"
            aria-haspopup="dialog"
            onClick={() => showLog(true)}
          >
            <GitBranch size={16} />
            {tr('Lịch sử')}
            {data.changes.length > 0 && <small>{data.changes.length}</small>}
          </button>
          {!reviewing && !blank && help('kept')}
        </div>
      ) : (
        <div className="pg-activity-empty">
          {tr('Chưa có hoạt động')} {!reviewing && !blank && help('kept')}
        </div>
      )}
      {reading && (
        <FocusPanel title={tr('Lịch sử')} close={endLog} back={endLog}>
          <div className="pg-overview pg-overview-log">
            <div className="pg-activity">
              {showHistory && (
                <div className="pg-history-tools" ref={results}>
                  <h3 className="visually-hidden" aria-live="polite" tabIndex={-1}>
                    <span className="visually-hidden">{tr('Lịch sử')}</span>
                  </h3>
                  {visible?.day && (
                    <button
                      className="pg-choice"
                      type="button"
                      title={tr('Xóa bộ lọc')}
                      aria-label={date(visible.day) + ' · ' + tr('Xóa bộ lọc')}
                      onClick={clearHistory}
                    >
                      {date(visible.day)}
                      <X size={13} />
                    </button>
                  )}
                  {canMove && (
                    <button
                      type="button"
                      className="pg-choice"
                      aria-pressed={moves}
                      title={tr('Việc đổi người phụ trách')}
                      onClick={() => showMoves(!moves)}
                    >
                      <ArrowRightLeft size={14} />
                      {tr('Bàn giao')}
                    </button>
                  )}
                  {!!lookup.people.size && (
                    <OverviewSelect
                      label={tr('Phụ trách')}
                      value={visible ? 'id:' + visible.id : 'all'}
                      choices={[
                        { id: 'all', label: tr('Mọi thành viên') },
                        ...team.map((id) => ({ id: 'id:' + id, label: display(id) })),
                      ]}
                      choose={(id) => tab(id === 'all' ? undefined : { id: id.slice(3) })}
                    />
                  )}
                  {visible && !visible.day && (
                    <button
                      type="button"
                      className="pg-clear"
                      aria-label={tr('Xóa bộ lọc')}
                      title={tr('Xóa bộ lọc')}
                      onClick={clearHistory}
                    >
                      <X size={15} />
                    </button>
                  )}
                </div>
              )}
              {!!due.length && !onlyMoves && (
                <>
                  {duePages[duePage].rows.map((task) => (
                    <button
                      key={task.id}
                      type="button"
                      className="pg-due-row"
                      aria-haspopup="dialog"
                      onClick={() => open(task.id)}
                    >
                      <i className="pg-square" data-due={task.dueDate! < today ? 'late' : 'due'} />
                      <strong data-user-content>{task.title}</strong>
                      <small>
                        {task.dueDate! < today ? tr('Quá hạn') : tr('Hạn')} ·{' '}
                        <span data-user-content>{date(task.dueDate!)}</span>
                      </small>
                      <ArrowUpRight size={15} />
                    </button>
                  ))}
                  <PageTurn pages={duePages} index={duePage} total={due.length} move={turnDue} />
                </>
              )}
              {!!list.length && (
                <ActivityHistory
                  perPage={phone ? 2 : 3}
                  changes={list}
                  lookup={lookup}
                  team={team}
                  open={open}
                  key={JSON.stringify([visible, moves])}
                  timeZone={timeZone}
                  date={date}
                />
              )}
              {!list.length && !due.length && (
                <div className="pg-activity-empty">
                  {tr('Chưa có hoạt động')} {!reviewing && !blank && !showHistory && help('kept')}
                </div>
              )}
            </div>
          </div>
        </FocusPanel>
      )}
      {note === 'kept' && !reviewing && !blank && (
        <FocusPanel title={tr('Lịch sử thay đổi')} close={done}>
          <HistoryNotice example={example} temporary={temporary} shared={shared} />
        </FocusPanel>
      )}
    </section>
  )
}

// A downloaded plan can include private run answers, even in Classic.
// The notice can be read independently of the currently selected period.
export function HistoryNotice({
  example,
  temporary,
  shared,
}: Pick<Props, 'example' | 'temporary' | 'shared'>) {
  const tr = useLanguage()
  return (
    <div className="pg-chart-help">
      {example
        ? tr('Lịch sử minh họa. Tải lại để khôi phục bảng mẫu.')
        : temporary
          ? tr('Chỉ hiện những lần bạn lưu trên bảng này từ khi mở. Đóng bảng sẽ xóa lịch sử này.')
          : shared
            ? tr('Nhóm xem được 120 thay đổi gần nhất của các việc còn trên bảng.')
            : tr('Trình duyệt giữ 120 thay đổi gần nhất của các việc còn trên bảng.')}{' '}
      {tr('Tệp JSON không kèm lịch sử sửa bảng.')}
    </div>
  )
}
