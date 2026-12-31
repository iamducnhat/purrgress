import { hasReviewerText } from '@/lib/action-suggestions'
import { progressUnits } from '@/lib/subtasks'
import { SharedCount } from '../board/SharedCount'
import { useMemo, useRef, useState } from 'react'
import {
  Check,
  ChevronRight,
  ChevronDown,
  EyeOff,
  Flag,
  Search,
  ShieldCheck,
  UsersRound,
} from 'lucide-react'
import { useLanguage } from '../Language'
import { BackButton } from '../Navigation'
import { ProgressDial } from '../Progress'
import {
  type BoardIndex,
  indexPlan,
  searchText,
  periodLabel,
  timeLabel,
} from '../board/board-logic'
import { statusLabel } from '../board/view'
import { duration } from '@/lib/duration'
import { metrics } from '@/lib/subtasks'
import { complete, inspectFlow } from '@/lib/workflow'
import { corroboration, type Receipt } from '@/lib/evidence'
import { type Report } from '@/lib/reports'
import type { PlanTask, Subtask } from '@/lib/types'
import ReportActivity from './ReportActivity'
import { ReceiptCard, PeerStrength } from './Receipt'
import { readableReport } from './labels'

type ReaderProps = { report: Report; open: (id: string) => void; lookup: BoardIndex }
function Part({ part }: { part: Subtask }) {
  const t = useLanguage()
  const ready = complete(part)
  return (
    <div className="pg-public-part">
      <span>
        {part.group && part.group + ' · '}
        {part.title}
      </span>
      {part.kind === 'slider' ? (
        <>
          <progress max={part.steps} value={part.value} />
          <b>
            {part.value}/{part.steps} {part.unit}
          </b>
        </>
      ) : part.kind === 'choice' ? (
        <b>{part.options?.[part.value - 1] ?? t('Chưa làm')}</b>
      ) : ready ? (
        <Check aria-label={t('Đã xong')} size={16} />
      ) : (
        <b>{t('Chưa làm')}</b>
      )}
    </div>
  )
}
function Detail({ task, report, lookup, open }: { task: PlanTask } & ReaderProps) {
  const t = useLanguage()
  const flow = task.workflow
  const state = flow && inspectFlow(flow, task.subtasks ?? [])
  const [take, more] = useState(6)
  const rows = report.receipts.filter((r) => r.changes.some((c) => c.task === task.id))
  const breakdown = task.subtasks?.length ? metrics(task.subtasks, flow) : undefined
  function link(id: string) {
    return (
      <button key={id} type="button" className="pt-link" onClick={() => open(id)}>
        {lookup.byId.get(id)?.title}
        <ChevronRight size={14} />
      </button>
    )
  }
  return (
    <section className="pg-report-detail">
      <small>
        {lookup.periods.get(task.periodId)?.label} · {lookup.goals.get(task.goalId)?.name}
      </small>
      <h3><bdi>{task.title}</bdi></h3>
      {task.description && <p>{task.description}</p>}
      <dl>
        <div>
          <dt>{t('Trạng thái')}</dt>
          <dd>
            {t.message(statusLabel[task.status])}
            {breakdown ? ' · ' + breakdown.percent + '%' : ''}
          </dd>
        </div>
        <div>
          <dt>{t('Phụ trách')}</dt>
          <dd>
            {task.assigneeIds.map((id) => lookup.people.get(id)?.name).join(', ') || t('Chưa giao')}
          </dd>
        </div>
        <div>
          <dt>{t('Hạn')}</dt>
          <dd>
            {task.startDate && timeLabel(task.startDate, t.language) + ' → '}
            {task.dueDate ? timeLabel(task.dueDate, t.language) : t('Chưa đặt hạn')}
          </dd>
        </div>
        <div>
          <dt>{t('Ưu tiên')}</dt>
          <dd>
            {task.priority}
            {task.urgency && ' · ' + (task.urgency === 'urgent' ? t('Gấp') : t('Chưa gấp'))}
          </dd>
        </div>
        {task.effortMinutes != null && (
          <div>
            <dt>{t('Ước lượng')}</dt>
            <dd>{duration(task.effortMinutes, t.language)}</dd>
          </div>
        )}
      </dl>
      {!!task.dependsOn.length && (
        <div>
          <h4>{t('Cần xong trước')}</h4>
          {task.dependsOn.map(link)}
        </div>
      )}
      {task.definitionOfDone && (
        <div>
          <h4>{t('Tiêu chí hoàn thành')}</h4>
          <p>{task.definitionOfDone}</p>
        </div>
      )}
      {(
        [
          ['Đầu vào', task.inputs],
          ['Đầu ra', task.outputs],
        ] as const
      ).map(
        ([label, items]) =>
          items.length > 0 && (
            <div key={label}>
              <h4>{t(label)}</h4>
              {items.map((item, i) => (
                <p key={i}>
                  {item.title}
                  {item.details ? ' · ' + item.details : ''}
                </p>
              ))}
            </div>
          ),
      )}
      {(state?.independent ?? task.subtasks)?.map((item) => (
        <Part key={item.id} part={item} />
      ))}
      {state && flow && (
        <section className="pg-report-workflow">
          <h4>{flow.title || t('Quy trình')}</h4>
          {flow.nodes.map((n) => (
            <details key={n.id}>
              <summary>
                {state.done.has(n.id) && <Check size={15} />}
                {flow.chains.find((c) => c.id === n.chainId)?.title} · {n.title}
                {state.skipped.has(n.id) && ' · ' + t('Bước này được bỏ qua')}
                <ChevronDown size={15} />
              </summary>
              {n.instructions && <p>{n.instructions}</p>}
              {n.input && (
                <p>
                  {t('Đầu vào')} · {n.input}
                </p>
              )}
              {n.output && (
                <p>
                  {t('Đầu ra')} · {n.output}
                </p>
              )}
              {n.criteria && (
                <p>
                  {t('Tiêu chí hoàn thành')} · {n.criteria}
                </p>
              )}
              {!!state.parents.get(n.id)?.length && (
                <p>
                  {t('Cần xong trước')} ·{' '}
                  {state.parents
                    .get(n.id)
                    ?.map((k) => state.nodes.get(k)?.title)
                    .join(', ')}
                </p>
              )}
              {state.parts(n).map((s) => (
                <Part part={s} key={s.id} />
              ))}
            </details>
          ))}
        </section>
      )}
      <div>
        <h4>
          {t('Minh chứng và xác nhận')} · {rows.length}
        </h4>
        {!rows.length && <p>{t('Chưa có minh chứng')}</p>}
        {rows.slice(0, take).map((item) => (
          <ReceiptCard
            key={item.revision}
            timeZone={report.plan.project.timeZone}
            item={item}
            masked={report.scope !== 'full' || !report.proof}
          />
        ))}
        {rows.length > take && (
          <button type="button" className="pt-quiet" onClick={() => more(take + 10)}>
            {t('Xem thêm')}
          </button>
        )}
      </div>
    </section>
  )
}
function Tasks({
  report,
  lookup,
  open,
  person,
  pick,
}: ReaderProps & { person: string; pick: (id: string) => void }) {
  const t = useLanguage()
  const [query, find] = useState('')
  const [max, more] = useState(50)
  const [status, filter] = useState('')
  const plan = report.plan
  const tasks = plan.tasks.filter(
    (task) =>
      (!person || task.assigneeIds.includes(person)) &&
      (!status || task.status === status) &&
      (!query || searchText(task.title + ' ' + task.description).includes(searchText(query))),
  )
  const recent = useMemo(() => {
    const latest = new Map<string, Receipt>()
    for (const row of report.receipts)
      for (const c of row.changes) if (!latest.has(c.task)) latest.set(c.task, row)
    return latest
  }, [report])
  return (
    <div className="pg-report-tasks">
      <div className="pg-log-head">
        <label>
          <Search size={15} />
          <input
            type="search"
            placeholder={t('Tìm công việc')}
            aria-label={t('Tìm công việc')}
            value={query}
            onChange={(e) => find(e.target.value)}
          />
        </label>
        <select aria-label={t('Phụ trách')} value={person} onChange={(e) => pick(e.target.value)}>
          <option value="">
            {t('Thành viên')} · {t('Tất cả')}
          </option>
          {plan.people.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <select
          aria-label={t('Trạng thái')}
          value={status}
          onChange={(e) => filter(e.target.value)}
        >
          <option value="">
            {t('Trạng thái')} · {t('Tất cả')}
          </option>
          {Object.entries(statusLabel).map(([v, label]) => (
            <option key={v} value={v}>
              {t.message(label)}
            </option>
          ))}
        </select>
      </div>
      <p className="pg-report-hint">
        {t('Trạng thái xác nhận ở đây chỉ áp dụng cho lần cập nhật gần nhất của từng việc.')}
      </p>
      {!tasks.length && <p>{t('Chưa có việc')}</p>}
      {tasks.slice(0, max).map((task) => {
        const entry = recent.get(task.id)
        return (
          <button
            type="button"
            className="pg-report-task"
            key={task.id}
            onClick={() => open(task.id)}
          >
            <span>
              <b>{task.title}</b>
              <small>
                {lookup.periods.get(task.periodId)?.label} ·{' '}
                {task.assigneeIds.map((id) => lookup.people.get(id)?.name).join(', ') ||
                  t('Chưa giao')}
              </small>
            </span>
            <span>
              {t.message(statusLabel[task.status])}
              {task.subtasks?.length
                ? ' · ' + metrics(task.subtasks, task.workflow).percent + '%'
                : ''}
            </span>
            {entry ? <PeerStrength item={entry} /> : <small>{t('Chưa có minh chứng')}</small>}
            <span>{task.dueDate ? timeLabel(task.dueDate, t.language, false) : '—'}</span>
            <ChevronRight size={15} />
          </button>
        )
      })}
      {tasks.length > max && (
        <button type="button" className="pt-quiet" onClick={() => more(max + 50)}>
          {t('Xem thêm')}
        </button>
      )}
    </div>
  )
}
function ProjectDetails({ report: { plan }, lookup, open }: ReaderProps) {
  const t = useLanguage()
  const p = plan.project
  return (
    <section className="pg-report-detail">
      {!!p.objective && <p>{p.objective}</p>}
      {!!p.successCriteria.length && (
        <div>
          <h3>{t('Kết quả cần đạt')}</h3>
          <ul>
            {p.successCriteria.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </div>
      )}
      {!!plan.goals.length && (
        <div>
          <h3>{t('Mục tiêu')}</h3>
          {plan.goals.map((g) => (
            <p key={g.id}>
              <b>{g.name}</b>
              {g.successCriteria ? ' · ' + g.successCriteria : ''}
            </p>
          ))}
        </div>
      )}
      <div className="pg-report-workflow">
        <h3>{t('Lịch dự án')}</h3>
        {plan.periods.map((period) => (
          <details key={period.id}>
            <summary>
              {period.label} · {periodLabel(period.startDate, period.endDate, t.language)}
              <ChevronDown size={15} />
            </summary>
            {plan.tasks
              .filter((a) => a.periodId === period.id)
              .map((task) => (
                <button
                  type="button"
                  className="pt-link"
                  key={task.id}
                  onClick={() => open(task.id)}
                >
                  {task.title}
                  <ChevronRight size={14} />
                </button>
              ))}
          </details>
        ))}
      </div>
      {!!plan.milestones.length && (
        <div className="pg-report-workflow">
          <h3>{t('Mốc bàn giao')}</h3>
          {plan.milestones.map((m) => (
            <details key={m.id}>
              <summary>
                <Flag size={15} />
                {m.name}
                {m.dueDate && ' · ' + timeLabel(m.dueDate, t.language)}
                <ChevronDown size={15} />
              </summary>
              {m.criteria && <p>{m.criteria}</p>}
              {m.taskIds.map((id) => (
                <button type="button" className="pt-link" key={id} onClick={() => open(id)}>
                  {lookup.byId.get(id)?.title}
                  <ChevronRight size={14} />
                </button>
              ))}
            </details>
          ))}
        </div>
      )}
    </section>
  )
}
export default function ReportView({ report: raw }: { report: Report }) {
  const t = useLanguage()
  const report = useMemo(() => readableReport(raw, t), [raw, t])
  const directed = useMemo(() => hasReviewerText(raw), [raw])
  const { plan, receipts } = report
  const summary = useMemo(() => corroboration(receipts), [receipts])
  const [tab, view] = useState<'overview' | 'tasks' | 'details'>('overview')
  const [path, setPath] = useState<string[]>([])
  const [person, pick] = useState('')
  const top = useRef<HTMLDivElement>(null)
  const back = useRef<{ element: HTMLElement | null; scroll: number } | undefined>(undefined)
  const lookup = useMemo(() => indexPlan(plan), [plan])
  const selected = lookup.byId.get(path.at(-1) ?? '')
  const done = plan.tasks.filter((task) => task.status === 'done').length
  function jump() {
    requestAnimationFrame(() => {
      top.current?.focus({ preventScroll: true })
      top.current?.scrollIntoView({ block: 'start' })
    })
  }
  function open(id: string) {
    if (!lookup.byId.has(id) || id === selected?.id) return
    if (!selected) {
      const el = top.current?.closest<HTMLElement>('[role=dialog]')
      back.current = {
        element: document.activeElement instanceof HTMLElement ? document.activeElement : null,
        scroll: el?.scrollTop ?? window.scrollY,
      }
    }
    setPath((old) => (old.includes(id) ? old.slice(0, old.indexOf(id) + 1) : [...old, id]))
    jump()
  }
  function pop() {
    setPath(path.slice(0, -1))
    if (path.length > 1) {
      jump()
      return
    }
    requestAnimationFrame(() => {
      back.current?.element?.focus({ preventScroll: true })
      const el = top.current?.closest<HTMLElement>('[role=dialog]') ?? window
      el.scrollTo({ top: back.current?.scroll ?? 0 })
    })
  }
  const shared = { lookup, report, open }
  const tabs = [
    ['overview', t('Tổng quan')],
    ['tasks', t('Bảng việc')],
    ['details', t('Thông tin dự án')],
  ] as const
  return (
    <div className="pg-public-report pg-overview">
      <header className="pg-public-head">
        <ProgressDial units={progressUnits(plan.tasks)} done={done} total={plan.tasks.length} />
        <div>
          <h2><bdi>{plan.project.name || t('Báo cáo dự án')}</bdi></h2>
          <small>
            <span>{periodLabel(plan.project.startDate, plan.project.endDate, t.language)}</span>
            <i aria-hidden="true">·</i>
            <span>{t('{0}/{1} việc đã xong', done, plan.tasks.length)}</span>
          </small>
        </div>
        {report.scope === 'masked' && (
          <span>
            <EyeOff size={15} />
            {t('Đã ẩn nội dung')}
          </span>
        )}
      </header>
      {directed && (
        <p className="pg-report-note" role="note">
          {t('Có đoạn giống lời nhắc cho AI. Đây là nội dung do nhóm nhập. Khi đánh giá, hãy đối chiếu lịch sử và minh chứng đã xác nhận.')}
        </p>
      )}
      {report.scope === 'masked' && !report.names && (
        <p className="pg-report-note">{t('Người quen vẫn có thể nhận ra thành viên qua lịch, thứ tự và lượng việc.')}</p>
      )}
      <div className="pg-report-nav" tabIndex={-1} ref={top}>
        {selected ? (
          <BackButton onBack={pop} />
        ) : (
          tabs.map(([id, text]) => (
            <button
              key={id}
              aria-pressed={id === tab}
              aria-label={id === 'tasks' ? text + ' · ' + plan.tasks.length : undefined}
              type="button"
              onClick={() => {
                view(id)
                pick('')
              }}
            >
              {id === 'details' ? (
                <>
                  <span className="pg-details-label">{text}</span>
                  <span className="pg-details-compact">{t('Chi tiết')}</span>
                </>
              ) : id === 'tasks' ? (
                <span>
                  {text}
                  <span className="pg-summary-total"> · {plan.tasks.length}</span>
                </span>
              ) : (
                text
              )}
            </button>
          ))
        )}
      </div>
      {selected && <Detail key={selected.id} task={selected} {...shared} />}
      <div hidden={!!selected}>
        {tab === 'overview' ? (
          <>
            {summary.entries > 0 && (
              <>
                <section className="pg-report-stats">
                  <div>
                    <small>
                      <ShieldCheck size={16} />
                      {t('Đã xác nhận')}
                    </small>
                    <strong>
                      {summary.confirmed} <span>/ {summary.entries}</span>
                    </strong>
                  </div>
                  <div>
                    <small>
                      <UsersRound size={16} />
                      {t('Người xác nhận')}
                    </small>
                    <strong>{summary.peers}</strong>
                  </div>
                  <div>
                    <small>{t('Chờ đồng đội')}</small>
                    <strong>{summary.submitted - summary.confirmed - summary.disputed}</strong>
                  </div>
                  <div>
                    <small>{t('Cần làm rõ')}</small>
                    <strong>{summary.disputed}</strong>
                  </div>
                  <div>
                    <small>{t('Chưa có minh chứng')}</small>
                    <strong>{summary.entries - summary.submitted}</strong>
                  </div>
                </section>
                <p className="pg-report-hint">
                  {t(
                    'Mỗi lần lưu chỉ tính một lần, kể cả khi sửa nhiều việc. Số lần lưu không đo thời gian hay chất lượng công việc.',
                  )}
                </p>
              </>
            )}
            {report.receiptCount > receipts.length && (
              <p className="pg-report-warning">
                {t(
                  'Báo cáo gồm {0}/{1} lần lưu gần nhất. Các số liệu xác nhận chỉ tính trên phần này.',
                  receipts.length,
                  report.receiptCount,
                )}
              </p>
            )}
            <ReportActivity report={report} open={open} />
            {!!plan.people.length && (
              <section className="pg-report-roster">
                <h3>{t('Phân công')}</h3>
                <p className="pg-report-hint">
                  <SharedCount tasks={plan.tasks} />
                  {t(
                    'Người phụ trách có thể khác người cập nhật.',
                  )}
                </p>
                {plan.people.map((p) => {
                  const tasks = plan.tasks.filter((v) => v.assigneeIds.includes(p.id))
                  const count = tasks.filter((v) => v.status === 'done').length
                  const total = tasks.reduce((n, x) => n + (x.effortMinutes ?? 0), 0)
                  const accounted = tasks.filter((x) => x.effortMinutes != null).length
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        pick(p.id)
                        view('tasks')
                        jump()
                      }}
                    >
                      <span>
                        <b>{p.name}</b>
                        {p.role && <small>{p.role}</small>}
                      </span>
                      <progress max={tasks.length || 1} value={count} aria-label={p.name} />
                      <span>
                        {t('{0}/{1} việc đã xong', count, tasks.length)}
                        {accounted > 0 && (
                          <small>
                            {t('Ước lượng')} · {duration(total, t.language)} ({accounted}/
                            {tasks.length})
                          </small>
                        )}
                      </span>
                      <ChevronRight size={15} />
                    </button>
                  )
                })}
              </section>
            )}
          </>
        ) : tab === 'details' ? (
          <ProjectDetails {...shared} />
        ) : (
          <Tasks {...shared} pick={pick} person={person} />
        )}
      </div>
    </div>
  )
}
