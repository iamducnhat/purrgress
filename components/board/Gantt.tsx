import {
  useId,
  useRef,
  useState,
  useLayoutEffect,
  useMemo,
  type PointerEvent as DragEvent,
} from 'react'
import {scheduleFloat} from '@/lib/ripple'
import GanttDates, { type SaveSpan, type EditSpan } from './GanttDates'
import {
  CalendarDays,
  CalendarClock,
  CalendarCog,
  ChevronRight,
  CircleCheck, Circle, CircleDot,
  Diamond,
  LockKeyhole,
  TriangleAlert,
} from 'lucide-react'
import { useLanguage } from '../Language'
import type { PlanTask, ProjectPlan } from '@/lib/types'
import {
  timeline,
  dayNumber,
  tickStride,
  dayStamp,
  shiftRange,
  type GanttGesture,
  type Span,
} from '@/lib/timeline'
import { periodLabel, timeLabel } from './board-logic'
const rowHeight = 50
const pct = (number: number) => String(number * 100) + '%'
type Drag = EditSpan & {
  pointer: number
  x: number
  action: GanttGesture
  lo: number
  hi: number
  step: number
}
type Props = {
  commit?: SaveSpan
  pending: boolean
  plan: ProjectPlan
  tasks: PlanTask[]
  hasScheduleHeader?: boolean
  phone: boolean
  period: Span
  today: string
  open: (id: string) => void
  milestone: (id: string) => void
}
export default function Gantt({
  plan,
  tasks,
  hasScheduleHeader,
  phone,
  period,
  today,
  open,
  milestone,
  commit,
  pending,
}: Props) {
  const t = useLanguage()
  const model = useMemo(() => timeline(plan, tasks, period), [plan, period, tasks])
  const { rows, days, lo, hi, relative, edges, markers } = model
  const headerShowsSpan =
    hasScheduleHeader &&
    dayStamp(lo) === plan.project.startDate &&
    dayStamp(hi) === plan.project.endDate
  const [showFloat,analyze]=useState(false)
  const slack=useMemo(()=>showFloat?scheduleFloat(plan):new Map<string,{days:number;partial:boolean}>(),[plan,showFloat])
  const float=(task:PlanTask)=>{
    const data=slack.get(task.id)
    return !showFloat||task.status==='done'?'':!data?t('Thiếu ngày'):data.days===0?t('Không thể trễ'):data.days<0?t('Muộn {0} ngày',-data.days):data.partial?t('Tối đa {0} ngày',data.days):t('Có thể dời {0} ngày',data.days)
  }
  const critical=(task:PlanTask)=>{const r=slack.get(task.id);return r&&r.days<=0||undefined}
  const [scale, setScale] = useState(0)
  const [active, pick] = useState('')
  const [editing, chooseDates] = useState(false)
  const [draft, edit] = useState<EditSpan>()
  const [ghost, sketch] = useState<EditSpan>()
  // Finish any date change already open when the device rotates.
  const reading = phone && !draft && !ghost
  const motion = useRef<Drag | undefined>(undefined)
  const skipClick = useRef(false)
  const [width, resize] = useState(600)
  const ref = useRef<HTMLDivElement>(null)
  const anchor = useRef<HTMLDivElement>(null)
  const uid = useId().replace(/[^a-z0-9]/gi, '')
  const [focused, focus] = useState('')
  const [caption, showCaption] = useState<{ id: string; wide: boolean }>()
  const selected = ghost?.task.id || active || focused
  const row = rows.find((r) => r.task.id === selected)
  // Use the corner for two lines. Longer names get a floating label just
  // above the chart, keeping both dates and the selected bar visible.
  function readTitle(button: HTMLButtonElement, task: PlanTask) {
    const label = button.querySelector('span > span')
    if (!label || label.scrollWidth <= label.clientWidth) return showCaption(undefined)
    showCaption({ id: task.id, wide: label.scrollWidth > (button.clientWidth - 24) * 1.65 })
  }
  const fullTitle = caption?.id === selected ? row?.task.title : undefined
  const arabic = dayNumber(today)
  const now = arabic >= lo && arabic <= hi ? relative(arabic + 0.5) : null
  const crossesYear = dayStamp(lo).slice(0, 4) !== dayStamp(hi).slice(0, 4)
  const label = (n: number) => timeLabel(dayStamp(n), t.language, crossesYear)
  const statusText = (task: PlanTask, blocked: boolean, late: boolean) => {
    if (late) return t('Trùng lịch với việc cần xong trước')
    if (blocked) return t('Đang chờ')
    if (task.status === 'done') return t('Đã xong')
    return task.status === 'in_progress' ? t('Đang làm') : t('Sẵn sàng')
  }
  const dates = ({ task, start, end }: EditSpan) => {
    if (task.startDate && task.dueDate)
      return periodLabel(task.startDate, task.dueDate, t.language, crossesYear)
    if (task.startDate) return t('Bắt đầu {0}', label(start))
    if (!task.dueDate) return t('Chưa đặt ngày')
    const due = t('Hạn {0}', label(end))
    return (
      <time className="gt-due" dateTime={task.dueDate} title={due} aria-label={due} data-user-content>
        <CalendarClock aria-hidden size={14} />
        {label(end)}
      </time>
    )
  }
  const estimateInfo = t('Nét đứt là khoảng ước tính khi thiếu ngày bắt đầu hoặc hạn.')
  const estimateKey = (
    <span title={estimateInfo}>
      <i className="gt-estimate" aria-hidden />
      <span aria-hidden>{t('Ngày ước tính')}</span>
      <span className="visually-hidden">{estimateInfo}</span>
    </span>
  )
  useLayoutEffect(() => {
    if (reading) return
    const element = ref.current
    if (!element) return
    // Discard the zero-width frame that some browsers report while moving
    // a tab into the background. CSS keeps bars and grid lines aligned.
    const update = () => {
      const label = anchor.current?.offsetWidth
      if (label && element.clientWidth > label) resize(Math.max(100, element.clientWidth - label))
    }
    const watch = new ResizeObserver(update)
    watch.observe(element)
    if (anchor.current) watch.observe(anchor.current)
    update()
    return () => watch.disconnect()
  }, [reading])
  const minTimeline = Math.max(100, Math.min(days * scale, 48000))
  const w = Math.max(width, minTimeline)
  const movable = (task: PlanTask) => !!commit && !pending && task.status !== 'done'
  function gesture(e: DragEvent<HTMLButtonElement>): GanttGesture {
    const box = e.currentTarget.getBoundingClientRect()
    if (box.width >= 32) {
      if (e.clientX < box.left + 8) return 'start'
      if (e.clientX > box.right - 8) return 'end'
    }
    return 'move'
  }
  function down(e: DragEvent<HTMLButtonElement>, span: EditSpan) {
    skipClick.current = false
    if (!movable(span.task) || e.button !== 0 || !e.isPrimary || e.pointerType === 'touch') return
    e.currentTarget.setPointerCapture(e.pointerId)
    motion.current = {
      ...span,
      action: gesture(e),
      lo,
      hi,
      pointer: e.pointerId,
      x: e.clientX,
      step: w / days,
    }
  }
  function stop() {
    motion.current = undefined
    sketch(undefined)
  }
  function move(e: DragEvent<HTMLButtonElement>, span: EditSpan) {
    const drag = motion.current
    if (!drag) {
      e.currentTarget.style.cursor = movable(span.task)
        ? gesture(e) === 'move'
          ? 'grab'
          : 'ew-resize'
        : 'pointer'
      return
    }
    if (e.pointerId !== drag.pointer || drag.task !== span.task) return
    const distance = e.clientX - drag.x
    if (Math.abs(distance) < 5 && !skipClick.current) return
    skipClick.current = true
    const shifted = shiftRange(
      drag.start,
      drag.end,
      Math.round(distance / drag.step),
      drag.action,
      drag.lo,
      drag.hi,
    )
    sketch({ task: drag.task, ...shifted })
  }
  function up(e: DragEvent<HTMLButtonElement>) {
    const drag = motion.current
    if (!drag || e.pointerId !== drag.pointer) return
    if (skipClick.current && movable(drag.task) && plan.tasks.includes(drag.task)) {
      const result = shiftRange(
        drag.start,
        drag.end,
        Math.round((e.clientX - drag.x) / drag.step),
        drag.action,
        drag.lo,
        drag.hi,
      )
      if (result.start !== drag.start || result.end !== drag.end)
        edit({ task: drag.task, ...result, gesture: drag.action })
    }
    stop()
  }
  function choose(span: EditSpan) {
    if (editing && movable(span.task)) edit(span)
    else open(span.task.id)
  }
  if (reading) {
    // One common date scale. Each task is a single, full-width target.
    // Dependencies and date changes stay available in its detail sheet.
    // A task with no dates would otherwise look booked for the entire period.
    const scheduled = rows.some(({ task }) => task.startDate || task.dueDate)
    const estimated = rows.some(({ task }) => !!task.startDate !== !!task.dueDate)
    return (
      <section className="gt-board gt-phone" aria-label={t('Biểu đồ Gantt')}>
        {!scheduled && commit && (
          <div className="gt-note">
            <CalendarDays size={16} aria-hidden="true" />
            {t('Chọn ngày bắt đầu và hạn cuối để xem lịch.')}
          </div>
        )}
        {scheduled && days > 1 && (
          <div className="gt-phone-axis">
            <time dateTime={dayStamp(lo)}>{label(lo)}</time>
            {now !== null && (
              <span>
                <i className="gt-dot" aria-hidden="true" />
                {t('Hôm nay')}
              </span>
            )}
            <time dateTime={dayStamp(hi)}>{label(hi)}</time>
          </div>
        )}
        {rows.map((item,index) => {
          const { task, start, end, blocked, late, progress } = item
          const state = late ? 'late' : blocked ? 'blocked' : task.status
          const prev = rows[index-1]
          // Repeat the icon on every row and the explanation on a change
          // of state and at regular intervals in a long uninterrupted run.
          const repeated = index%5!==0&&prev?.blocked===blocked&&prev.late===late&&prev.task.status===task.status
          const StateIcon = late? TriangleAlert : blocked?LockKeyhole:task.status==='done'?CircleCheck:task.status==='in_progress'?CircleDot:Circle
          return (
            <button
              key={task.id}
              type="button"
              className="gt-phone-row"
              data-state={state}
              aria-haspopup="dialog"
              onClick={() => open(task.id)}
            >
              <strong data-user-content>{task.title}</strong>
              <ChevronRight size={16} />
              <span className="gt-phone-meta">
                <span data-user-content={!!task.startDate && !!task.dueDate || undefined}>{dates(item)}</span>
                <span title={statusText(task,blocked,late)}>
                  <StateIcon size={14} aria-hidden/>
                  <span className={repeated?'visually-hidden':undefined}>{statusText(task, blocked, late)}</span>
                  {task.status !== 'done' && progress > 0 && ' · ' + progress + '%'}
                </span>
              </span>
              {days > 1 && (task.startDate || task.dueDate) && (
                <span className="gt-phone-track" aria-hidden="true">
                  <span
                    data-estimate={!task.startDate || !task.dueDate}
                    style={{
                      left: 'min(' + pct(relative(start)) + ',100% - 5px)',
                      width: 'max(5px,' + pct((end - start + 1) / days) + ')',
                    }}
                  >
                    <i style={{ width: pct(progress / 100) }} />
                  </span>
                  {now !== null && <b style={{ left: pct(now) }} />}
                </span>
              )}
            </button>
          )
        })}
        {estimated && days > 1 && <div className="gt-note">{estimateKey}</div>}
      </section>
    )
  }
  const stride =
    scale === 12 ? Math.max(7, Math.ceil(tickStride(days, w) / 7) * 7) : tickStride(days, w)
  const ticks = Array.from({ length: Math.ceil(days / stride) }, (_, i) => i * stride)
  const commonMonth=dayStamp(lo).slice(0,7)===dayStamp(hi).slice(0,7)
  const h = rows.length * rowHeight
  const lines =
    edges.length > 180 && !selected
      ? []
      : edges.filter((e) => !selected || e.parent === selected || e.child === selected)
  function highlight(id: string) {
    return id === selected || lines.some((e) => selected && (e.parent === id || e.child === id))
  }
  return (
    <section className="gt-board" aria-label={t('Biểu đồ Gantt')}>
      <div className="gt-tools" data-short={headerShowsSpan || undefined}>
        {!headerShowsSpan && (
          <strong>
            <CalendarDays size={16} />
            {periodLabel(dayStamp(lo), dayStamp(hi), t.language)}
          </strong>
        )}
        <div className="gt-actions">
          <div className="gt-adjust">
            {plan.tasks.some((r) => r.dueDate && r.status !== 'done') && (
              <button
                type="button"
                aria-pressed={showFloat}
                className="pt-quiet gt-edit"
                onClick={() => analyze(!showFloat)}
              >
                {t('Đường găng')}
              </button>
            )}
            {commit && rows.some((r) => r.task.status !== 'done') && (
              <button
                type="button"
                className="pt-quiet gt-edit"
                aria-label={t('Chỉnh ngày')}
                title={t('Chỉnh ngày')}
                aria-pressed={editing}
                disabled={pending}
                onClick={() => chooseDates(!editing)}
              >
                <CalendarCog size={16} />
                <span>{t('Ngày')}</span>
              </button>
            )}
            {now !== null && w > width && (
              <button
                type="button"
                className="pt-quiet gt-go-today"
                onClick={() => ref.current?.scrollTo({ left: Math.max(0, w * now - width / 2) })}
              >
                {t('Hôm nay')}
              </button>
            )}
          </div>
          <div className="pt-segments gt-scale" role="group" aria-label={t('Tỷ lệ thời gian')}>
            {[0, 12, 42].map((px, i) => (
              <button
                key={px}
                type="button"
                aria-pressed={px === scale}
                onClick={() => {
                  setScale(px)
                  ref.current?.scrollTo({ left: 0 })
                }}
              >
                {[t('Vừa khung'), t('Tuần'), t('Theo ngày')][i]}
              </button>
            ))}
          </div>
        </div>
      </div>
      {showFloat&&<p role="status" className="gt-help pg-float-note">{t('Việc được đánh dấu sẽ làm trễ dự án hoặc mốc bàn giao nếu lùi thêm. Tính trên toàn bảng, giữ thời lượng và cho phép bàn giao cùng ngày.')} {[...slack.values()].some(item=>item.partial)&&t('Chưa đủ ngày bắt đầu và hạn nên một số việc chỉ có giới hạn tối đa.')}</p>}
      {commit && editing && (
        <p role="status" className="gt-help">
          {t(
            'Chọn một việc để đặt ngày. Trên máy tính, kéo thanh để dời lịch hoặc kéo mép để đổi thời lượng.',
          )}
        </p>
      )}
      {fullTitle && caption?.wide && (
        <div className="gt-long-name" aria-hidden="true"><b>{fullTitle}</b></div>
      )}
      <div
        className="gt-scroll"
        ref={ref}
        tabIndex={0}
        role="region"
        aria-label={t('Lịch công việc')}
      >
        <div className="gt-sheet" style={{ minWidth: `calc(var(--gt-label) + ${minTimeline}px)` }}>
          <div className="gt-name gt-key" ref={anchor}>
            {t('Công việc')}
            <span>{rows.length}</span>
            {fullTitle && !caption?.wide && <b className="gt-full-title" data-user-content aria-hidden="true">{fullTitle}</b>}
          </div>
          <div className="gt-axis">
            {ticks.map((i) => (
              <span key={i} style={{ left: pct(i / days) }}>
                {((days - i) * w) / days > 44 || !i ? commonMonth?<time dateTime={dayStamp(lo+i)} title={label(lo+i)} aria-label={label(lo+i)}>{dayStamp(lo+i).slice(-2)}</time>:label(lo+i) : ''}
              </span>
            ))}
            {markers.map((m) => (
              <button
                key={m.id}
                type="button"
                title={m.name + ' · ' + m.dueDate}
                aria-label={t('Mốc bàn giao') + ' · ' + m.name}
                style={{
                  left:
                    'clamp(12px,' + pct(relative(dayNumber(m.dueDate!) + 0.5)) + ',100% - 12px)',
                }}
                onClick={() => milestone(m.id)}
              >
                <Diamond size={12} fill="currentColor" />
              </button>
            ))}
          </div>
          <div className="gt-titles">
            {rows.map(({ task, start, end, late, blocked }) => (
              <button
                type="button"
                className="gt-name"
                data-critical={critical(task)}
                key={task.id}
                data-active={highlight(task.id)}
                onPointerEnter={(e) => { pick(task.id); readTitle(e.currentTarget, task) }}
                onPointerLeave={() => { pick(''); showCaption(undefined) }}
                onFocus={(e) => { focus(task.id); readTitle(e.currentTarget, task) }}
                onBlur={() => { focus(''); showCaption(undefined) }}
                onKeyDown={(e) => { if (e.key === 'Escape') showCaption(undefined) }}
                onClick={() => choose({ task, start, end })}
                aria-haspopup="dialog"
              >
                <span>
                  <span data-user-content>{task.title}</span>
                  <small data-user-content={!!task.startDate && !!task.dueDate && !float(task) || undefined}>{float(task) || dates({ task, start, end })}</small>
                </span>
                {late ? (
                  <TriangleAlert size={14} aria-label={t('Trùng lịch với việc cần xong trước')} />
                ) : blocked ? (
                  <LockKeyhole size={14} />
                ) : (
                  <ChevronRight size={16} />
                )}
              </button>
            ))}
          </div>
          <div className="gt-lanes" style={{ height: h }}>
            {ticks.map((i) => (
              <i className="gt-tick" key={i} style={{ left: pct(i / days) }} />
            ))}
            {markers.map((m) => (
              <i
                className="gt-mark"
                key={m.id}
                style={{ left: pct(relative(dayNumber(m.dueDate!) + 0.5)) }}
              />
            ))}
            {now !== null && <i className="gt-today" style={{ left: pct(now) }} />}
            <svg
              className="gt-links"
              width="100%"
              height={h}
              viewBox={`0 0 ${w} ${h}`}
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <defs>
                <marker
                  id={'tip' + uid}
                  markerWidth="5"
                  markerHeight="5"
                  refX="4"
                  refY="2.5"
                  orient="auto"
                >
                  <path d="M0 0L5 2.5L0 5Z" fill="currentColor" />
                </marker>
              </defs>
              {lines.map(({ from, to, parent, child, x1, x2, late }) => {
                const x = Math.min(x1 * w - 1, w - 6),
                  goal = Math.max(x2 * w + 1, 6)
                const y = (from + 0.5) * rowHeight,
                  target = (to + 0.5) * rowHeight
                const route = target + ((y > target ? 1 : -1) * rowHeight) / 2
                const d =
                  goal - x > 26
                    ? 'M' + x + ' ' + y + 'H' + (x + goal) / 2 + 'V' + target + 'H' + goal
                    : 'M' +
                      x +
                      ' ' +
                      y +
                      'H' +
                      Math.min(x + 9, w - 2) +
                      'V' +
                      route +
                      'H' +
                      Math.max(2, goal - 9) +
                      'V' +
                      target +
                      'H' +
                      goal
                return (
                  <path
                    key={parent + '/' + child}
                    d={d}
                    fill="none"
                    stroke="currentColor"
                    strokeDasharray={late ? '4 2' : undefined}
                    strokeWidth={selected ? 1.6 : 1.15}
                    markerEnd={'url(#tip' + uid + ')'}
                  />
                )
              })}
            </svg>
            {rows.map(({ task, start, end, progress, late, blocked }, i) => {
              const moving = ghost?.task.id === task.id ? ghost : undefined
              const left = moving?.start ?? start
              const right = moving?.end ?? end
              const span = { task, start, end }
              const info =
                task.title +
                ' · ' +
                (task.startDate ?? '…') +
                ' – ' +
                (task.dueDate ?? '…') +
                ' · ' +
                statusText(task, blocked, late) +
                (task.subtasks || task.status === 'done' ? ' · ' + progress + '%' : '')
              return (
                <div
                  className="gt-lane"
                  data-active={highlight(task.id)}
                  key={task.id}
                  style={{ height: rowHeight, top: i * rowHeight }}
                  onPointerEnter={() => pick(task.id)}
                  onPointerLeave={() => pick('')}
                >
                  <button
                    type="button"
                    className="gt-bar"
                    data-critical={critical(task)}
                    title={[info,float(task)].filter(Boolean).join(' · ')}
                    aria-label={[info,float(task)].filter(Boolean).join(' · ')}
                    aria-haspopup="dialog"
                    data-moving={!!moving}
                    onPointerDown={(e) => down(e, span)}
                    onPointerMove={(e) => move(e, span)}
                    onPointerUp={up}
                    onLostPointerCapture={stop}
                    onPointerCancel={stop}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape' && motion.current) {
                        stop()
                        skipClick.current = true
                      }
                    }}
                    onClick={(e) => {
                      if (!skipClick.current || e.detail === 0) choose(span)
                      skipClick.current = false
                    }}
                    onFocus={() => focus(task.id)}
                    onBlur={() => focus('')}
                    data-state={late ? 'late' : blocked ? 'blocked' : task.status}
                    data-estimate={!task.startDate || !task.dueDate}
                    data-undated={!task.startDate && !task.dueDate}
                    style={{
                      left: 'min(' + pct(relative(left)) + ',100% - 5px)',
                      width: 'max(5px,' + pct((right - left + 1) / days) + ')',
                    }}
                  >
                    <span style={{ width: pct(progress / 100) }} />
                    {((end - start + 1) * w) / days > (task.status === 'done' ? 23 : 67) && (
                      <b>
                        {task.status === 'done'
                          ? '✓'
                          : task.subtasks&&progress>0
                            ? progress + '%'
                            : task.status === 'in_progress'
                              ? t('Đang làm')
                              : ''}
                      </b>
                    )}
                  </button>
                  {moving && (
                    <small
                      className="gt-floating"
                      style={{
                        left:
                          'clamp(66px,' + pct(relative((left + right + 1) / 2)) + ',100% - 66px)',
                      }}
                    >
                      {label(left)} – {label(right)}
                    </small>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      </div>
      <div className="gt-note">
        {row ? (
          <>
            <strong data-user-content>{row.task.title}</strong>
            {row.late && <span>{t('Trùng lịch với việc cần xong trước')}</span>}
            {!!row.parents.length && (
              <span>
                {t('Cần xong trước')} · <span data-user-content>{row.parents.map((p) => p.title).join(', ')}</span>
              </span>
            )}
            {row.task.assigneeIds.length > 0 && (
              <span data-user-content>
                {plan.people
                  .filter((p) => row.task.assigneeIds.includes(p.id))
                  .map((p) => p.name)
                  .join(', ')}
              </span>
            )}
          </>
        ) : (
          <>
            {rows.some((r) => !r.task.startDate || !r.task.dueDate) && estimateKey}
            {rows.some((r) => r.blocked && !r.late) && (
              <span className="gt-waiting-key">
                <i aria-hidden="true" />
                {t('Đang chờ')}
              </span>
            )}
            {markers.length > 0 && (
              <span>
                <Diamond size={11} fill="currentColor" />
                {t('Mốc bàn giao')}
              </span>
            )}
            {now !== null && (
              <span>
                <i className="gt-dot" />
                {t('Hôm nay')}
              </span>
            )}
          </>
        )}
      </div>
      {commit && draft && (
        <GanttDates initial={draft} plan={plan} commit={commit} close={() => edit(undefined)} />
      )}
    </section>
  )
}
