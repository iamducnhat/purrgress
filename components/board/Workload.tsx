import { useLanguage } from '@/components/Language'
import { duration } from '@/lib/duration'
import { AlertTriangle, ArrowUpRight, ChevronRight, Clock3, UsersRound } from 'lucide-react'
import type { assessWorkload } from '@/lib/workload'
import { initials } from './view'

type Props = {
  load: ReturnType<typeof assessWorkload>
  open: (person: string, period?: string) => void
}

export default function Workload({ load, open }: Props) {
  const tr = useLanguage()
  if (!load.rows.length) return null
  return (
    <section className="pt-load-desk">
      <div className="pt-load-summary">
        <h3>
          <UsersRound size={18} />
          {tr('Thành viên')} <small>{load.rows.length}</small>
        </h3>
        {!!load.unassigned && (
          <button type="button" className="pt-link" onClick={() => open('')}>
            {' '}
            {tr('{0} việc chưa giao', load.unassigned)} <ArrowUpRight size={15} />
          </button>
        )}
      </div>
      <p className="pt-hint">
        {tr(
          'Tổng thời gian tính cả việc đã xong. Nếu nhiều người cùng làm một việc, mỗi người được tính số giờ như nhau.',
        )}
      </p>
      {load.rows.map(({ person, assignments }, i) => (
        <div className="pt-load-person" key={person.id}>
          <div className="pt-load-who">
            <span className="pt-avatar" aria-hidden="true" data-tint={i % 3}>
              {initials(person.name)}
            </span>
            <div>
              <strong>{person.name}</strong>
              <small>{person.role}</small>
            </div>
            <span>
              <Clock3 size={14} />
              {person.capacityMinutesPerWeek === null
                ? tr('Chưa đặt giờ')
                : tr('{0}/tuần', duration(person.capacityMinutesPerWeek, tr.language))}
            </span>
          </div>
          {!assignments.length ? (
            <p className="pt-hint">{tr('Chưa có việc.')}</p>
          ) : (
            assignments.map((a) => {
              const known = a.tasks > a.missing
              const capacity = a.available
              const over = a.excess > 0
              const scale = Math.max(a.minutes, capacity ?? 0, 1)
              const hint = known
                ? duration(a.minutes, tr.language) +
                  (capacity !== null ? ' / ' + duration(capacity, tr.language) : '')
                : tr('Chưa ước lượng')
              return (
                <button
                  type="button"
                  key={a.period.id}
                  onClick={() => open(person.id, a.period.id)}
                  className="pt-load-assignment"
                  data-over={over}
                >
                  <span className="visually-hidden">{tr('Xem việc của {0} trong', person.name)} </span>
                  <span className="pt-load-key">
                    <span>
                      {a.period.label} <small>{tr('· {0} việc', a.tasks)}</small>
                    </span>
                    <span>{hint}</span>
                  </span>
                  {known && capacity !== null && (
                    <span className="pt-load-bars" aria-hidden="true">
                      <i
                        style={{
                          width: Math.min(100, (100 * Math.min(capacity, a.minutes)) / scale) + '%',
                        }}
                      />
                      {over && <i style={{ flex: 1 }} />}
                    </span>
                  )}
                  {over && (
                    <strong>
                      <AlertTriangle size={14} /> {tr('Vượt {0}', duration(a.excess, tr.language))}{' '}
                    </strong>
                  )}
                  {known && a.missing > 0 && (
                    <span className="pt-hint">{tr('Còn {0} việc chưa ước lượng.', a.missing)}</span>
                  )}
                  <ChevronRight size={16} aria-hidden="true" />
                </button>
              )
            })
          )}
        </div>
      ))}
    </section>
  )
}
