import { useState } from 'react'
import { useLanguage } from '@/components/Language'
import { duration } from '@/lib/duration'
import {
  AlertTriangle,
  ArrowUpRight,
  ChevronDown,
  Pencil,
  UserRoundPlus,
  WandSparkles,
} from 'lucide-react'
import type { assessWorkload } from '@/lib/workload'
import type { ProjectPlan } from '@/lib/types'
import type { EditProject } from '../setup/ProjectEditor'
import type { BoardIndex } from './board-logic'
import type { Branch } from './overview-data'
import { TaskReference } from './Inspector'
import { initials, matches, type StatusFilter } from './view'

type Props = {
  plan: ProjectPlan
  rows: Branch[]
  load: ReturnType<typeof assessWorkload>
  index: BoardIndex
  periodId: string
  today: string
  open: (id: string) => void
  filter: (row: Branch, period?: string, status?: StatusFilter) => void
  edit?: EditProject
  assign?: (scope: string[]) => void
}

type Breakdown = 'all' | 'late' | 'missing' | 'blocked' | 'done'
export default function Workload({
  plan,
  rows,
  load,
  index,
  periodId,
  today,
  open,
  filter,
  edit,
  assign,
}: Props) {
  const tr = useLanguage()
  const [metric, chooseMetric] = useState<'tasks' | 'effort'>('effort')
  const [detail, expand] = useState<{ id: string; kind: Breakdown; limit: number } | null>(null)
  const scope = plan.tasks.filter((t) => !periodId || t.periodId === periodId)
  const pending = scope.filter((t) => t.status !== 'done')
  const known = scope.some((t) => t.effortMinutes !== null)
  const effort = known && metric === 'effort'
  const scale = Math.max(1, ...rows.map((r) => (effort ? r.minutes : r.tasks.length)))
  const [page, changePage] = useState(0)
  const pageSize = 8
  const count = plan.periods.length
  const current = Math.min(page, Math.max(0, Math.ceil(count / pageSize) - 1))
  const periods = periodId
    ? plan.periods.filter((p) => periodId === p.id)
    : plan.periods.slice(current * pageSize, (current + 1) * pageSize)
  const team = !!plan.people.length
  const fmt = (n: number) => duration(n, tr.language)
  const missing = scope.filter((t) => t.effortMinutes === null).length
  const show = (id: string, kind: Breakdown) => {
    expand(detail?.id === id && detail.kind === kind ? null : { id, kind, limit: 10 })
  }

  return (
    <section className="pg-load">
      <div className="pg-ov-line">
        <h3>{team ? tr('Phân công theo thành viên') : tr('Tiến độ theo mục tiêu')}</h3>
        {known && (
          <div role="group" aria-label={tr('Đơn vị')} className="pg-load-switch">
            <button type="button" aria-pressed={!effort} onClick={() => chooseMetric('tasks')}>
              {tr('Tổng số việc')}
            </button>
            <button type="button" aria-pressed={effort} onClick={() => chooseMetric('effort')}>
              {tr('Giờ dự kiến')}
            </button>
          </div>
        )}
      </div>
      <div className="pg-load-key">
        <span>
          <i />
          {tr('Đã xong')}
        </span>
        <span>
          <i />
          {tr('Còn lại')}
        </span>
        <small>
          {effort ? tr('Giờ dự kiến') : tr('Tổng số việc')} ·{' '}
          {effort ? fmt(scope.reduce((sum, t) => sum + (t.effortMinutes ?? 0), 0)) : scope.length}
        </small>
      </div>
      {rows.map((row) => {
        const { id, name, tasks, done } = row
        const person = team ? index.people.get(id) : undefined
        const entry = person ? load.rows[person.index] : undefined
        const over = entry?.assignments.filter(
          (a) => a.excess && (!periodId || periodId === a.period.id),
        )
        const active = detail?.id === id ? detail : null
        const label = name || tr('Chưa phân công')
        const completed = effort ? row.finished : done
        const total = effort ? row.minutes : tasks.length
        const knownTasks = tasks.length - row.missing
        const matching = active ? tasks.filter((t) => matches(t, index, active.kind, today)) : []
        return (
          <div key={id} className="pg-load-row" data-person-tone={row.tint}>
            <div className="pg-load-wrap">
              <button
                className="pg-load-main"
                type="button"
                aria-expanded={active?.kind === 'all'}
                disabled={!tasks.length}
                onClick={() => show(id, 'all')}
              >
                <span className="pt-avatar" aria-hidden="true">
                  {name ? initials(name) : '–'}
                </span>
                <span className="pg-load-copy">
                  <span className="pg-load-name">
                    <strong>{label}</strong>
                    {person && <small>{person.role}</small>}
                  </span>
                  <span className="pg-load-numbers">
                    {!tasks.length ? (
                      tr('Chưa có việc')
                    ) : effort && !knownTasks ? (
                      tr('Chưa ước lượng')
                    ) : (
                      <>
                        <b>{effort ? fmt(completed) : completed}</b>{' '}
                        <span>/ {effort ? fmt(total) : total}</span>
                      </>
                    )}
                  </span>
                </span>
                <span className="pg-load-meter">
                  <span className="pg-load-bars" aria-hidden="true">
                    <i style={{ width: (completed * 100) / scale + '%' }} />
                    <i style={{ width: ((total - completed) * 100) / scale + '%' }} />
                  </span>
                </span>
                <ChevronDown size={15} aria-hidden="true" />
              </button>
              {edit && id && (
                <button
                  type="button"
                  className="pg-pen"
                  aria-label={tr('Sửa “{0}”', label)}
                  title={tr('Sửa “{0}”', label)}
                  onClick={() => edit(team ? 'team' : 'goals', id)}
                >
                  <Pencil size={14} />
                </button>
              )}
            </div>
            {tasks.length > 0 && (
              <div className="pg-load-flags">
                <button
                  type="button"
                  aria-expanded={active?.kind === 'done'}
                  disabled={done === 0}
                  onClick={() => show(id, 'done')}
                >
                  {tr('{0}/{1} việc đã xong', done, tasks.length)}
                </button>
                {row.blocked > 0 && (
                  <button
                    type="button"
                    aria-expanded={active?.kind === 'blocked'}
                    onClick={() => show(id, 'blocked')}
                  >
                    {tr('Đang chờ')} · {row.blocked}
                  </button>
                )}
                {row.late > 0 && (
                  <button
                    type="button"
                    className="pg-risk"
                    aria-expanded={active?.kind === 'late'}
                    onClick={() => show(id, 'late')}
                  >
                    {tr('Quá hạn')} · {row.late}
                  </button>
                )}
                {row.missing > 0 && (
                  <button
                    type="button"
                    aria-expanded={active?.kind === 'missing'}
                    onClick={() => show(id, 'missing')}
                  >
                    {tr('Chưa ước lượng')} · {row.missing}
                  </button>
                )}
                {!!over?.length &&
                  over.slice(0, 2).map((a) => (
                    <button
                      type="button"
                      key={a.period.id}
                      className="pg-risk"
                      onClick={() => filter(row, a.period.id)}
                    >
                      <AlertTriangle size={13} />
                      {a.period.label} · {tr('Vượt {0}', fmt(a.excess))}
                    </button>
                  ))}
              </div>
            )}
            {active && (
              <div className="pg-load-detail">
                {matching.slice(0, active.limit).map((t) => (
                  <TaskReference key={t.id} item={t} lookup={index} open={open} />
                ))}
                <div className="pg-ov-line">
                  {active.limit < matching.length && (
                    <button
                      type="button"
                      className="pt-link"
                      onClick={() => expand({ ...active, limit: active.limit + 20 })}
                    >
                      {tr('Xem thêm {0} việc', Math.min(20, matching.length - active.limit))}
                    </button>
                  )}
                  <button
                    type="button"
                    className="pt-link"
                    onClick={() => filter(row, periodId, active.kind)}
                  >
                    {tr('Mở bảng')} · {label} <ArrowUpRight size={14} />
                  </button>
                </div>
              </div>
            )}
          </div>
        )
      })}
      <p className="pt-hint pg-load-footnote">
        {effort &&
          tr('Đây là thời gian dự kiến. Việc chung được chia đều cho những người phụ trách.')}
        {!effort &&
          team &&
          tr('Việc chung hiện ở từng người và chỉ tính một lần trong tổng dự án.')}
        {missing > 0 && ' ' + tr('Còn {0} việc chưa ước lượng.', missing)}
      </p>
      {team && (
        <div className="pg-timetable">
          <div className="pg-ov-line">
            <h3>{tr('Khối lượng theo kỳ')}</h3>
            {assign && pending.length > 0 && (
              <button
                disabled={pending.length > 100}
                type="button"
                className="pt-quiet"
                onClick={() => assign(pending.map((t) => t.id))}
              >
                <WandSparkles size={15} /> {tr('Thử phân công')}
              </button>
            )}
          </div>
          {assign && pending.length > 100 && (
            <p className="pt-hint">
              {tr('Chọn một kỳ có tối đa 100 việc chưa xong để thử phân công.')}
            </p>
          )}
          <p className="pt-hint">
            {tr(
              'Giờ dự kiến so với thời gian mỗi người có thể dành cho dự án. Chọn một ô để xem việc.',
            )}
          </p>
          {!periodId && count > pageSize && (
            <select
              className="pg-period-page"
              aria-label={tr('Kỳ của dự án')}
              value={current}
              onChange={(e) => changePage(Number(e.target.value))}
            >
              {Array.from({ length: Math.ceil(count / pageSize) }, (_, i) => (
                <option key={i} value={i}>
                  {plan.periods[i * pageSize].label} –{' '}
                  {plan.periods[Math.min(count, (i + 1) * pageSize) - 1].label}
                </option>
              ))}
            </select>
          )}
          <div key={current} className="pg-matrix">
            <table>
              <thead>
                <tr>
                  <th scope="col">{tr('Thành viên')}</th>
                  {periods.map((p) => (
                    <th key={p.id} scope="col">
                      {p.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {load.rows.map(({ person, assignments }, i) => {
                  const data = new Map(assignments.map((a) => [a.period.id, a]))
                  const row = rows[i]
                  return (
                    <tr key={person.id} data-person-tone={row.tint}>
                      <th scope="row">
                        {person.name}
                        <small>
                          {person.capacityMinutesPerWeek === null
                            ? tr('Chưa đặt giờ')
                            : tr('{0}/tuần', fmt(person.capacityMinutesPerWeek))}
                        </small>
                      </th>
                      {periods.map((p) => {
                        const a = data.get(p.id)
                        if (!a)
                          return (
                            <td key={p.id}>
                              <span aria-label={tr('Chưa có việc')}>—</span>
                            </td>
                          )
                        const full = a.available
                        const fill =
                          full === null || !full
                            ? 0
                            : Math.min(100, Math.round((100 * a.minutes) / full))
                        const hours = a.tasks === a.missing ? tr('Chưa ước lượng') : fmt(a.minutes)
                        const line = full !== null ? hours + ' / ' + fmt(full) : hours
                        return (
                          <td key={p.id}>
                            <button
                              type="button"
                              data-over={a.excess > 0}
                              onClick={() => filter(row, p.id)}
                              aria-label={[
                                person.name,
                                p.label,
                                line,
                                tr('{0} việc', a.tasks),
                                a.excess && tr('Vượt {0}', fmt(a.excess)),
                                a.missing && tr('Còn {0} việc chưa ước lượng.', a.missing),
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            >
                              {line}
                              {full !== null && a.tasks > a.missing && (
                                <span className="pg-cell-fill" aria-hidden="true">
                                  <i style={{ width: (a.excess ? 100 : fill) + '%' }} />
                                </span>
                              )}
                              {!!a.excess && <small>{tr('Vượt {0}', fmt(a.excess))}</small>}
                              {!!a.missing && (
                                <small>
                                  {tr('Chưa ước lượng')} · {a.missing}
                                </small>
                              )}
                            </button>
                          </td>
                        )
                      })}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {!team && edit && (
        <button type="button" className="pt-quiet" onClick={() => edit('newMember')}>
          <UserRoundPlus size={16} /> {tr('Thêm thành viên')}
        </button>
      )}
    </section>
  )
}
