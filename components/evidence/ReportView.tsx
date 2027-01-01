import { hasReviewerText } from '@/lib/action-suggestions'
import { progressUnits } from '@/lib/subtasks'
import { PageTurn } from '../board/PageTurn'
import { usePhoneBoard } from '../board/usePhoneBoard'
import { readingPages, atAnchor } from '@/lib/reading-pages'
import { ActivityKey } from '../board/ActivityGrid'
import { SharedCount } from '../board/SharedCount'
import { useImperativeHandle, useMemo, useRef, useState, type Ref, type ReactNode } from 'react'
import {
  Check,
  ChevronRight,
  Info,
  AlertTriangle,
  History,
  ListChecks,
  ChevronDown,
  EyeOff,
  Flag,
  Search,
  ClipboardCheck,
  Clock3,
  FileText,
  Shield,
  ShieldCheck,
  MessageCircleQuestion,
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
import { taskState, taskStateLabels } from '../board/view'
import { duration } from '@/lib/duration'
import { metrics } from '@/lib/subtasks'
import { complete, inspectFlow } from '@/lib/workflow'
import { cleanReceipts, corroboration, strength } from '@/lib/evidence'
import { assignmentHistory, byTask } from '@/lib/review-history'
import { shortId, type Report } from '@/lib/reports'
import type { PlanTask, Subtask } from '@/lib/types'
import ReportActivity from './ReportActivity'
import { ReceiptCard, ReviewTotals } from './Receipt'
import { readableReport, reportedAccounts } from './labels'

// A submitted receipt, an unresolved question and an independent check
// have distinct symbols. Reserve the tick for a completely verified set.
function ReviewStatusIcon({
  state,
  size,
}: {
  state: ReturnType<typeof corroboration>
  size: number
}) {
  if (state.disputed) return <MessageCircleQuestion size={size} />
  if (state.entries && state.confirmed === state.entries) return <ShieldCheck size={size} />
  if (state.confirmed) return <Shield size={size} />
  return state.submitted ? <Clock3 size={size} /> : <FileText size={size} />
}

// The same single slider already used by the board. With multiple trackers
// the totals can have different units or weights, so use the shared metrics.
function singleCount(task: PlanTask) {
  const part = task.subtasks?.length === 1 ? task.subtasks[0] : null
  return part?.kind === 'slider' && !task.workflow ? part : null
}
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
function Detail({
  task,
  report,
  lookup,
  open,
  route,
}: { task: PlanTask; route: Ref<ReportReturn> } & ReaderProps) {
  const t = useLanguage()
  const flow = task.workflow
  const state = flow && inspectFlow(flow, task.subtasks ?? [])
  const [pane, setPane] = useState<'outline' | 'work' | 'proof'>('outline')
  const [anchor, advance] = useState(0)
  const checks = useRef<ReportReturn>(null)
  const source = useRef<HTMLElement | null>(null)
  const wrap = useRef<HTMLElement>(null)
  const [partStart, movePart] = useState(0)
  const [nodeStart, moveNode] = useState(0)
  const phone = usePhoneBoard()
  const independent = state?.independent ?? task.subtasks ?? []
  const parts = readingPages(independent, phone ? 2 : 4, () => 1)
  const nodes = readingPages(flow?.nodes ?? [], phone ? 1 : 3, () => 1)
  const readNode = atAnchor(nodes, nodeStart)
  const readPart = atAnchor(parts, partStart)
  function enter(tab: typeof pane) {
    if (pane === 'outline')
      source.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setPane(tab)
    requestAnimationFrame(() => {
      wrap.current?.focus({ preventScroll: true })
      wrap.current?.scrollIntoView({ block: 'start' })
    })
  }
  const target = useRef<HTMLHeadingElement>(null)
  const totals = useRef<HTMLDetailsElement>(null)
  const assignments = useMemo(
    () => assignmentHistory(report.receipts, report.plan.people),
    [report],
  )
  const saved = report.receipts.filter((r) => r.changes.some((c) => c.task === task.id))
  const rows = saved
  const pages = readingPages(rows, 1, () => 1)
  const current = atAnchor(pages, anchor)
  useImperativeHandle(route, () => ({
    back() {
      if (totals.current?.open) {
        totals.current.open = false
        totals.current.querySelector('summary')?.focus()
        return true
      }
      if (checks.current?.back()) return true
      if (pane === 'outline') return false
      setPane('outline')
      requestAnimationFrame(() => source.current?.focus())
      return true
    },
  }))
  const breakdown = task.subtasks?.length ? metrics(task.subtasks, flow) : undefined
  const single = singleCount(task)
  function link(id: string) {
    return (
      <button key={id} type="button" className="pt-link" onClick={() => open(id)}>
        {lookup.byId.get(id)?.title}
        <ChevronRight size={14} />
      </button>
    )
  }
  return (
    <section className="pg-report-detail" ref={wrap} tabIndex={-1}>
      <div hidden={pane !== 'outline'} className="pg-task-outline">
        <small>
          {lookup.periods.get(task.periodId)?.label} · {lookup.goals.get(task.goalId)?.name}
        </small>
        <h3>
          <bdi
            data-user-content={
              report.scope === 'full' ||
              task.title !== t('Công việc') + ' ' + shortId(task.id) ||
              undefined
            }
          >
            {task.title}
          </bdi>
        </h3>
        {task.description && <p data-user-content>{task.description}</p>}
        <dl>
          <div>
            <dt>{t('Trạng thái')}</dt>
            <dd>
              {t.message(taskStateLabels[taskState(task, lookup)])}
              {single && (
                <>
                  {' '}
                  · {single.value}/{single.steps}
                  {single.unit && (
                    <>
                      {' '}
                      <bdi data-user-content>{single.unit}</bdi>
                    </>
                  )}
                </>
              )}
              {breakdown ? ' · ' + breakdown.percent + '%' : ''}
            </dd>
          </div>
          <div>
            <dt>{t('Phụ trách')}</dt>
            <dd>
              {task.assigneeIds.map((id) => lookup.people.get(id)?.name).join(', ') ||
                t('Chưa giao')}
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
        <div className="pg-reading-links">
          {!!(
            independent.length ||
            flow ||
            task.inputs.length ||
            task.outputs.length ||
            task.definitionOfDone ||
            task.dependsOn.length
          ) && (
            <button type="button" onClick={() => enter('work')}>
              <ListChecks size={16} />
              {t('Chi tiết')}
              <ChevronRight size={15} />
            </button>
          )}
          {saved.length ? (
            <button type="button" onClick={() => enter('proof')}>
              <ClipboardCheck size={16} />
              {t('Minh chứng')}
              <small>{saved.length}</small>
              <ChevronRight size={15} />
            </button>
          ) : (
            <small className="pg-report-hint">{t('Chưa có lần lưu chung')}</small>
          )}
        </div>
      </div>
      <div className="pg-task-outline" hidden={pane !== 'work'}>
        {!!task.dependsOn.length && (
          <div>
            <h4>{t('Cần xong trước')}</h4>
            {task.dependsOn.map(link)}
          </div>
        )}
        {task.definitionOfDone && (
          <div>
            <h4>{t('Tiêu chí hoàn thành')}</h4>
            <p data-user-content>{task.definitionOfDone}</p>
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
                  <p key={i} data-user-content>
                    {item.title}
                    {item.details ? ' · ' + item.details : ''}
                  </p>
                ))}
              </div>
            ),
        )}
        {parts[readPart]?.rows.map((item) => (
          <Part key={item.id} part={item} />
        ))}
        <PageTurn pages={parts} total={independent.length} index={readPart} move={movePart} />
        {state && flow && (
          <section className="pg-report-workflow">
            <h4>{flow.title || t('Quy trình')}</h4>
            {nodes[readNode]?.rows.map((n) => (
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
            <PageTurn pages={nodes} total={flow.nodes.length} index={readNode} move={moveNode} />
          </section>
        )}
      </div>
      {pane === 'proof' && (
        <div className="pg-taken-proof">
          <h4 ref={target} tabIndex={-1}>
            {t('Minh chứng')}
          </h4>
          {rows.length > 1 && (
            <details className="pg-reader-note" ref={totals}>
              <summary>{t('Mức xác nhận')}</summary>
              <ReviewTotals entries={rows.map((item) => ({ item }))} showSaves />
            </details>
          )}
          {!rows.length && <p>{t('Chưa có minh chứng')}</p>}
          {pages[current]?.rows.map((item) => (
            <ReceiptCard
              reviewPage={checks}
              focusTask={task.id}
              assignments={assignments}
              key={item.revision}
              timeZone={report.plan.project.timeZone}
              item={item}
              masked={report.scope !== 'full' || !report.proof}
            />
          ))}
          <PageTurn pages={pages} total={rows.length} index={current} move={advance} />
        </div>
      )}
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
  const [anchor, move] = useState(0)
  const phone = usePhoneBoard()
  const [status, filter] = useState('')
  const plan = report.plan
  const tasks = plan.tasks.filter(
    (task) =>
      (!person || task.assigneeIds.includes(person)) &&
      (!status || taskState(task, lookup) === status) &&
      (!query || searchText(task.title + ' ' + task.description).includes(searchText(query))),
  )
  const groups = useMemo(() => byTask(report.receipts), [report.receipts])
  const pages = readingPages(tasks, phone ? 108 : 227, (task) => scopeLabel(task), phone ? 2 : 5)
  function scopeLabel(task: PlanTask) {
    if (report.scope === 'full') return 32
    return (
      43 +
      (task.subtasks?.length ? 8 : 0) +
      task.assigneeIds.length * 13 +
      (groups.get(task.id)?.length ? 6 : 0)
    )
  }
  const current = atAnchor(pages, anchor)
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
            onChange={(e) => {
              move(0)
              find(e.target.value)
            }}
          />
        </label>
        <select
          aria-label={t('Phụ trách')}
          value={person}
          onChange={(e) => {
            move(0)
            pick(e.target.value)
          }}
        >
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
          onChange={(e) => {
            move(0)
            filter(e.target.value)
          }}
        >
          <option value="">
            {t('Trạng thái')} · {t('Tất cả')}
          </option>
          {Object.entries(taskStateLabels).map(([v, label]) => (
            <option key={v} value={v}>
              {t.message(label)}
            </option>
          ))}
        </select>
      </div>
      {report.receiptCount > report.receipts.length && (
        <p className="pg-report-hint">
          {t(
            'Báo cáo gồm {0}/{1} lần lưu gần nhất. Các số liệu xác nhận chỉ tính trên phần này.',
            report.receipts.length,
            report.receiptCount,
          )}
        </p>
      )}
      {!tasks.length && <p>{t('Chưa có việc')}</p>}
      {pages[current]?.rows.map((task) => {
        const totals = corroboration(groups.get(task.id) ?? [])
        const single = singleCount(task)
        return (
          <button
            type="button"
            className="pg-report-task"
            key={task.id}
            onClick={() => open(task.id)}
          >
            <span>
              <b
                data-user-content={
                  report.scope === 'full' ||
                  task.title !== t('Công việc') + ' ' + shortId(task.id) ||
                  undefined
                }
              >
                {task.title}
              </b>
              <small>
                <bdi data-user-content={report.scope === 'full' || undefined}>
                  {lookup.periods.get(task.periodId)?.label}
                </bdi>{' '}
                ·{' '}
                {task.assigneeIds.length ? (
                  <bdi data-user-content={report.scope === 'full' || report.names || undefined}>
                    {task.assigneeIds.map((id) => lookup.people.get(id)?.name).join(', ')}
                  </bdi>
                ) : (
                  t('Chưa giao')
                )}
              </small>
            </span>
            <span>
              {t.message(taskStateLabels[taskState(task, lookup)])}
              {single
                ? ' · ' + single.value + '/' + single.steps
                : task.subtasks?.length
                  ? ' · ' + metrics(task.subtasks, task.workflow).percent + '%'
                  : ''}
            </span>
            <span className="pg-task-confirmations">
              {totals.entries ? (
                <span
                  className="pg-task-tally"
                  aria-label={t('{0}/{1} lần lưu được xác nhận', totals.confirmed, totals.entries)}
                >
                  <ReviewStatusIcon state={totals} size={15} /> {totals.confirmed}/{totals.entries}
                </span>
              ) : (
                <span className="visually-hidden">{t('Chưa có lần lưu chung')}</span>
              )}
              {totals.disputed > 0 && (
                <small>
                  {t('Cần làm rõ')} · {totals.disputed}
                </small>
              )}
            </span>
            <span>
              {task.dueDate && (
                <time dateTime={task.dueDate}>{timeLabel(task.dueDate, t.language, false)}</time>
              )}
            </span>
            <ChevronRight size={15} />
          </button>
        )
      })}
      <PageTurn pages={pages} index={current} total={tasks.length} move={move} />
    </div>
  )
}
function ProjectDetails({ report: { plan, scope }, open }: ReaderProps) {
  const t = useLanguage()
  const p = plan.project
  const phone = usePhoneBoard()
  const [section, choose] = useState('')
  const [start, move] = useState(0)
  const topics: (readonly [string, string])[] = []
  if (p.objective || p.successCriteria.length) topics.push(['aim', t('Kết quả cần đạt')])
  if (plan.goals.length) topics.push(['goals', t('Mục tiêu')])
  if (plan.periods.length) topics.push(['schedule', t('Lịch dự án')])
  if (plan.milestones.length) topics.push(['marks', t('Mốc bàn giao')])
  const selected = section || topics[0]?.[0]
  const milestones = selected === 'marks'
  const slots = milestones ? plan.milestones : plan.periods
  const id = (slots[start] ?? slots[0])?.id
  const mark = milestones ? plan.milestones.find((x) => x.id === id) : undefined
  const period = milestones ? undefined : plan.periods.find((x) => x.id === id)
  const tasks = plan.tasks.filter((x) =>
    mark ? mark.taskIds.includes(x.id) : x.periodId === period?.id,
  )
  const [taskStart, moveTask] = useState(0)
  const lists = readingPages(tasks, phone ? 1 : 4, () => 1)
  const current = atAnchor(lists, taskStart)
  const planned = selected === 'marks' || selected === 'schedule'
  return (
    <section className="pg-report-detail">
      <div className="pg-summary-tabs">
        <select
          aria-label={t('Thông tin dự án')}
          value={selected}
          onChange={(e) => {
            choose(e.target.value)
            move(0)
            moveTask(0)
          }}
        >
          {topics.map(([key, title]) => (
            <option key={key} value={key}>
              {title}
            </option>
          ))}
        </select>
        {!planned && <small>{periodLabel(p.startDate, p.endDate, t.language)}</small>}
      </div>
      {selected === 'aim' && (
        <section data-reading>
          {!!p.objective && <p>{p.objective}</p>}
          <ul>
            {p.successCriteria.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </section>
      )}
      {selected === 'goals' && (
        <section className="pg-summary-choices">
          {plan.goals.map((g) => (
            <p key={g.id}>
              <strong data-user-content={scope === 'full' || undefined}>{g.name}</strong>
              {g.successCriteria && <span data-reading>{g.successCriteria}</span>}
            </p>
          ))}
        </section>
      )}
      {planned && (
        <div className="pg-summary-choices">
          <select
            aria-label={milestones ? t('Mốc bàn giao') : t('Lịch dự án')}
            value={id}
            onChange={(e) => {
              move(slots.findIndex((s) => s.id === e.target.value))
              moveTask(0)
            }}
          >
            {milestones
              ? plan.milestones.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))
              : plan.periods.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
          </select>
          {mark ? (
            <p>
              <Flag size={15} /> {mark.dueDate && timeLabel(mark.dueDate, t.language)}
              <span data-reading>{mark.criteria}</span>
            </p>
          ) : (
            period && <p>{periodLabel(period.startDate, period.endDate, t.language)}</p>
          )}
          {lists[current]?.rows.map((task) => (
            <button type="button" className="pt-link" key={task.id} onClick={() => open(task.id)}>
              {task.title}
              <ChevronRight size={15} />
            </button>
          ))}
          <PageTurn pages={lists} index={current} total={tasks.length} move={moveTask} />
        </div>
      )}
    </section>
  )
}
type ReportPage = 'overview' | 'tasks' | 'details' | 'history' | 'team' | 'checks'
export type ReportReturn = { back: () => boolean }

export default function ReportView({
  report: raw,
  route,
  switcher,
}: {
  report: Report
  route?: Ref<ReportReturn>
  switcher?: ReactNode
}) {
  const t = useLanguage()
  const aliases = useMemo(() => reportedAccounts(raw), [raw])
  const masked = raw.scope === 'masked'
  const revealed = useMemo(
    () => (masked ? raw.plan.tasks.filter((task) => task.title !== shortId(task.id)).length : 0),
    [masked, raw],
  )
  const report = useMemo(() => readableReport(raw, t, aliases), [raw, t, aliases])
  const directed = useMemo(() => hasReviewerText(raw), [raw])
  const { plan, receipts } = report
  const summary = useMemo(() => corroboration(receipts), [receipts])
  const progressLabel = summary.disputed
    ? t('Cần làm rõ') + ' · ' + summary.disputed
    : summary.confirmed
      ? t('Đã xác nhận') + ' ' + summary.confirmed + '/' + summary.entries
      : summary.submitted
        ? t('Chờ xác nhận · {0}', summary.submitted)
        : t('Chưa có minh chứng')
  const [tab, view] = useState<ReportPage>('overview')
  const origin = useRef<HTMLElement | null>(null)
  const member = useRef<HTMLElement | null>(null)
  const history = useRef<ReportReturn>(null)
  const child = useRef<ReportReturn>(null)
  const [peopleStart, advance] = useState(0)
  const phone = usePhoneBoard()
  const people = readingPages(plan.people, phone ? 2 : 5, () => 1)
  const showing = atAnchor(people, peopleStart)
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
      const el = top.current?.closest<HTMLElement>('.pc-focus-body,.pg-reports,[role=dialog]')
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
      const el =
        top.current?.closest<HTMLElement>('.pc-focus-body,.pg-reports,[role=dialog]') ?? window
      el.scrollTo({ top: back.current?.scroll ?? 0 })
    })
  }
  const shared = { lookup, report, open }
  function browse(page: ReportPage) {
    origin.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    member.current = null
    if (page === 'tasks') pick('')
    view(page)
    jump()
  }
  function previous() {
    if (selected) {
      if (!child.current?.back()) pop()
      return true
    }
    if (tab === 'overview') return false
    if (tab === 'history' && history.current?.back()) return true
    const person = tab === 'tasks' ? member.current : null
    const opener = person ?? origin.current
    view(person ? 'team' : 'overview')
    member.current = null
    requestAnimationFrame(() => {
      if (opener?.isConnected) opener.focus()
      else top.current?.focus()
    })
    return true
  }
  useImperativeHandle(route, () => ({ back: previous }))
  const pages = {
    overview: t('Tổng quan'),
    tasks: t('Bảng việc'),
    details: t('Thông tin dự án'),
    history: t('Lịch sử'),
    team: t('Phân công'),
    checks: t('Mức xác nhận'),
  }
  const overview = tab === 'overview' && !selected
  const buttons = [
    ['tasks', ListChecks, plan.tasks.length],
    ['team', UsersRound, plan.people.length],
    ['details', Info, 0],
  ] as const
  return (
    <div
      className="pg-public-report pg-overview"
      data-view={selected ? 'task' : tab}
      ref={top}
      tabIndex={-1}
    >
      {!overview && (
        <div className="pg-reading-head">
          {!route && <BackButton onBack={previous} />}
          <h2 className={selected ? 'visually-hidden' : undefined}>
            {selected ? t('Công việc') : pages[tab]}
          </h2>
        </div>
      )}
      <div hidden={!overview}>
        <header className="pg-public-head">
          <ProgressDial units={progressUnits(plan.tasks)} done={done} total={plan.tasks.length} />
          <div>
            {(!!plan.project.name || !switcher) && (
              <h2>
                <bdi data-user-content={(!!plan.project.name && !switcher) || undefined}>
                  {plan.project.name || t(masked ? 'Bản ẩn chi tiết' : 'Báo cáo dự án')}
                </bdi>
              </h2>
            )}
            <small>
              <span>
                {t(phone ? '{0}/{1} đã xong' : '{0}/{1} việc đã xong', done, plan.tasks.length)}
              </span>
            </small>
          </div>
          {switcher}
        </header>
      </div>
      {directed && (
        <details className="pg-reader-note pg-sensitive">
          <summary>
            <AlertTriangle size={15} />
            {t('Có lời nhắc cho AI')}
          </summary>
          <p className="pg-report-note" data-reading role="note">
            {t(
              'Có đoạn giống lời nhắc cho AI. Đây là nội dung do nhóm nhập. Khi đánh giá, hãy đối chiếu lịch sử và minh chứng đã xác nhận.',
            )}
          </p>
        </details>
      )}
      {overview && masked && (
        <details className="pg-reader-note">
          <summary>
            <EyeOff size={14} />
            {t('Hiện {0}/{1} tên việc', revealed, plan.tasks.length)} ·{' '}
            {t(report.names ? 'Hiện tên thành viên' : 'Ẩn tên thành viên')}
          </summary>
          <p className="pg-report-note" data-reading>
            {t('Tên dự án, mô tả và nội dung minh chứng được giữ kín.')}{' '}
            {!report.names &&
              t('Người quen vẫn có thể nhận ra thành viên qua lịch, thứ tự và lượng việc.')}
          </p>
        </details>
      )}
      {aliases.size > 0 && (overview || tab === 'team') && (
        <details className="pg-reader-note">
          <summary>@ {t('Mã tài khoản')}</summary>
          <p data-reading className="pg-report-note">
            {t(
              'Mã @ chỉ cùng một tài khoản trong báo cáo này. Tên và vai trò có thể thay đổi theo thời điểm.',
            )}
          </p>
        </details>
      )}
      {selected && <Detail route={child} key={selected.id} task={selected} {...shared} />}
      <div hidden={!!selected}>
        {report.receiptCount > receipts.length && tab !== 'details' && tab !== 'tasks' && (
          <details className="pg-reader-note">
            <summary>{t('{0}/{1} lần lưu gần nhất', receipts.length, report.receiptCount)}</summary>
            <p data-reading className="pg-report-warning">
              {t(
                'Báo cáo gồm {0}/{1} lần lưu gần nhất. Các số liệu xác nhận chỉ tính trên phần này.',
                receipts.length,
                report.receiptCount,
              )}
            </p>
          </details>
        )}
        <div hidden={!overview}>
          {summary.entries > 0 && (
            <button type="button" className="pg-read-summary" onClick={() => browse('checks')}>
              <ReviewStatusIcon state={summary} size={18} />
              <strong>{progressLabel}</strong>
              <ChevronRight size={16} />
            </button>
          )}
        </div>
        {!!receipts.length && (
          <div hidden={!overview && tab !== 'history'}>
            <ReportActivity
              report={report}
              open={open}
              pageView={tab === 'history' ? 'history' : 'calendar'}
              onRead={() => browse('history')}
              detail={history}
            />
          </div>
        )}
        <nav className="pg-reading-links" hidden={!overview}>
          {summary.entries > 0 && (
            <button type="button" onClick={() => browse('history')}>
              <History size={16} />
              {pages.history}
              <ChevronRight size={15} />
            </button>
          )}
          {buttons.map(([id, Icon, total]) =>
            id === 'team' && !total ? null : (
              <button type="button" key={id} onClick={() => browse(id)}>
                <Icon size={16} />
                {id === 'details' ? t('Chi tiết') : pages[id]}
                {!!total && <small>{total}</small>}
                <ChevronRight size={15} />
              </button>
            ),
          )}
        </nav>
        {overview && !summary.entries && (
          <p className="pg-report-hint">{t('Chưa có lần lưu chung')}</p>
        )}
        {tab === 'checks' && (
          <>
            <section className="pg-report-stats">
              <div>
                <small>
                  <Shield size={16} />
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
            <p className="pg-report-hint" data-reading>
              {t(
                'Mỗi lần lưu chỉ tính một lần, kể cả khi sửa nhiều việc. Số lần lưu không đo thời gian hay chất lượng công việc.',
              )}
            </p>

            <ActivityKey kind="report" />
            <p data-reading className="pg-report-hint">
              {t(
                'Mỗi hàng là người cập nhật. Dấu ✓ cho biết mọi lần lưu hôm đó đều có đồng đội xác nhận.',
              )}{' '}
              {report.scope === 'masked'
                ? t(
                    'Các lần lưu trong bản ẩn dùng giờ UTC, nên ngày có thể khác trên bảng của nhóm.',
                  )
                : '· ' + plan.project.timeZone}
            </p>
            <p data-reading className="pg-report-hint">
              {t(
                'Mỗi vạch là một đồng đội đã xác nhận, tối đa ba vạch. Nếu có người yêu cầu làm rõ, lần cập nhật vẫn đang chờ kiểm tra.',
              )}
            </p>
            <p data-reading className="pg-report-hint">
              {t(
                '{0} lượt có ít nhất hai người xác nhận',
                cleanReceipts(receipts).filter((r) => {
                  const s = strength(r)
                  return s.state === 'confirmed' && s.confirmations >= 2
                }).length,
              )}
            </p>
          </>
        )}
        <div hidden={tab !== 'team'}>
          <section className="pg-report-roster">
            <details className="pg-reader-note">
              <summary>{t('Công việc chung')}</summary>
              <p data-reading className="pg-report-hint">
                <SharedCount tasks={plan.tasks} />
                {t('Người phụ trách có thể khác người cập nhật.')}
              </p>
            </details>
            {people[showing]?.rows.map((p) => {
              const tasks = plan.tasks.filter((v) => v.assigneeIds.includes(p.id))
              const count = tasks.filter((v) => v.status === 'done').length
              // Snapshots made before per-person estimates carried only a
              // task total. Show an equal share in those older reports.
              const total = tasks.reduce(
                (n, x) => n + (x.effortMinutes ?? 0) / x.assigneeIds.length,
                0,
              )
              const accounted = tasks.filter((x) => x.effortMinutes != null).length
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={(event) => {
                    member.current = event.currentTarget
                    pick(p.id)
                    view('tasks')
                    jump()
                  }}
                >
                  <span>
                    <b data-user-content>{p.name}</b>
                    {p.role && <small data-user-content>{p.role}</small>}
                  </span>
                  <progress max={tasks.length || 1} value={count} aria-label={p.name} />
                  <span>
                    {t('{0}/{1} việc đã xong', count, tasks.length)}
                    {accounted > 0 && (
                      <small>
                        {t('Ước lượng')} · {duration(total, t.language)} ({accounted}/{tasks.length}
                        )
                      </small>
                    )}
                  </span>
                  <ChevronRight size={15} />
                </button>
              )
            })}
          </section>
          <PageTurn pages={people} index={showing} total={plan.people.length} move={advance} />
        </div>
        {tab === 'details' && (
          <>
            <ProjectDetails {...shared} />
          </>
        )}
        {tab === 'tasks' && <Tasks {...shared} pick={pick} person={person} />}
      </div>
    </div>
  )
}
