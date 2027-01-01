import { useState } from 'react'
import { useLanguage } from '@/components/Language'
import { duration } from '@/lib/duration'
import {
  AlertTriangle,
  ArrowUpRight,
  ChevronDown,
  CircleHelp,
  Hourglass,
  Clock3,
  Pencil,
  UserRoundPlus,
  Users,
} from 'lucide-react'
import type { assessWorkload } from '@/lib/workload'
import type { ProjectPlan } from '@/lib/types'
import type { EditProject } from '../setup/ProjectEditor'
import type { BoardIndex } from './board-logic'
import type { Branch } from './overview-data'
import { TaskReference } from './Inspector'
import { PageTurn } from './PageTurn'
import FocusPanel from './FocusPanel'
import { usePhoneBoard } from './usePhoneBoard'
import { readingPages, atAnchor } from '@/lib/reading-pages'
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
  const [detail, expand] = useState<{ id: string; kind: Breakdown; anchor: number } | null>(null)
  const phone = usePhoneBoard()
  const [help, explain] = useState(false)
  const [tabular, compare] = useState(false)
  const table = tabular && plan.people.length > 0
  const [first, start] = useState(0)
  const roster = table ? rows.slice(0, load.rows.length) : rows
  const pages = readingPages(roster, phone ? 4 : 7, () => 1)
  const rowPage = atAnchor(pages, first)
  const turn = (n: number) => {
    expand(null)
    start(n)
  }
  const scope = plan.tasks.filter((t) => !periodId || t.periodId === periodId)
  const pending = scope.filter((t) => t.status !== 'done')
  const known = scope.some((t) => t.effortMinutes !== null)
  const effort = known && metric === 'effort'
  const scale = Math.max(1, ...rows.map((r) => (effort ? r.minutes : r.tasks.length)))
  const [page, changePage] = useState(0)
  const pageSize = phone ? 2 : 5
  const count = plan.periods.length
  const current = Math.min(page, Math.max(0, Math.ceil(count / pageSize) - 1))
  const periods = periodId
    ? plan.periods.filter((p) => periodId === p.id)
    : plan.periods.slice(current * pageSize, (current + 1) * pageSize)
  const team = !!plan.people.length
  const fmt = (n: number) => duration(n, tr.language)
  const missing = scope.filter((t) => t.effortMinutes === null).length
  const show = (id: string, kind: Breakdown) => {
    if (detail?.id === id && (kind === 'all' || kind === detail.kind)) {
      expand(kind === 'all' ? null : { id, kind: 'all', anchor: 0 })
      return
    }
    expand({ id, kind, anchor: 0 })
    const at = rows.findIndex((r) => r.id === id)
    if (at >= 0) start(at)
  }

  return (
    <section className="pg-load">
      <div className="pg-ov-line pg-load-nav">
        {team ? (
          <div role="group" aria-label={tr('Khối lượng')} className="pg-load-switch">
            <button type="button" aria-pressed={!table} onClick={() => compare(false)}>
              {tr('Thành viên')}
            </button>
            <button type="button" aria-pressed={table} onClick={() => compare(true)}>
              {tr('Theo kỳ')}
            </button>
          </div>
        ) : (
          <h3>{tr('Mục tiêu')}</h3>
        )}
        <div className="pg-load-scope">
          {known && !table && (
            <div role="group" aria-label={tr('Đơn vị')} className="pg-load-switch">
              <button type="button" aria-pressed={!effort} onClick={() => chooseMetric('tasks')}>
                {tr('Số việc')}
              </button>
              <button type="button" aria-pressed={effort} onClick={() => chooseMetric('effort')}>
                {tr('Giờ')}
              </button>
            </div>
          )}
          <button
            type="button"
            className="pt-ghost pg-chart-info"
            title={tr('Cách tính')}
            aria-label={tr('Cách tính')}
            aria-haspopup="dialog"
            onClick={() => explain(true)}
          >
            <CircleHelp size={16} />
          </button>
        </div>
      </div>
      {help && (
        <FocusPanel title={tr('Cách tính')} close={() => explain(false)}>
          <div className="pg-chart-help">
            {table
              ? tr(
                  'Giờ dự kiến so với thời gian mỗi người có thể dành cho dự án. Chọn một ô để xem việc.',
                )
              : effort
                ? tr(
                    'Đây là thời gian dự kiến. Việc chung được chia đều cho những người phụ trách.',
                  )
                : team
                  ? tr('Việc chung hiện ở từng người và chỉ tính một lần trong tổng dự án.')
                  : tr('Đã xong / tổng số việc')}
            {missing > 0 && <p>{tr('Còn {0} việc chưa ước lượng.', missing)}</p>}
          </div>
        </FocusPanel>
      )}
      {!table && (
        <>
          <div className="pg-load-key">
            <span>
              <i />
              {tr('Đã xong')}
            </span>
            <span>
              <i />
              {tr('Còn lại')}
            </span>
            {(rows.length > 1 || effort) && (
              <small>
                {effort ? tr('Giờ dự kiến') : tr('Tổng số việc')} ·{' '}
                {effort
                  ? fmt(scope.reduce((sum, t) => sum + (t.effortMinutes ?? 0), 0))
                  : scope.length}
                {effort && missing > 0 && (
                  <>
                    {' '}
                    · {tr('Chưa ước lượng')} {missing}
                  </>
                )}
              </small>
            )}
          </div>
          {pages[rowPage]?.rows.map((row) => {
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
            const matching = active
              ? tasks.filter((t) => matches(t, index, active.kind, today))
              : []
            const detailPages = readingPages(matching, phone ? 3 : 6, () => 1)
            const detailPage = atAnchor(detailPages, active?.anchor ?? 0)
            return (
              <div key={id} className="pg-load-row" data-person-tone={row.tint}>
                <div className="pg-load-wrap">
                  <button
                    className="pg-load-main"
                    type="button"
                    aria-expanded={!!active}
                    disabled={!tasks.length}
                    onClick={() => show(id, 'all')}
                  >
                    <span data-user-content className="pt-avatar" aria-hidden="true">
                      {name ? initials(name) : '–'}
                    </span>
                    <span className="pg-load-copy">
                      <span className="pg-load-name">
                        <strong data-user-content={!!name || undefined}>{label}</strong>
                        {person && <small data-user-content>{person.role}</small>}
                      </span>
                      <span className="pg-load-numbers">
                        {!tasks.length ? (
                          <span title={tr('Chưa có việc')} aria-label={tr('Chưa có việc')}>
                            —
                          </span>
                        ) : effort && !knownTasks ? (
                          <span title={tr('Chưa ước lượng')} aria-label={tr('Chưa ước lượng')}>
                            —
                          </span>
                        ) : effort ? (
                          <b data-user-content>{fmt(total)}</b>
                        ) : (
                          <>
                            <b>{completed}</b> <span>/ {total}</span>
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
                {tasks.length > 0 &&
                  (active || row.blocked > 0 || row.late > 0 || !!over?.length) && (
                    <div className="pg-load-flags">
                      {active && done > 0 && (
                        <button
                          type="button"
                          aria-expanded={active?.kind === 'done'}
                          disabled={done === 0}
                          onClick={() => show(id, 'done')}
                        >
                          {tr('Đã xong')} · {done}
                        </button>
                      )}
                      {row.blocked > 0 && (
                        <button
                          type="button"
                          aria-expanded={active?.kind === 'blocked'}
                          onClick={() => show(id, 'blocked')}
                        >
                          <Hourglass size={14} aria-hidden /> {active && tr('Đang chờ')}{' '}
                          {row.blocked}
                        </button>
                      )}
                      {row.late > 0 && (
                        <button
                          type="button"
                          className="pg-risk"
                          aria-expanded={active?.kind === 'late'}
                          onClick={() => show(id, 'late')}
                        >
                          <Clock3 size={14} aria-hidden /> {active && tr('Quá hạn')} {row.late}
                        </button>
                      )}
                      {active && row.missing > 0 && (
                        <button
                          type="button"
                          aria-expanded={active?.kind === 'missing'}
                          onClick={() => show(id, 'missing')}
                        >
                          {tr('Chưa ước lượng')} · {row.missing}
                        </button>
                      )}
                      {!!over?.length &&
                        over.slice(0, active ? over.length : 1).map((a) => (
                          <button
                            type="button"
                            key={a.period.id}
                            className="pg-risk"
                            onClick={() => filter(row, a.period.id)}
                          >
                            <AlertTriangle size={13} />
                            <span data-user-content>{a.period.label}</span> ·{' '}
                            {tr('Vượt {0}', fmt(a.excess))}
                          </button>
                        ))}
                    </div>
                  )}
                {active && (
                  <div className="pg-load-detail">
                    {detailPages[detailPage]?.rows.map((t) => (
                      <TaskReference key={t.id} item={t} lookup={index} open={open} />
                    ))}
                    <div className="pg-ov-line">
                      <PageTurn
                        index={detailPage}
                        pages={detailPages}
                        total={matching.length}
                        move={(anchor) => expand({ ...active, anchor })}
                      />
                      <button
                        type="button"
                        className="pt-link"
                        onClick={() => filter(row, periodId, active.kind)}
                      >
                        {tr('Mở bảng')} ·{' '}
                        <span data-user-content={!!name || undefined}>{label}</span>{' '}
                        <ArrowUpRight size={14} />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </>
      )}
      {team && table && (
        <div className="pg-timetable">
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
          <div key={current} className="pg-load-matrix">
            <table>
              <thead>
                <tr>
                  <th scope="col">{tr('Thành viên')}</th>
                  {periods.map((p) => (
                    <th key={p.id} scope="col" data-user-content>
                      {p.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {load.rows
                  .slice(
                    pages[rowPage]?.first ?? 0,
                    (pages[rowPage]?.first ?? 0) + (pages[rowPage]?.rows.length ?? 0),
                  )
                  .map(({ person, assignments }, i) => {
                    const data = new Map(assignments.map((a) => [a.period.id, a]))
                    const row = rows[(pages[rowPage]?.first ?? 0) + i]
                    return (
                      <tr key={person.id} data-person-tone={row.tint}>
                        <th scope="row">
                          <span data-user-content>{person.name}</span>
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
                          const hours =
                            a.tasks === a.missing ? tr('Chưa ước lượng') : fmt(a.minutes)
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
                                {a.tasks === a.missing ? (
                                  <span title={line}>
                                    —
                                    {full !== null && (
                                      <>
                                        {' '}
                                        / <span data-user-content>{fmt(full)}</span>
                                      </>
                                    )}
                                  </span>
                                ) : (
                                  <span data-user-content>{line}</span>
                                )}
                                {full !== null && a.tasks > a.missing && (
                                  <span className="pg-cell-fill" aria-hidden="true">
                                    <i style={{ width: (a.excess ? 100 : fill) + '%' }} />
                                  </span>
                                )}
                                {!!a.excess && <small>{tr('Vượt {0}', fmt(a.excess))}</small>}
                                {!!a.missing && (
                                  <small>
                                    <CircleHelp aria-hidden size={12} /> {a.missing}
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
      <div className="pg-load-actions">
        <PageTurn pages={pages} index={rowPage} total={roster.length} move={turn} />
        {team && assign && pending.length > 0 && (
          <button
            type="button"
            className="pt-quiet"
            aria-haspopup="dialog"
            onClick={() => assign(pending.map((t) => t.id))}
          >
            <Users size={15} />
            {tr('Phân công')}
          </button>
        )}
        {!team && edit && (
          <button type="button" className="pt-quiet" onClick={() => edit('newMember')}>
            <UserRoundPlus size={16} /> {tr('Thêm thành viên')}
          </button>
        )}
      </div>
    </section>
  )
}
