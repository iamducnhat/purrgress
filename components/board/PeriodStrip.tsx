import { progressUnits } from '@/lib/subtasks'
import { useLanguage } from '@/components/Language'
import { useId, useState } from 'react'
import type { ProjectPlan, PlanPeriod } from '@/lib/types'
import {
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Check,
  Layers,
  Pencil,
} from 'lucide-react'
import { periodLabel, type BoardIndex } from './board-logic'
import { ProgressLine } from '../Progress'

type Props = {
  plan: ProjectPlan
  lookup: BoardIndex
  period: PlanPeriod
  phoneSummary?: string
  shortProgress?: string
  currentId: string
  todayId: string | undefined
  edit?: () => void
  choose: (id: string) => void
}

export default function PeriodStrip({
  plan,
  lookup,
  period,
  currentId,
  shortProgress,
  phoneSummary,
  todayId,
  choose,
  edit,
}: Props) {
  const tr = useLanguage()
  const summaryId = useId()
  const { periods } = plan
  const i = lookup.periods.get(period.id)?.index ?? 0
  const [window, setWindow] = useState({ id: period.id, page: Math.floor(i / 5) })
  const page = window.id === period.id ? window.page : Math.floor(i / 5)
  const setPage = (value: number) => setWindow({ id: period.id, page: value })
  const many = periods.length > 5
  const pageCount = Math.ceil(periods.length / 5)
  const first = Math.min(page, pageCount - 1) * 5
  return (
    <nav className="pt-periods" aria-label={tr('Kỳ của dự án')}>
      <div className="pt-rail-head">
        <div className="pt-rail-range">
          <CalendarRange size={16} />
          <span data-user-content>{periodLabel(plan.project.startDate, plan.project.endDate, tr.language)}</span>
          {edit && (
            <button
              type="button"
              className="pg-pen"
              aria-label={tr('Sửa lịch')}
              title={tr('Sửa lịch')}
              onClick={edit}
            >
              <Pencil size={13} />
            </button>
          )}
        </div>
        <div className="pt-rail-nav">
          {periods.length > 1 && (
            <button
              className="period-scope"
              type="button"
              aria-pressed={!period.id}
              onClick={() => choose(period.id ? '' : currentId)}
            >
              <Layers size={16} />
              {period.id ? tr('Xem mọi kỳ') : todayId ? tr('Về kỳ này') : periods[0].id === currentId ? tr('Kỳ {0}', 1) : tr('Về kỳ gần nhất')}
            </button>
          )}
          {many && (
            <div className="pt-pager">
              <button
                aria-label={tr('Nhóm kỳ trước')}
                disabled={!first}
                onClick={() => setPage(page - 1)}
              >
                <ChevronLeft size={16} />
              </button>
              <span>
                {first + 1}–{Math.min(first + 5, periods.length)} / {periods.length}
              </span>
              <button
                aria-label={tr('Nhóm kỳ sau')}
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
                periodLabel(p.startDate, p.endDate, tr.language) +
                ' · ' +
                (count ? tr('{0}/{1} việc đã xong', done, count) : tr('Chưa có việc'))
              }
              onClick={() => choose(p.id)}
            >
              <span className="pt-number">
                {count && done === count ? (
                  <Check size={13} />
                ) : (
                  String(first + x + 1).padStart(2, '0')
                )}
              </span>
              <span className="pt-period-name" data-user-content>
                {p.label}
              </span>
              <span className="pt-period-ratio">{count ? done + '/' + count : '—'}</span>
              <span className="pt-period-dates">
                <span data-user-content>
                  {periodLabel(p.startDate, p.endDate, tr.language, false)}
                </span>
                {p.id === todayId ? ' ' + tr('· Hiện tại') : ''}
              </span>
              <ProgressLine
                done={progressUnits(plan.tasks.filter((task) => task.periodId === p.id))}
                total={count}
              />
            </button>
          )
        })}
      </div>
      <label className="pt-select-period">
        <CalendarRange size={18} />
        <span className="pt-selected-period" aria-hidden="true">
          <strong data-user-content={!!period.id || undefined}>
            {period.id ? period.label : phoneSummary ? tr('Mọi kỳ') : tr('Tất cả các kỳ')}
          </strong>
          {shortProgress && <small className="pt-period-short">{shortProgress}</small>}
          <small id={summaryId}>
            {phoneSummary ??
              (period.id
                ? periodLabel(period.startDate, period.endDate, tr.language)
                : tr(
                    '{0} kỳ · {1}',
                    periods.length,
                    periodLabel(plan.project.startDate, plan.project.endDate, tr.language),
                  ))}
          </small>
        </span>
        <ChevronDown size={15} />
        <select
          aria-label={tr('Chọn kỳ')}
          aria-describedby={phoneSummary ? summaryId : undefined}
          value={period.id}
          onChange={(e) => choose(e.target.value)}
        >
          {periods.length > 1 && <option value="">{tr('Tất cả các kỳ')}</option>}
          {periods.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label} · {periodLabel(p.startDate, p.endDate, tr.language, false)}
              {p.id === todayId ? ' ' + tr('· Hiện tại') : ''}
            </option>
          ))}
        </select>
      </label>
    </nav>
  )
}
