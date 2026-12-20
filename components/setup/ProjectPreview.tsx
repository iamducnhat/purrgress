import { useLanguage } from '@/components/Language'
import { LANGUAGE_NAMES } from '@/lib/languages'
import { duration } from '@/lib/duration'
import { CalendarDays, Check, CircleDashed, Flag, Target, UsersRound } from 'lucide-react'
import { extractLines, type Brief } from '@/lib/intake'
import type { PlanPeriod } from '@/lib/types'
import { initials } from '../board/view'
import { periodLabel } from '../board/board-logic'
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
  const first = periods[0],
    last = periods.at(-1)
  return (
    <div className="pt-preview">
      <div className="pt-preview-text">
        <div className="pt-stamp">
          <span>
            <CircleDashed size={15} />
            {editing ? tr('Sau khi sửa') : tr('Xem trước')}
          </span>
          <span>{LANGUAGE_NAMES[brief.language]}</span>
        </div>
        <h2>{brief.name.trim() || tr('Dự án mới')}</h2>
        {step !== 1 && !!brief.objective.trim() && <p>{brief.objective.trim()}</p>}
        {criteria.length > 0 && step !== 1 && (
          <ul className="pt-checks">
            {criteria.map((c, i) => (
              <li key={i}>
                <Check size={15} />
                {c}
              </li>
            ))}
          </ul>
        )}
      </div>
      {step >= 2 && (
        <div className="pt-preview-meta">
          <div>
            <UsersRound size={15} />
            {brief.people.length ? (
              <ul className="pt-people">
                {brief.people.map((p, i) => (
                  <li key={p.id} title={p.role}>
                    <span className="pt-avatar" data-tint={i % 3}>
                      {initials(p.name) || String(i + 1)}
                    </span>
                    <strong>{p.name || tr('Thành viên {0}', i + 1)}</strong>
                    {(p.role || p.capacityMinutesPerWeek !== null) && (
                      <small>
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
                  <li key={g.id}>{g.name || tr('Mục tiêu {0}', i + 1)}</li>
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
        <div className="pt-stamp">
          <span>
            <CalendarDays size={15} />
            {step === 0 ? tr('Lịch dự kiến') : tr('Lịch dự án')}
          </span>
          {!!first && !!last && (
            <span>
              {step === 1
                ? tr('{0} kỳ', periods.length)
                : periodLabel(brief.startDate, brief.endDate, tr.language)}
            </span>
          )}
        </div>
        {first ? (
          step === 1 ? (
            <>
              <MonthView periods={periods} start={brief.startDate} end={brief.endDate} />
              <details className="pt-show-calendar">
                <summary>{tr('Xem tất cả các kỳ')}</summary>
                <SchedulePreview periods={periods} milestones={brief.milestones} />
              </details>
            </>
          ) : (
            <SchedulePreview periods={periods} milestones={brief.milestones} />
          )
        ) : (
          <p className="pt-hint">{error || tr('Chọn ngày bắt đầu và hạn cuối để xem lịch.')}</p>
        )}
      </div>
    </div>
  )
}
