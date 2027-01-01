'use client'
import FocusPanel from './board/FocusPanel'
import { PageTurn } from './board/PageTurn'
import { usePhoneBoard } from './board/usePhoneBoard'
import { atAnchor, readingPages } from '@/lib/reading-pages'
import { useContext, useEffect, useMemo, useState } from 'react'
import {
  ArrowUpRight,
  CalendarClock,
  CalendarPlus,
  ChevronDown,
  Cloud as CloudIcon,
  CopyPlus,
  Laptop,
  RefreshCw,
} from 'lucide-react'
import type { ProjectPlan } from '@/lib/types'
import type { Entry } from '@/lib/library'
import type { Cloud } from '@/lib/cloud/use-cloud'
import { rpc } from '@/lib/cloud/client'
import { timeLabel } from '@/lib/calendar-format'
import { calendarFile, dueWork } from '@/lib/planner-tools'
import { todayInZone } from '@/lib/schedule'
import { download } from './Files'
import { useLanguage } from './Language'

export type NewCopy = (plan: ProjectPlan) => string | null

import { localCopy, copyTitle } from '@/lib/templates'
import { TemplatesContext, enterLibrary } from './templates/LibraryLink'
export function PlanTools({
  plan,
  boardId,
  create,
  dismiss,
  leaveSource,
}: {
  leaveSource?: () => void
  dismiss?: () => void
  plan: ProjectPlan
  boardId: string
  create: NewCopy
}) {
  const tr = useLanguage()
  const [customName, setName] = useState<string>()
  const [start, setStart] = useState(() => todayInZone(plan.project.timeZone))
  const [problem, setProblem] = useState('')
  const [keep, retain] = useState(false)
  const name = customName ?? copyTitle(plan, (i) => tr('Thành viên {0}', i), keep)
  const direct = !!dismiss
  const hub = useContext(TemplatesContext)
  const [copy, setCopy] = useState(direct)
  const [asTemplate, chooseTemplate] = useState(false)
  const close = () => setCopy(false)
  const dates = plan.tasks.some((t) => t.dueDate) || plan.milestones.some((m) => m.dueDate)
  if (!direct)
    return (
      <div className="pt-plan-tools">
        <div className="tool-line">
          <button
            type="button"
            className="pt-quiet"
            aria-haspopup="dialog"
            onClick={() => setCopy(true)}
          >
            <CopyPlus size={16} />
            {tr('Dùng làm mẫu')}
          </button>
          {dates && (
            <button
              type="button"
              className="pt-quiet"
              onClick={() => download(calendarFile(plan, boardId), 'purrgress.ics')}
            >
              <CalendarPlus size={16} />
              {tr('Tải lịch (.ics)')}
            </button>
          )}
        </div>
        {copy && (
          <FocusPanel title={tr('Dùng làm mẫu')} close={close} back={close}>
            <PlanTools
              plan={plan}
              boardId={boardId}
              create={create}
              dismiss={() => {
                close()
                leaveSource?.()
              }}
            />
          </FocusPanel>
        )}
      </div>
    )
  return (
    <div className="pt-plan-tools">
      {direct && hub && (
        <div className="pg-segments sm-destination" role="group" aria-label={tr('Dùng làm mẫu')}>
          {([false, true] as const).map((toHub) => (
            <button
              key={String(toHub)}
              type="button"
              aria-pressed={asTemplate === toHub}
              onClick={() => {
                chooseTemplate(toHub)
                setProblem('')
              }}
            >
              {toHub ? tr('Thư viện mẫu') : tr('Dự án mới')}
            </button>
          ))}
        </div>
      )}
      <form
        className="pt-copy-form"
        data-direct=""
        onSubmit={(event) => {
          event.preventDefault()

          if (asTemplate && hub) {
            enterLibrary(hub.open, plan, dismiss)
            return
          }
          try {
            const message = create(
              localCopy(plan, name, start, (i) => tr('Thành viên {0}', i), keep),
            )
            if (message) setProblem(message)
          } catch {
            setProblem(tr('Kiểm tra lại tên và ngày bắt đầu.'))
          }
        }}
      >
        {asTemplate ? (
          <p className="pt-hint">
            {tr('Tên thành viên sẽ được thay bằng biến. Xem lại nội dung trước khi đăng.')}
          </p>
        ) : (
          <>
            <p className="pt-hint">{tr('Ngày mới, tiến độ về 0.')}</p>
            {!!plan.people.length && (
              <label className="sm-person">
                <input type="checkbox" checked={keep} onChange={(e) => retain(e.target.checked)} />
                {tr('Giữ tên thành viên')}
              </label>
            )}
            <label className="field">
              <span>{tr('Tên dự án')}</span>
              <input
                type="text"
                required
                maxLength={160}
                value={name}
                onChange={(event) => setName(event.currentTarget.value)}
                onFocus={(event) => event.target.select()}
              />
            </label>
            <label className="field">
              <span>{tr('Ngày bắt đầu')}</span>
              <input
                type="date"
                required
                min="0001-01-01"
                max="9999-12-31"
                value={start}
                onChange={(event) => setStart(event.currentTarget.value)}
              />
            </label>
          </>
        )}
        {problem && (
          <p className="form-error" role="alert">
            {problem}
          </p>
        )}
        <button className="primary-action" disabled={!asTemplate && (!name.trim() || !start)}>
          <CopyPlus size={16} />
          {asTemplate ? tr('Tạo mẫu') : tr('Tạo trên máy')}
        </button>
      </form>
    </div>
  )
}
type Due = {
  projectId: string
  project: string
  taskId: string
  title: string
  due: string
  late: boolean
  blocked: boolean
}
type AgendaRow = Due & { local?: Entry }

