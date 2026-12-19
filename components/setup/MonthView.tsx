import { useRef, useState, type KeyboardEvent } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { calendarPage, monthIndex } from '@/lib/month-view'
import type { PlanPeriod } from '@/lib/types'
import { periodLabel, timeLabel } from '../board/board-logic'

const week = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']

export default function MonthView({
  periods,
  start,
  end,
}: {
  periods: PlanPeriod[]
  start: string
  end: string
}) {
  const [cursor, setCursor] = useState(start)
  const [month, setMonth] = useState(monthIndex(start))
  const calendar = useRef<HTMLDivElement>(null)
  const {
    days,
    offset,
    selected,
    year,
    month: current,
    low,
    high,
  } = calendarPage(periods, month, start, end)
  const active = days.find((d) => d.date === cursor && d.within) ?? days.find((d) => d.within)
  const period = active && periods[active.index]
  function turn(i: number) {
    setMonth(i)
    setCursor('')
  }
  function move(e: KeyboardEvent<HTMLButtonElement>, i: number) {
    const delta = (
      { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 } as Record<string, number>
    )[e.key]
    if (!delta) return
    e.preventDefault()
    const nd = new Date(Date.parse(days[i].date + 'T00:00:00Z') + delta * 86400000)
    if (nd.getUTCFullYear() < 1 || nd.getUTCFullYear() > 9999) return
    const d = nd.toISOString().slice(0, 10)
    if (d < start || d > end) return
    setMonth(monthIndex(d))
    setCursor(d)
    requestAnimationFrame(() =>
      calendar.current
        ?.querySelector<HTMLButtonElement>('[tabindex="0"]')
        ?.focus({ preventScroll: true }),
    )
  }
  return (
    <section className="pt-month" aria-label="Lịch theo ngày">
      <div className="pt-month-tools">
        <button
          type="button"
          className="pt-ghost"
          aria-label="Tháng trước"
          disabled={selected === low}
          onClick={() => turn(selected - 1)}
        >
          <ChevronLeft size={16} />
        </button>
        <h3 aria-live="polite">
          Tháng {current} <span>/</span> {year}
        </h3>
        <button
          type="button"
          className="pt-ghost"
          aria-label="Tháng sau"
          disabled={selected === high}
          onClick={() => turn(selected + 1)}
        >
          <ChevronRight size={16} />
        </button>
      </div>
      <div ref={calendar} className="pt-days" role="group" aria-label="Chọn ngày để xem kỳ">
        {week.map((d) => (
          <span key={d}>{d}</span>
        ))}
        {days.map((d, i) => {
          const p = periods[d.index]
          const left = !i || days[i - 1].index !== d.index || (i + offset) % 7 === 0
          const right = i === days.length - 1 || days[i + 1].index !== d.index || (i + offset) % 7 === 6
          const label = timeLabel(d.date) + (p ? ' · ' + p.label : d.within ? ' · Khoảng nghỉ' : '')
          return (
            <button
              type="button"
              disabled={!d.within}
              key={d.date}
              title={label}
              aria-label={label.replace(/^0/, '')}
              tabIndex={active === d ? 0 : -1}
              aria-pressed={active === d}
              data-run={p ? (p === period ? 'active' : String(d.index % 2)) : 'outside'}
              data-begin={left}
              data-end={right}
              style={!i ? { gridColumnStart: offset + 1 } : undefined}
              onKeyDown={(e) => move(e, i)}
              onClick={() => setCursor(d.date)}
            >
              <span>{d.number}</span>
            </button>
          )
        })}
      </div>
      <div className="pt-day-note" role="status">
        <strong>{period?.label ?? 'Khoảng nghỉ'}</strong>
        <span>
          {period ? periodLabel(period.startDate, period.endDate) : active && timeLabel(active.date)}
        </span>
      </div>
    </section>
  )
}
