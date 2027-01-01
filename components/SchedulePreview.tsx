import { useLanguage } from '@/components/Language'
import { useState } from 'react'
import { usePhoneBoard } from './board/usePhoneBoard'
import { atAnchor, readingPages } from '@/lib/reading-pages'
import { PageTurn } from './board/PageTurn'
import { Flag } from 'lucide-react'
import type { PlanMilestone, PlanPeriod, PlanTask } from '@/lib/types'
import { shortPeriod } from '@/lib/calendar-format'
import { ProgressLine } from './Progress'
const day = (date: string) => Date.parse(date + 'T00:00:00Z') / 86400000

export default function SchedulePreview({
  periods,
  milestones,
  tasks,
  openPeriod,
}: {
  periods: PlanPeriod[]
  milestones: PlanMilestone[]
  tasks?: PlanTask[]
  openPeriod?: (id: string) => void
}) {
  const tr = useLanguage()
  const phone = usePhoneBoard()
  const [anchor, move] = useState(0)
  const pages = readingPages(periods, phone?3:5,()=>1)
  const page = atAnchor(pages, Math.min(anchor,periods.length-1))
  if (!periods.length) return null
  const beginning = day(periods[0].startDate),
    span = day(periods.at(-1)!.endDate) - beginning + 1
  const counts = new Map<string, { total: number; done: number }>()
  for (const t of tasks ?? []) {
    const count = counts.get(t.periodId) ?? { total: 0, done: 0 }
    if (t.status === 'done') count.done++
    count.total++
    counts.set(t.periodId, count)
  }
  const gates = new Map<string, string[]>()
  for (const m of milestones) {
    if (!m.name.trim()) continue
    const values = gates.get(m.periodId) ?? []
    values.push(m.name)
    gates.set(m.periodId, values)
  }
  return (
    <div className={'pt-schedule schedule-preview' + (tasks ? ' pt-schedule-progress' : '')}>
      {!tasks && (
        <div className="pt-time-length">
          {' '}
          {tr('{0} ngày', span)} <span>·</span> {tr('{0} kỳ', periods.length)}{' '}
        </div>
      )}
      <div
        className="pt-time-list timeline-list"
        role="list"
        aria-label={tasks ? tr('Tiến độ từng kỳ') : tr('Lịch dự kiến')}
      >
        {pages[page].rows.map((p, i) => {
          const n = counts.get(p.id)
          const names = gates.get(p.id)
          const content = (
            <>
              <span className="pt-time-label" data-user-content>{p.label}</span>
              <span className="pt-when">{shortPeriod(p.startDate, p.endDate, tr.language)}</span>
              <span className="pt-time-track">
                {tasks ? (
                  <>
                    <ProgressLine done={n?.done ?? 0} total={n?.total ?? 0} />
                    <span>{n ? n.done + '/' + n.total : '—'}</span>
                  </>
                ) : (
                  <span className="pt-gantt" aria-hidden="true">
                    <span
                      style={{
                        left: ((day(p.startDate) - beginning) * 100) / span + '%',
                        width: ((day(p.endDate) - day(p.startDate) + 1) * 100) / span + '%',
                      }}
                    />
                  </span>
                )}
              </span>
              {names && (
                <span className="pt-time-gates" data-user-content>
                  {names.map((name, j) => (
                    <span key={j}>
                      <Flag size={12} />
                      {name}
                    </span>
                  ))}
                </span>
              )}
            </>
          )
          return (
            <div role="listitem" key={p.id}>
              {openPeriod ? (
                <button
                  type="button"
                  className="pt-period-line period-line"
                  onClick={() => openPeriod(p.id)}
                >
                  {content}
                </button>
              ) : (
                <div className="pt-period-line period-line" data-period={pages[page].first+i}>
                  {content}
                </div>
              )}
            </div>
          )
        })}
      </div>
      <PageTurn pages={pages} index={page} total={periods.length} move={move}/>
    </div>
  )
}