export function Agenda({
  entries,
  cloud,
  resume,
  enter,
}: {
  entries: Entry[]
  cloud: Cloud
  resume: (entry: Entry, taskId: string) => void
  enter: (taskId: string) => void
}) {
  const tr = useLanguage()
  const [expanded, setExpanded] = useState(false)
  const [now, setNow] = useState(() => new Date())
  const [retry, setRetry] = useState(0)
  const [anchor, turn] = useState(0)
  const phone = usePhoneBoard()
  const [result, setResult] = useState<{ key: string; tasks: Due[] | null }>()
  const overview = cloud.info?.projects.filter((p) => !p.archived)
  const key =
    cloud.account && overview?.length
      ? [
          cloud.account.id,
          ...overview.map((p) => p.id + ':' + p.revision),
          retry,
          Math.floor(now.valueOf() / 900000),
        ].join('|')
      : ''
  const pendingAccount = !!cloud.account && !cloud.info
  const loading = (pendingAccount && !cloud.problem) || (!!key && result?.key !== key)
  const failed =
    (pendingAccount && !!cloud.problem) || (!!key && result?.key === key && !result.tasks)
  useEffect(() => {
    const update = () => {
      if (!document.hidden) setNow(new Date())
    }
    const timer = window.setInterval(update, 60000)
    document.addEventListener('visibilitychange', update)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', update)
    }
  }, [])
  useEffect(() => {
    if (!key) return
    let active = true
    void rpc<{ tasks: Due[] }>('today').then(
      ({ tasks }) => {
        if (active) setResult({ key, tasks })
      },
      () => {
        if (active) setResult({ key, tasks: null })
      },
    )
    return () => {
      active = false
    }
  }, [key])
  const rows = useMemo(() => {
    const tasks: AgendaRow[] = entries
      .filter((e) => !e.sample)
      .flatMap((local) =>
        dueWork(local.plan, now).map(({ task, late, blocked }) => ({
          local,
          projectId: local.id,
          project: local.plan.project.name,
          taskId: task.id,
          title: task.title,
          due: task.dueDate!,
          late,
          blocked,
        })),
      )
    if (key && result?.key === key && result.tasks) tasks.push(...result.tasks)
    return tasks.sort(
      (a, b) =>
        Number(b.late) - Number(a.late) ||
        a.due.localeCompare(b.due) ||
        a.project.localeCompare(b.project, tr.language) ||
        a.title.localeCompare(b.title, tr.language),
    )
  }, [entries, now, key, result, tr.language])
  if (!entries.some((e) => !e.sample) && !key && !pendingAccount) return null
  const late = rows.filter((r) => r.late).length
  const hasTasks = rows.length > 0
  const Header = hasTasks ? 'button' : 'div'
  const pages = readingPages(rows, phone ? 3 : 6, () => 1)
  const page = atAnchor(pages, Math.min(anchor, rows.length - 1))
  // The project list is the destination. A quiet day needs no separate
  // panel. Keep errors and the result of an explicit refresh visible.
  if (!hasTasks && !failed && !loading && !expanded) return null
  const refresh = () => {
    if (pendingAccount) void cloud.refresh()
    else setRetry((attempt) => attempt + 1)
  }
  return (
    <section className="pt-agenda">
      <div className="pt-agenda-bar">
        <Header
          type={hasTasks ? 'button' : undefined}
          className="pt-agenda-toggle"
          aria-expanded={hasTasks ? expanded : undefined}
          aria-haspopup={hasTasks ? 'dialog' : undefined}
          onClick={
            hasTasks
              ? () => {
                  turn(0)
                  setExpanded(true)
                }
              : undefined
          }
        >
          <CalendarClock size={19} />
          <strong>
            {tr('Hôm nay')} {hasTasks && !loading && !failed ? rows.length - late : ''}
          </strong>
          <span>
            {late > 0 && (
              <span className="pt-due-late">
                {tr('Quá hạn')} · {late}
              </span>
            )}
            {loading
              ? tr('Đang tìm việc đến hạn…')
              : failed
                ? tr('Chưa tải được lịch từ tài khoản.')
                : null}
          </span>
          {hasTasks && <ChevronDown size={17} />}
        </Header>
        {failed && (
          <button
            type="button"
            className="pt-ghost"
            disabled={loading}
            onClick={refresh}
            aria-label={tr('Làm mới')}
            title={tr('Làm mới')}
          >
            <RefreshCw size={16} />
          </button>
        )}
      </div>
      {expanded && (
        <FocusPanel
          title={tr('Việc đến hạn')}
          close={() => setExpanded(false)}
          back={() => setExpanded(false)}
        >
          <div className="pt-due-list">
            <div className="pg-due-page">
              <PageTurn index={page} pages={pages} move={turn} total={rows.length} />
              {(key || pendingAccount) && (
                <button
                  type="button"
                  className="pt-ghost"
                  disabled={loading}
                  aria-label={tr('Làm mới')}
                  title={tr('Làm mới')}
                  onClick={refresh}
                >
                  <RefreshCw size={16} />
                </button>
              )}
            </div>
            {loading ? (
              <p role="status">{tr('Đang tìm việc đến hạn…')}</p>
            ) : failed ? (
              <p role="alert">{tr('Chưa tải được lịch từ tài khoản.')}</p>
            ) : (
              !hasTasks && <p role="status">{tr('Hôm nay không có hạn chót.')}</p>
            )}
            {cloud.problem && !loading && !failed && <p role="alert">{cloud.problem}</p>}
            {pages[page]?.rows.map((row) => (
              <button
                type="button"
                className="pt-due-item"
                key={JSON.stringify([!!row.local, row.projectId, row.taskId])}
                disabled={!row.local && cloud.busy}
                onClick={async () => {
                  if (row.local) resume(row.local, row.taskId)
                  else if (!(await cloud.open(row.projectId))) enter(row.taskId)
                }}
              >
                {row.local ? <Laptop size={16} /> : <CloudIcon size={16} />}
                <span>
                  <strong data-user-content>{row.title}</strong>
                  <small>
                    <span data-user-content>{row.project}</span>
                    {cloud.account && ' · ' + (row.local ? tr('Trên máy') : tr('Trên tài khoản'))}
                    {row.blocked ? ' · ' + tr('Đang chờ') : ''}
                  </small>
                </span>
                <time
                  data-user-content={row.late || undefined}
                  className={row.late ? 'pt-due-late' : ''}
                  dateTime={row.due}
                >
                  {row.late ? timeLabel(row.due, tr.language) : tr('Hôm nay')}
                </time>
                <ArrowUpRight size={15} />
              </button>
            ))}
          </div>
        </FocusPanel>
      )}
    </section>
  )
}
