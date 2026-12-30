import {PaceNote} from './Pace'
import {pace} from '@/lib/pace'
import {progressUnits} from '@/lib/subtasks'
import { useMemo } from 'react'
import type { TaskEvent } from '@/lib/task-history'
import type { EditProject } from '../setup/ProjectEditor'
import { branches, nextActions, type Branch } from './overview-data'
import { filterNames, matches, initials, type StatusFilter } from './view'
import {ReviewEntry} from '../evidence/Entry'
import ProjectActivity from './ProjectActivity'
import OverviewSelect from './OverviewSelect'
import { BackButton } from '../Navigation'
import { useLanguage } from '@/components/Language'
import { zoneName } from '@/lib/zone-name'
import {
  CalendarDays,
  ArrowUpRight,
  ChartNoAxesColumn,
  ChevronRight,
  Info,
  Milestone,
  ArrowLeft,
  PanelsTopLeft,
  CheckCheck,
  Clock3,
  Flag,
  Pencil,
  Target,
  X,
  type LucideIcon,
} from 'lucide-react'
import type { PlanMilestone, ProjectPlan } from '@/lib/types'
import type { assessWorkload } from '@/lib/workload'
import { ProgressDial, ProgressLine } from '../Progress'
import { periodLabel, timeLabel, type BoardIndex } from './board-logic'
import BoardDialog from './BoardDialog'
import Workload from './Workload'
import { PlanTools, type NewCopy } from '../PlannerTools'
import { TaskReference } from './Inspector'

type Actions = {
  edit?: () => void
  pending?: boolean
  close: () => void
}

export function SheetHeader({
  name,
  back,
  backRef,
  icon: Icon,
  close,
  edit,
  pending,
}: Actions & { name: string; icon?: LucideIcon; back?: () => void; backRef?: React.Ref<HTMLButtonElement> }) {
  const tr = useLanguage()
  return (
    <div className="pt-sheet-head">
      <BackButton ref={backRef} nested={!back} onBack={back ?? close} disabled={pending} />
      <span className="pt-sheet-kind">
        {Icon && <Icon size={17} />}
        {name}
      </span>
      <div>
        {edit && (
          <button
            type="button"
            className="pt-quiet pt-edit-info"
            title={tr('Sửa thông tin')}
            aria-label={tr('Sửa thông tin')}
            disabled={pending}
            onClick={edit}
          >
            <Pencil size={15} />
            <span>{tr('Sửa thông tin')}</span>
          </button>
        )}
        <button
          type="button"
          className="pt-ghost"
          onClick={close}
          disabled={pending}
          aria-label={tr('Đóng')}
          title={tr('Đóng')}
        >
          <X size={20} />
        </button>
      </div>
    </div>
  )
}

export type OverviewTab = 'summary' | 'workload' | 'details'
type InfoProps = {
  example: boolean
  shared: boolean
  tools?: { id: string; create: NewCopy }
  plan: ProjectPlan
  lookup: BoardIndex
  load: ReturnType<typeof assessWorkload>
  today: string
  person: string | null
  current: OverviewTab
  periodId: string
  choosePeriod: (id: string) => void
  visit: (tab: OverviewTab) => void
  close: () => void
  open: (id: string) => void
  milestone: (id: string) => void
  edit?: EditProject
  assign?: (scope: string[]) => void
  inspect: (view: {
    status?: StatusFilter
    goal?: string
    member?: string
    period?: string
  }) => void
  events: TaskEvent[]
  temporary: boolean
  reviewing: boolean
}

