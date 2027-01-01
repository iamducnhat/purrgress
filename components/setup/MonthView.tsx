import { useLanguage } from '@/components/Language'
import { useRef, useState, type KeyboardEvent } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { calendarPage, monthIndex } from '@/lib/month-view'
import type { PlanPeriod } from '@/lib/types'
import { timeLabel } from '../board/board-logic'

import { dayHeads, weekDays, monthName, shortPeriod } from '@/lib/calendar-format'

export default function MonthView({
  periods,
  start,
  end,
}: {
  periods: PlanPeriod[]
  start: string
  end: string
}) {
  const tr = useLanguage()
  const labels=dayHeads(tr.language)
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
    <section className="pt-month" aria-label={tr('Lịch theo ngày')}>
      <div className="pt-month-tools">
        <button
          type="button"
          className="pt-ghost"
          aria-label={tr('Tháng trước')}
          disabled={selected === low}
          onClick={() => turn(selected - 1)}
        >
          <ChevronLeft size={16} />
        </button>
        <h3 aria-live="polite">{monthName(year, current, tr.language)}</h3>
        <button
          type="button"
          className="pt-ghost"
          aria-label={tr('Tháng sau')}
          disabled={selected === high}
          onClick={() => turn(selected + 1)}
        >
          <ChevronRight size={16} />
        </button>
      </div>
      <div ref={calendar} className="pt-days" role="group" aria-label={tr('Chọn ngày để xem kỳ')}>
        {weekDays(tr.language).map((d,i) => (
          <span key={d} title={d} aria-label={d}>
            {labels[i]}
          </span>
        ))}
        {days.map((d, i) => {
          const p = periods[d.index]
          const left = !i || days[i - 1].index !== d.index || (i + offset) % 7 === 0
          const right = i === days.length - 1 || days[i + 1].index !== d.index || (i + offset) % 7 === 6
          const label =
            timeLabel(d.date, tr.language) +
            (p ? ' · ' + p.label : d.within ? ' · ' + tr('Khoảng nghỉ') : '')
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
        <strong>{period?.label ?? tr('Khoảng nghỉ')}</strong>
        <span>
          {period
            ? shortPeriod(period.startDate,period.endDate,tr.language,false)
            : active && timeLabel(active.date, tr.language)}
        </span>
      </div>
    </section>
  )
}
