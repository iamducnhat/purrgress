import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRightLeft,
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  GitBranch,
  X,
} from 'lucide-react'
import { useLanguage } from '../Language'
import type { PlanPeriod, PlanTask } from '@/lib/types'
import type { TaskEvent } from '@/lib/task-history'
import { offsetDate } from '@/lib/planner-tools'
import type { BoardIndex } from './board-logic'
import { activityData, calendarWindow, activityLabels } from './activity-data'
import ActivityHistory from './ActivityHistory'
import ActivityGrid from './ActivityGrid'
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
  const [selection, select] = useState<Selection>()
  const [moves, showMoves] = useState(false)
  const [count, displayCount] = useState(28)
  const [start, setStart] = useState<string>()
  const chart = useRef<HTMLDivElement>(null)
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
    select(value)
    showMoves(false)
    if (reveal && value)
      requestAnimationFrame(() => {
        const el = results.current
        if (!el) return
        const preview = el.nextElementSibling
        const bottom =
          el.getBoundingClientRect().bottom + Math.min(176, preview?.clientHeight ?? 88) + 12
        const limit = window.visualViewport?.height ?? window.innerHeight
        if (bottom > limit)
          window.scrollBy({
            top: Math.min(bottom - limit, Math.max(0, el.getBoundingClientRect().top - 102)),
            behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
              ? 'instant'
              : 'smooth',
          })
      })
  }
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
  const range = new Intl.DateTimeFormat(tr.language, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).formatRange(new Date(first), new Date(last))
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
  useLayoutEffect(() => {
    const el = chart.current
    if (!el) return
    function resize() {
      const w = el!.clientWidth
      if (!w) return
      const label = w < 500 ? 90 : Math.min(174, w * 0.19)
      const size = w < 500 ? 25 : 23
      const num = Math.max(7, Math.min(56, Math.floor((w - label) / size / 7) * 7))
      displayCount(num)
    }
    const observer = new ResizeObserver(resize)
    observer.observe(el)
    resize()
    return () => observer.disconnect()
  }, [])
  const counts = new Map<string, { total: number; done: number }>()
  for (const task of tasks)
    for (const id of task.assigneeIds.length ? task.assigneeIds : ['']) {
      const group = counts.get(id) ?? { total: 0, done: 0 }
      group.total++
      if (task.status === 'done') group.done++
      counts.set(id, group)
    }
  const blank = tasks.length === 0
  return (
    <section className="pg-activity" ref={chart}>
      <div className="pg-activity-head">
        <h3>{tr('Hoạt động theo ngày')}</h3>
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
          <span role="columnheader">{lookup.people.size ? tr('Đang phụ trách') : ''}</span>
          {days.map((d) => (
            <span
              role="columnheader"
              key={d}
              aria-label={fullFmt.format(new Date(d))}
              title={fullFmt.format(new Date(d))}
              data-today={d === today}
            >
              {+d.slice(-2)}
            </span>
          ))}
        </div>
        {team.map((id) => {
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
                  onClick={() => tab(visible?.id === id && !visible.day ? undefined : { id }, true)}
                >
                  <i />
                  <strong>{id || !lookup.people.size ? name : tr('Chưa giao')}</strong>
                  <small>{score.join('/')}</small>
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
                      data-today={day === today}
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
                  heading + ' · ' + details + (item.due.length === 0 && n === 1 ? ' · ' + note : '')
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
                      data-level={Math.min(3, n)}
                      data-finished={!!item.finished}
                      data-due={item.due.length ? (day < today ? 'late' : 'due') : undefined}
                      onClick={() => tab(active ? undefined : { id, day }, true)}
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
      <div className="pg-heat-key" data-person-tone={tone(team[0])}>
        <span>
          <i className="pg-square" data-level="1" />
          <i className="pg-square" data-level="2" />
          <i className="pg-square" data-level="3" />
          {tr('Số thay đổi')}
        </span>
        <span>
          <i className="pg-square" data-finished="true">
            <Check size={11} strokeWidth={3} />
          </i>
          {tr('Đã xong')}
        </span>
        <span>
          <i className="pg-square" data-due="due" />
          {tr('Đến hạn')}
        </span>
        <span>
          <i className="pg-square" data-due="late" />
          {tr('Quá hạn')}
        </span>
      </div>
      {lookup.people.size > 0 && (
        <p className="pt-hint pg-grid-note">
          {tr(
            'Số bên tên là số việc hiện đang phụ trách. Dấu tích ghi nhận người phụ trách lúc việc hoàn tất, kể cả khi đồng đội tích giúp.',
          )}
        </p>
      )}
      <div className="pg-history-tools" ref={results}>
        <h3 aria-live="polite" tabIndex={-1}>
          <GitBranch size={17} />
          {tr('Lịch sử')}
          {(visible || onlyMoves) && <small>{list.length + (onlyMoves ? 0 : due.length)}</small>}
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
      {!!due.length &&
        !onlyMoves &&
        due.map((task) => (
          <button
            key={task.id}
            type="button"
            className="pg-due-row"
            aria-haspopup="dialog"
            onClick={() => open(task.id)}
          >
            <i className="pg-square" data-due={task.dueDate! < today ? 'late' : 'due'} />
            <strong>{task.title}</strong>
            <small>
              {task.dueDate! < today ? tr('Quá hạn') : tr('Hạn')} · {date(task.dueDate!)}
            </small>
            <ArrowUpRight size={15} />
          </button>
        ))}
      {!!list.length && (
        <ActivityHistory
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
        <p className="pg-activity-empty">
          {visible
            ? tr('Chưa ghi nhận thay đổi nào.')
            : blank
              ? tr('Thêm việc ngay khi bạn nghĩ ra.')
              : tr('Các lần thêm, chuyển và hoàn thành việc sẽ hiện ở đây.')}
        </p>
      )}
      {!reviewing && !blank && (
        <p className="pt-hint pg-history-note">
          {example
            ? tr('Lịch sử minh họa. Tải lại để khôi phục bảng mẫu.')
            : temporary
              ? tr(
                  'Chỉ hiện những lần bạn lưu trên bảng này từ khi mở. Đóng bảng sẽ xóa lịch sử này.',
                )
              : shared
                ? tr(
                    'Thành viên dự án xem được 120 thay đổi gần nhất của các việc còn trên bảng. Tệp JSON không chứa lịch sử.',
                  )
                : tr(
                    'Trình duyệt này lưu tối đa 120 thay đổi gần nhất của các việc còn trên bảng. Tệp JSON không chứa lịch sử.',
                  )}
        </p>
      )}
    </section>
  )
}
