import { CalendarDays, ChartNoAxesCombined, ChevronDown } from 'lucide-react'
import { useLanguage } from '../Language'
import { paceTrial, type Pace, type PaceTrial } from '@/lib/pace'
import { timeLabel } from './board-logic'

export function PaceNote({ pace, onTryDates, pending }: {
  pace: Pace | null
  onTryDates?: (trial: PaceTrial) => void
  pending?: boolean
}) {
  const t = useLanguage()
  if (!pace) return null
  const { dates, daily, remaining, days, gain, finish, target } = pace
  const date = (s: string) => timeLabel(s, t.language, true)
  const maximum = Math.max(...daily, 1)
  const minimum = Math.min(...daily, 0)
  const span = maximum - minimum
  const late = target && target < finish
  const trial = onTryDates && paceTrial(pace)
  const note = (
    <details className="pg-pace">
      <summary>
        <ChartNoAxesCombined size={16} />
        <span>
          {pace.stepTitle !== undefined
            ? t('Phần “{0}” có thể xong ngày {1}.', pace.stepTitle, date(finish))
            : t('Với tốc độ này, có thể xong ngày {0}', date(finish))}
          {trial && late && <strong>{t('Muộn hơn hạn {0}.', date(target))}</strong>}
        </span>
        <ChevronDown size={15} />
      </summary>
      <div className="pg-pace-more">
        <p>
          {pace.part
            ? t(
                'Đã làm thêm {0} trong {1} ngày. Còn {2}.',
                gain + ' ' + (pace.unit || t('nấc')),
                days,
                remaining + ' ' + (pace.unit || t('nấc')),
              )
            : t(
                'Hoàn thành thêm {0} việc trong {1} ngày. Còn {2} việc.',
                gain,
                days,
                remaining,
              )}{' '}
          {!trial && late && t('Muộn hơn hạn {0}.', date(target))}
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
          <span>{date(dates[0])}</span>
          <span>{date(dates[days - 1])}</span>
        </div>
        <small>
          {t(
            'Ước tính từ lịch sử gần đây, tính cả ngày nghỉ và phần làm lại. Lịch dự án vẫn giữ nguyên.',
          )}
        </small>
      </div>
    </details>
  )
  if (!trial || !onTryDates) return note
  return (
    <div className="pg-pace-trial">
      {note}
      <button className="pt-quiet" type="button" disabled={pending} onClick={() => onTryDates(trial)}
        aria-haspopup="dialog">
        <CalendarDays size={16} aria-hidden />
        {t('Thử dời lịch')}
      </button>
    </div>
  )
}
