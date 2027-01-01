import { useLanguage } from '@/components/Language'
import { useState } from 'react'
import FocusPanel from '../board/FocusPanel'
import { duration } from '@/lib/duration'
import { CalendarDays, Check, ChevronRight, Flag, Target, UsersRound } from 'lucide-react'
import { extractLines, type Brief } from '@/lib/intake'
import type { PlanPeriod } from '@/lib/types'
import { initials } from '../board/view'
import { shortPeriod } from '@/lib/calendar-format'
import MonthView from './MonthView'
import SchedulePreview from '../SchedulePreview'

export default function ProjectPreview({
  brief,
  periods,
  step,
  error,
  editing,
}: {
  brief: Brief
  periods: PlanPeriod[]
  step: number
  error: string
  editing: boolean
}) {
  const tr = useLanguage()
  const criteria = extractLines(brief.criteria)
  const objectives = brief.goals
  const [opened, show] = useState(false)
  const close = () => show(false)
  const first = periods[0]
  const start = Date.parse(brief.startDate)
  const days = 1 + (Date.parse(brief.endDate) - start) / 86400000
  return (
    <div className="pt-preview">
      {step !== 1 && (
        <div className="pt-preview-text">
          {editing && <span className="pt-stamp">{tr('Sau khi sửa')}</span>}
          <h2 data-user-content={!!brief.name.trim() || undefined}>
            {brief.name.trim() || tr('Dự án mới')}
          </h2>
          {!!brief.objective.trim() && brief.objective.trim() !== brief.name.trim() && (
            <p data-user-content>{brief.objective.trim()}</p>
          )}
          {criteria.length > 0 && (
            <ul className="pt-checks" data-user-content>
              {criteria.map((c, i) => (
                <li key={i}>
                  <Check size={15} />
                  {c}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {step >= 2 && (
        <div className="pt-preview-meta">
          <div>
            <UsersRound size={15} />
            {brief.people.length ? (
              <ul className="pt-people">
                {brief.people.map((p, i) => (
                  <li key={p.id} title={p.role}>
                    <span data-user-content className="pt-avatar" data-tint={i % 3}>
                      {initials(p.name) || String(i + 1)}
                    </span>
                    <strong data-user-content={!!p.name || undefined}>
                      {p.name || tr('Thành viên {0}', i + 1)}
                    </strong>
                    {(p.role || p.capacityMinutesPerWeek !== null) && (
                      <small data-user-content>
                        {[
                          p.role,
                          p.capacityMinutesPerWeek === null
                            ? ''
                            : tr('{0}/tuần', duration(p.capacityMinutesPerWeek, tr.language)),
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </small>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <span>{tr('Cá nhân')}</span>
            )}
          </div>
          <div>
            <Target size={15} />
            {objectives.length ? (
              <ul className="pt-objectives">
                {objectives.map((g, i) => (
                  <li key={g.id} data-user-content={!!g.name || undefined}>
                    {g.name || tr('Mục tiêu {0}', i + 1)}
                  </li>
                ))}
              </ul>
            ) : (
              <span>{tr('1 mục tiêu chung')}</span>
            )}
          </div>
          {brief.milestones.length > 0 && (
            <div>
              <Flag size={15} />
              <span>{tr('{0} mốc bàn giao', brief.milestones.length)}</span>
            </div>
          )}
        </div>
      )}
      <div className="pt-preview-schedule">
        {first ? (
          <>
            {step === 1 && (
              <MonthView periods={periods} start={brief.startDate} end={brief.endDate} />
            )}
            <button
              type="button"
              className="pt-preview-range"
              aria-haspopup="dialog"
              aria-label={tr('Xem tất cả các kỳ') + ' · ' + tr('{0} kỳ', periods.length)}
              onClick={() => show(true)}
            >
              <CalendarDays size={17} />
              <span>
                {step !== 1 && (
                  <strong>{shortPeriod(brief.startDate, brief.endDate, tr.language)}</strong>
                )}
                {step !== 1 && tr('{0} ngày', days) + ' · '}
                {tr('{0} kỳ', periods.length)}
              </span>
              <ChevronRight size={16} />
              {step !== 1 && (
                <span className="pt-bands" aria-hidden="true">
                  {periods.map((p) => (
                    <i
                      key={p.id}
                      style={{
                        left: (((Date.parse(p.startDate) - start) / 86400000) * 100) / days + '%',
                        width:
                          ((1 + (Date.parse(p.endDate) - Date.parse(p.startDate)) / 86400000) *
                            100) /
                            days +
                          '%',
                      }}
                    />
                  ))}
                </span>
              )}
            </button>
            {opened && (
              <FocusPanel title={tr('Lịch dự án')} back={close} close={close}>
                <SchedulePreview periods={periods} milestones={brief.milestones} />
              </FocusPanel>
            )}
          </>
        ) : (
          <p className="pt-hint">{error || tr('Chọn ngày bắt đầu và hạn cuối để xem lịch.')}</p>
        )}
      </div>
    </div>
  )
}