export default function ProjectInfo({
  plan,
  lookup,
  load,
  today,
  person,
  current,
  periodId,
  choosePeriod,
  visit,
  close,
  open,
  milestone,
  edit,
  tools,
  inspect,
  assign,
  events,
  temporary,
  reviewing,
  example,
  shared,
}: InfoProps) {
  const tr = useLanguage()
  const { project, goals, periods } = plan
  const selected = lookup.periods.get(periodId)
  const tasks = useMemo(
    () => (selected ? plan.tasks.filter((t) => t.periodId === selected.id) : plan.tasks),
    [selected, plan],
  )
  const rows = useMemo(() => branches(plan, tasks, lookup, today), [plan, tasks, lookup, today])
  const late = tasks.filter((t) => matches(t, lookup, 'late', today)).length
  const forecast=useMemo(()=>pace(tasks,events,project.timeZone,today,selected?.endDate??project.endDate),[tasks,events,project,today,selected])
  const next = nextActions(tasks, lookup, today, person)
  const outside = next && selected && next.periodId !== selected.id
  const filter = (row: Branch, period?: string, status?: StatusFilter) =>
    inspect(row.byGoal ? { goal: row.id, period, status } : { member: row.id, period, status })
  const tabs: [OverviewTab, string, LucideIcon][] = [
    ['summary', tr('Tổng quan'), PanelsTopLeft],
    ['workload', tr('Phân bổ thời gian'), ChartNoAxesColumn],
    ['details', tr('Thông tin dự án'), Info],
  ]
  const title = tr('Tổng quan dự án')
  const risks = load.overloads.filter((a) => !selected || a.period.id === selected.id)
  const editButton = (label: string, area: Parameters<EditProject>[0], id?: string) =>
    edit && (
      <button
        type="button"
        className="pg-pen"
        aria-label={label}
        title={label}
        onClick={() => edit(area, id)}
      >
        <Pencil size={14} />
      </button>
    )
  return (
    <div className="pg-overview">
      <header className="pg-ov-header">
        <div className="pg-ov-nav">
          <button
            type="button"
            className="pg-back"
            onClick={close}
            aria-label={tr('Quay lại bảng việc')}
            title={tr('Quay lại bảng việc')}
          >
            <ArrowLeft size={17} />
            <span>{tr('Bảng việc')}</span>
          </button>
          <div className="pg-ov-tabs" role="group" aria-label={title}>
            {tabs.map(([key, label, Icon]) => (
              <button
                type="button"
                key={key}
                aria-pressed={current === key}
                onClick={() => visit(key)}
              >
                <Icon size={16} />
                {label}
              </button>
            ))}
          </div>
          {periods.length > 1 && (
            <OverviewSelect
              label={tr('Kỳ của dự án')}
              value={selected?.id ?? ''}
              choices={[{ id: '', label: tr('Tất cả các kỳ') }, ...periods]}
              choose={choosePeriod}
            />
          )}
        </div>
      </header>
      <div className="pg-ov-body" key={current}>
        {current === 'summary' && (
          <div className="pg-overview-main">
            {!!tasks.length && (
              <div className="pg-ov-counters">
                {(['ready', 'in_progress', 'blocked', 'done'] as const).map((status) => {
                  const n = tasks.filter((t) => matches(t, lookup, status, today)).length
                  return (
                    <button
                      type="button"
                      key={status}
                      disabled={!n}
                      data-status={status}
                      onClick={() => inspect({ status })}
                    >
                      <strong>{n}</strong>
                      <span>{tr.message(filterNames[status])}</span>
                      {!!n && <ArrowUpRight size={14} />}
                    </button>
                  )
                })}
              </div>
            )}
            {late > 0 && (
              <button
                type="button"
                className="pg-show-late"
                onClick={() => inspect({ status: 'late' })}
              >
                <Clock3 size={15} />
                {tr('{0} việc quá hạn', late)} <ChevronRight size={14} />
              </button>
            )}
            {next && (
              <section className="pg-up-next">
                <h3>
                  {outside
                    ? tr('Việc cần xong trước')
                    : person && next.assigneeIds.includes(person)
                      ? tr('Việc tiếp theo của bạn')
                      : tr('Việc tiếp theo')}
                </h3>
                <TaskReference item={next} lookup={lookup} open={open} />
              </section>
            )}
            <PaceNote pace={forecast}/>
            <ProjectActivity
              key={periodId}
              events={events}
              tasks={tasks}
              temporary={temporary}
              shared={shared}
              example={example}
              reviewing={reviewing}
              lookup={lookup}
              open={open}
              today={today}
              timeZone={project.timeZone}
              period={selected}
            />
            <ReviewEntry/>

          </div>
        )}
        {current === 'details' && (
          <div className="pg-overview-main">
            <section className="pg-ov-brief">
              <div className="pg-ov-line">
                <h3>{tr('Mô tả')}</h3>
                {editButton(tr('Sửa dự án'), 'overview')}
              </div>
              {project.objective !== project.name ? (
                <p>{project.objective}</p>
              ) : edit ? (
                <button type="button" className="pg-ov-more" onClick={() => edit('overview')}>
                  {tr('Thêm mô tả dự án')} <ChevronRight size={15} />
                </button>
              ) : (
                <p>{project.name}</p>
              )}
              <div className="pg-ov-dates">
                <span>
                  <CalendarDays size={15} />
                  {periodLabel(
                    selected?.startDate ?? project.startDate,
                    selected?.endDate ?? project.endDate,
                    tr.language,
                  )}
                  {editButton(tr('Sửa lịch'), 'schedule')}
                </span>
                <span>
                  <Clock3 size={14} />
                  {zoneName(project.timeZone, tr.language)}
                </span>
              </div>
            </section>
            <div className="pg-ov-columns">
              <section>
                <div className="pg-ov-line">
                  <h3>
                    <Target size={16} />
                    {tr('Tiến độ theo mục tiêu')}
                  </h3>
                  {editButton(tr('Sửa mục tiêu'), 'goals')}
                </div>
                {goals.map((g) => {
                  const group = tasks.filter((t) => t.goalId === g.id)
                  const n = group.filter((t) => t.status === 'done').length
                  return (
                    <button
                      className="pg-ov-goal"
                      type="button"
                      key={g.id}
                      onClick={() => inspect({ goal: g.id })}
                    >
                      <span>
                        <strong>{g.name}</strong>
                        <small>{group.length ? n + '/' + group.length : tr('Chưa có việc')}</small>
                      </span>
                      {!!group.length && (
                        <ProgressLine done={progressUnits(group)} total={group.length} label={g.name} />
                      )}
                      {g.successCriteria &&
                        !project.successCriteria.includes(g.successCriteria) && (
                          <small>{g.successCriteria}</small>
                        )}
                    </button>
                  )
                })}
              </section>
              <section>
                <div className="pg-ov-line">
                  <h3>
                    <ChartNoAxesColumn size={16} />
                    {tr('Thành viên')}
                  </h3>
                  {editButton(tr('Sửa thành viên'), 'team')}
                </div>
                {plan.people.length ? (
                  <>
                    {rows.slice(0, 5).map((r) => (
                      <button
                        className="pg-ov-person"
                        type="button"
                        key={r.id}
                        data-person-tone={r.tint}
                        onClick={() => filter(r)}
                      >
                        <span className="pt-avatar" aria-hidden="true" data-person-tone={r.tint}>
                          {initials(r.name) || '–'}
                        </span>
                        <strong>
                          {r.name || tr('Chưa phân công')}
                          {lookup.people.get(r.id)?.role && (
                            <small>{lookup.people.get(r.id)?.role}</small>
                          )}
                        </strong>
                        <span>
                          {r.done}/{r.tasks.length}
                        </span>
                        <ArrowUpRight size={14} />
                      </button>
                    ))}
                    <button
                      type="button"
                      className="pg-ov-more"
                      data-warning={!!risks.length}
                      onClick={() => visit('workload')}
                    >
                      {risks.length
                        ? tr('{0} quá tải · {1}', risks[0].person.name, risks[0].period.label)
                        : tr('Xem phân bổ thời gian')}
                      <ChevronRight size={15} />
                    </button>
                  </>
                ) : edit ? (
                  <button type="button" className="pg-ov-more" onClick={() => edit('newMember')}>
                    {tr('Thêm thành viên')} <ChevronRight size={15} />
                  </button>
                ) : (
                  <p className="pt-hint">{tr('Chưa có thành viên')}</p>
                )}
              </section>
              <section>
                <div className="pg-ov-line">
                  <h3>
                    <CheckCheck size={16} />
                    {tr('Kết quả cần đạt')}
                  </h3>
                  {editButton(tr('Sửa tiêu chí hoàn thành'), 'criteria')}
                </div>
                <ul>
                  {project.successCriteria.map((text, i) => (
                    <li key={i}>{text}</li>
                  ))}
                </ul>
              </section>
              <section>
                <div className="pg-ov-line">
                  <h3>
                    <Milestone size={16} />
                    {tr('Mốc bàn giao')}
                  </h3>
                  {editButton(tr('Sửa mốc bàn giao'), 'milestones')}
                </div>
                {plan.milestones
                  .filter((m) => !selected || m.periodId === selected.id)
                  .map((m) => (
                    <div key={m.id} className="pg-ov-milestone">
                      <button type="button" aria-haspopup="dialog" onClick={() => milestone(m.id)}>
                        <strong>{m.name}</strong>
                        <span>
                          {m.dueDate ? timeLabel(m.dueDate, tr.language) : tr('Chưa đặt hạn')}
                        </span>
                        <ChevronRight size={14} />
                      </button>
                    </div>
                  ))}
                {!plan.milestones.some((m) => !selected || m.periodId === selected.id) &&
                  (edit ? (
                    <button
                      type="button"
                      className="pg-ov-more"
                      onClick={() => edit('newMilestone', selected?.id)}
                    >
                      {tr('Thêm mốc')} <ChevronRight size={15} />
                    </button>
                  ) : (
                    <p className="pt-hint">{tr('Chưa có mục nào.')}</p>
                  ))}
              </section>
            </div>
            {tools && <PlanTools plan={plan} boardId={tools.id} create={tools.create} />}
          </div>
        )}
        {current === 'workload' && (
          <Workload
            key={periodId}
            plan={plan}
            rows={rows}
            load={load}
            index={lookup}
            today={today}
            periodId={periodId}
            open={open}
            filter={filter}
            edit={edit}
            assign={assign}
          />
        )}
      </div>
    </div>
  )
}

