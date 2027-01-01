import { useLanguage } from '@/components/Language'
import { sampleDays } from '@/lib/practice'
import { timeLabel } from '@/lib/calendar-format'

type Day = (typeof sampleDays)[number]

export function DateChoices({
  day,
  update,
  short = false,
  label,
}: {
  day: Day
  short?: boolean
  label?: string
  update: (n: Day) => void
}) {
  const t = useLanguage()
  return (
    <div className="pg-trial-dates" data-short={short} role="group" aria-label={label ?? t('Hạn')}>
      {short && (
        <b>
          {new Intl.DateTimeFormat(t.language, { month: 'short', timeZone: 'UTC' }).format(
            new Date('2027-03-05T00:00:00Z'),
          )}
        </b>
      )}
      {sampleDays.map((item) => (
        <button
          key={item}
          type="button"
          aria-label={timeLabel('2027-03-' + item, t.language, false)}
          aria-pressed={item === day}
          onClick={() => update(item)}
        >
          {short ? item : timeLabel('2027-03-' + item, t.language, false)}
        </button>
      ))}
    </div>
  )
}
