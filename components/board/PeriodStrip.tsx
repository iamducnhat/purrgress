import { useState } from 'react'
import type { ProjectPlan, PlanPeriod } from '@/lib/types'
import { CalendarRange, ChevronLeft, ChevronRight, ChevronDown, Check, Layers } from 'lucide-react'
import { periodLabel, timeLabel, type BoardIndex } from './board-logic'
import { ProgressLine } from '../Progress'

type Props = {
  plan: ProjectPlan
  lookup: BoardIndex
  period: PlanPeriod
  currentId: string
  todayId: string | undefined
  choose: (id: string) => void
}

function when(period: PlanPeriod) {
  if (period.startDate.slice(0, 4) !== period.endDate.slice(0, 4))
    return periodLabel(period.startDate, period.endDate)
  const start = timeLabel(period.startDate).slice(0, 5)
  const end = timeLabel(period.endDate).slice(0, 5)
  return period.startDate === period.endDate
    ? start
    : (start.slice(3) === end.slice(3) ? start.slice(0, 2) : start) + ' – ' + end
}

export default function PeriodStrip({ plan, lookup, period, currentId, todayId, choose }: Props) {
  const { periods } = plan
  const i = lookup.periods.get(period.id)?.index ?? 0
  const [window, setWindow] = useState({ id: period.id, page: Math.floor(i / 5) })
  const page = window.id === period.id ? window.page : Math.floor(i / 5)
  const setPage = (value: number) => setWindow({ id: period.id, page: value })
  const many = periods.length > 5
  const pageCount = Math.ceil(periods.length / 5)
  const first = Math.min(page, pageCount - 1) * 5
  return (
    <nav className="pt-periods" aria-label="Kỳ của dự án">
      <div className="pt-rail-head">
        <div className="pt-rail-range">
          <CalendarRange size={16} />
          <span>{periodLabel(plan.project.startDate, plan.project.endDate)}</span>
        </div>
        <div className="pt-rail-nav">
          {periods.length > 1 && (
            <button
              className="period-scope"
              type="button"
              aria-pressed={!period.id}
              onClick={() => choose(period.id ? '' : currentId)}
            >
              <Layers size={14} />
              {period.id ? 'Xem mọi kỳ' : todayId ? 'Về kỳ này' : 'Về kỳ gần nhất'}
            </button>
          )}
          {many && (
            <div className="pt-pager">
              <button aria-label="Nhóm kỳ trước" disabled={!first} onClick={() => setPage(page - 1)}>
                <ChevronLeft size={16} />
              </button>
              <span>
                {first + 1}–{Math.min(first + 5, periods.length)} / {periods.length}
              </span>
              <button
                aria-label="Nhóm kỳ sau"
                disabled={first + 5 >= periods.length}
                onClick={() => setPage(page + 1)}
              >
                <ChevronRight size={16} />
              </button>
            </div>
          )}
        </div>
      </div>
      <div className="pt-rail">
        {periods.slice(first, first + 5).map((p, x) => {
          const { done, count } = lookup.counts.get(p.id)!
          return (
            <button
              key={p.id}
              type="button"
              className="pt-period"
              aria-pressed={p.id === period.id}
              aria-current={p.id === todayId ? 'date' : undefined}
              title={
                p.label +
                ' · ' +
                periodLabel(p.startDate, p.endDate) +
                ' · ' +
                (count ? done + '/' + count + ' việc đã xong' : 'Chưa có việc')
              }
              onClick={() => choose(p.id)}
            >
              <span className="pt-number">
                {count && done === count ? <Check size={13} /> : String(first + x + 1).padStart(2, '0')}
              </span>
              <span className="pt-period-name">{p.label}</span>
              <span className="pt-period-ratio">{count ? done + '/' + count : '—'}</span>
              <span className="pt-period-dates">
                {when(p)}
                {p.id === todayId ? ' · Hiện tại' : ''}
              </span>
              <ProgressLine done={done} total={count} />
            </button>
          )
        })}
      </div>
      <label className="pt-select-period">
        <CalendarRange size={18} />
        <span className="pt-selected-period" aria-hidden="true">
          <strong>{period.id ? i + 1 + '. ' + period.label : 'Tất cả các kỳ'}</strong>
          <small>
            {period.id
              ? periodLabel(period.startDate, period.endDate)
              : periods.length + ' kỳ · ' + periodLabel(plan.project.startDate, plan.project.endDate)}
          </small>
        </span>
        <ChevronDown size={15} />
        <select aria-label="Chọn kỳ" value={period.id} onChange={(e) => choose(e.target.value)}>
          {periods.length > 1 && <option value="">Tất cả các kỳ</option>}
          {periods.map((p, x) => (
            <option key={p.id} value={p.id}>
              {x + 1}. {p.label} · {when(p)}
            </option>
          ))}
        </select>
      </label>
    </nav>
  )
}
