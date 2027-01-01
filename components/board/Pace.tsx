import { useState } from 'react'
import FocusPanel from './FocusPanel'
import { CalendarDays, ChartNoAxesCombined, ChevronDown } from 'lucide-react'
import { useLanguage } from '../Language'
import { paceTrial, type Pace, type PaceTrial } from '@/lib/pace'
import { timeLabel } from './board-logic'

export function PaceNote({
  pace,
  onTryDates,
  pending,
  compact,
}: {
  compact?: boolean
  pace: Pace | null
  onTryDates?: (trial: PaceTrial) => void
  pending?: boolean
}) {
  const t = useLanguage()
  const [details, show] = useState(false)
  if (!pace) return null
  const { dates, daily, remaining, days, gain, finish, target } = pace
  const date = (s: string) => timeLabel(s, t.language, true)
  const maximum = Math.max(...daily, 1)
  const minimum = Math.min(...daily, 0)
  const span = maximum - minimum
  const late = target && target < finish
  const trial = onTryDates && paceTrial(pace)
  const note = (
    <details className="pg-pace" open>
      <summary>
        <ChartNoAxesCombined size={16} />
        <span>
          {pace.stepTitle !== undefined ? (
            <>
              {pace.stepTitle} · {date(finish)}
            </>
          ) : (
            t('Với tốc độ này, có thể xong ngày {0}', date(finish))
          )}
          {late && (
            <strong>
              {t('Hạn')} · {date(target)}
            </strong>
          )}
        </span>
        <ChevronDown size={15} />
      </summary>
      <div className="pg-pace-more">
        <p>
          {pace.part ? (
            <>
              +{gain} {pace.unit || t('nấc')} / {t('{0} ngày', days)} ·{' '}
              {t('Còn {0} {1}', remaining, pace.unit || t('nấc'))}
            </>
          ) : (
            t('Hoàn thành thêm {0} việc trong {1} ngày. Còn {2} việc.', gain, days, remaining)
          )}
        </p>
        <div className="pg-pace-days" role="list" aria-label={t('Thay đổi mỗi ngày')}>
          {daily.map((value, i) => {
            const tip = date(dates[i]) + ' · ' + (value > 0 ? '+' : '') + value
            return (
              <span key={i} role="listitem" title={tip} aria-label={tip}>
                <i
                  style={{
                    bottom: ((Math.min(0, value) - minimum) / span) * 100 + '%',
                    height: (Math.abs(value) / span) * 100 + '%',
                  }}
                  data-negative={value < 0}
                />
              </span>
            )
          })}
        </div>
        <div className="pg-pace-dates">
          <span>
            {timeLabel(dates[0], t.language, dates[0].slice(0, 4) !== dates[days - 1].slice(0, 4))}
          </span>
          <span>{date(dates[days - 1])}</span>
        </div>
        <small>{t('Tính cả ngày nghỉ và phần làm lại.')}</small>
      </div>
    </details>
  )
  if (compact)
    return (
      <>
        <button
          type="button"
          className="pt-link pg-pace-open"
          aria-haspopup="dialog"
          onClick={() => show(true)}
        >
          <ChartNoAxesCombined size={16} />
          {t('Dự kiến xong {0}', date(finish))}
          <ChevronDown size={15} />
        </button>
        {details && (
          <FocusPanel title={t('Tiến độ')} close={() => show(false)}>
            {note}
          </FocusPanel>
        )}
      </>
    )
  if (!trial || !onTryDates) return note
  return (
    <div className="pg-pace-trial">
      {note}
      <button
        className="pt-quiet"
        type="button"
        disabled={pending}
        onClick={() => onTryDates(trial)}
      >
        <CalendarDays size={16} aria-hidden />
        {t('Thử dời lịch')}
      </button>
    </div>
  )
}
