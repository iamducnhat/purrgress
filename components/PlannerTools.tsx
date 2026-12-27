'use client'
import { useEffect, useMemo, useState } from 'react'
import {
  ArrowUpRight,
  CalendarClock,
  CalendarPlus,
  CircleCheck,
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
import { calendarFile, dueWork, fromTemplate } from '@/lib/planner-tools'
import { todayInZone } from '@/lib/schedule'
import { download } from './Files'
import { useLanguage } from './Language'

export type NewCopy = (plan: ProjectPlan) => string | null

import { LibraryLink } from './templates/LibraryLink'
export function PlanTools({
  plan,
  boardId,
  create,
}: {
  plan: ProjectPlan
  boardId: string
  create: NewCopy
}) {
  const tr = useLanguage()
  const [name, setName] = useState(plan.project.name)
  const [start, setStart] = useState(() => todayInZone(plan.project.timeZone))
  const [problem, setProblem] = useState('')
  const [copy, setCopy] = useState(false)
  const dates = plan.tasks.some((t) => t.dueDate) || plan.milestones.some((m) => m.dueDate)
  return (
    <div className="pt-plan-tools">
      <div className="tool-line">
        <button
          type="button"
          className="pt-quiet"
          aria-expanded={copy}
          onClick={() => {
            setProblem('')
            setCopy(!copy)
          }}
        >
          <CopyPlus size={16} />
          {tr('Dùng làm mẫu')}
        </button>
        <LibraryLink source={plan} />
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
        <form
          className="pt-copy-form"
          onSubmit={(event) => {
            event.preventDefault()
            try {
              const issue = create(fromTemplate(plan, name, start))
              if (issue) setProblem(issue)
            } catch {
              setProblem(tr('Kiểm tra lại tên và ngày bắt đầu.'))
            }
          }}
        >
          <p className="pt-hint">
            {tr(
              'Giữ công việc và người được giao, dời các mốc theo ngày bắt đầu mới và đặt lại tiến độ.',
            )}
          </p>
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
          {problem && (
            <p role="alert" className="form-error">
              {problem}
            </p>
          )}
          <button className="primary-action" disabled={!name.trim() || !start}>
            <CopyPlus size={16} />
            {tr('Tạo bản mới trên máy')}
          </button>
        </form>
      )}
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
  const [count, setCount] = useState(12)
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
          onClick={hasTasks ? () => setExpanded(!expanded) : undefined}
        >
          <CalendarClock size={19} />
          <strong>{tr('Hôm nay')}</strong>
          <span>
            {late > 0 && (
              <span className="pt-due-late">
                {tr('Quá hạn')} · {late}
              </span>
            )}
            {loading ? (
              tr('Đang tìm việc đến hạn…')
            ) : failed ? (
              tr('Chưa tải được lịch từ tài khoản.')
            ) : !rows.length ? (
              <>
                <CircleCheck size={15} />
                {tr('Không có việc nào đến hạn.')}
              </>
            ) : (
              tr('Đến hạn hôm nay') + ' · ' + (rows.length - late)
            )}
          </span>
          {hasTasks && <ChevronDown size={17} />}
        </Header>
        {(failed || (key && hasTasks && expanded)) && (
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
      {hasTasks && expanded && (
        <div className="pt-due-list">
          {rows.slice(0, count).map((row) => (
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
                <strong>{row.title}</strong>
                <small>
                  {row.project}
                  {cloud.account && ' · ' + (row.local ? tr('Trên máy') : tr('Trên tài khoản'))}
                  {row.blocked ? ' · ' + tr('Đang chờ') : ''}
                </small>
              </span>
              <time className={row.late ? 'pt-due-late' : ''} dateTime={row.due}>
                {row.late ? timeLabel(row.due, tr.language) : tr('Hôm nay')}
              </time>
              <ArrowUpRight size={15} />
            </button>
          ))}
          {count < rows.length && (
            <button className="pt-quiet" onClick={() => setCount((n) => n + 24)}>
              {tr('Xem thêm {0} việc', rows.length - count)}
            </button>
          )}
        </div>
      )}
    </section>
  )
}
