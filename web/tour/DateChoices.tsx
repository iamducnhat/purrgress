import { useLanguage } from '@/components/Language'
import { sampleDays } from '@/lib/practice'
import { timeLabel } from '@/lib/calendar-format'

type Day = (typeof sampleDays)[number]

export function DateChoices({ day, update }: { day: Day; update: (n: Day) => void }) {
  const t = useLanguage()
  return (
    <div className="pg-trial-dates" role="group" aria-label={t('Hạn')}>
      {sampleDays.map((item) => (
        <button key={item} type="button" aria-pressed={item === day} onClick={() => update(item)}>
          {timeLabel('2027-03-' + item, t.language, false)}
        </button>
      ))}
    </div>
  )
}