export function MilestoneInfo({
  edit,
  item,
  lookup,
  close,
  open,
}: {
  edit?: () => void
  item: PlanMilestone
  lookup: BoardIndex
  close: () => void
  open: (id: string) => void
}) {
  const tr = useLanguage()
  const work = item.taskIds.map((id) => lookup.byId.get(id)!)
  const done = work.filter((t) => t.status === 'done').length
  const period = lookup.periods.get(item.periodId)
  return (
    <BoardDialog sheet title={tr('Mốc {0}', item.name)} onClose={close}>
      <SheetHeader name={tr('Mốc bàn giao')} icon={Flag} close={close} edit={edit} />
      <div className="pt-inspector pt-project-info">
        <div className="pt-description">
          <div className="pt-detail-title">
            <h2>{item.name}</h2>
            {!!work.length && <ProgressDial units={progressUnits(work)} done={done} total={work.length} />}
          </div>
          <div className="pt-project-dates">
            <span>
              <CalendarDays size={16} />
              {item.dueDate
                ? tr('Hạn {0}', timeLabel(item.dueDate, tr.language))
                : tr('Chưa đặt hạn')}{' '}
              · {period?.label}
            </span>
          </div>
        </div>
        <div className="pt-condition">
          <h3>
            <CheckCheck size={17} />
            {tr('Tiêu chí nghiệm thu')}
          </h3>
          <p>{item.criteria}</p>
        </div>
        <section>
          <h3>
            {tr('Công việc liên quan')}{' '}
            {work.length > 0 && (
              <small>
                {done}/{work.length}
              </small>
            )}
          </h3>
          {work.length ? (
            work.map((task) => (
              <TaskReference key={task.id} item={task} lookup={lookup} open={open} />
            ))
          ) : (
            <p className="pt-hint">{tr('Chưa có công việc liên quan.')}</p>
          )}
        </section>
      </div>
    </BoardDialog>
  )
}
