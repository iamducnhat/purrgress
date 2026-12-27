'use client'

import { useLanguage } from '@/components/Language'
import type { Message } from '@/lib/i18n'
import { example as sampleBoard, measure } from '@/lib/hosted/usage'
import { UNCONFIRMED, type Role, type Change } from '@/lib/cloud/client'
import { STORAGE_ERROR } from '@/lib/library'
import { useImperativeHandle, useMemo, useState, type Ref } from 'react'
import type { ProjectPlan, PlanTask, TaskStatus } from '@/lib/types'
import type { ThemeId } from '@/lib/themes'
import BoardDialog from './BoardDialog'
import ProjectEditor from '../setup/ProjectEditor'
import { advance, replaceTask } from '@/lib/subtasks'
import TaskEditor from './TaskEditor'
import Workload from './Workload'
import { assessWorkload } from '@/lib/workload'
import { cardAction, indexPlan, moveTask, searchText, timeLabel, periodLabel } from './board-logic'
import { periodForDate, todayInZone } from '@/lib/schedule'

import {
  ArrowRight,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  Columns2,
  CalendarRange,
  ChartGantt,
  WandSparkles,
  Flag,
  Info,
  List,
  ListChecks,
  ListFilter,
  Plus,
  Search,
  Workflow,
  X,
} from 'lucide-react'
import { byAction, filterNames, matches, taskText, type StatusFilter } from './view'
import { restoreDeleted, withNextOccurrence } from '@/lib/planner-tools'
import { ProgressDial, ProgressLine } from '../Progress'
import PeriodStrip from './PeriodStrip'
import Gantt from './Gantt'
import BoardFilters from './BoardFilters'
import Dependencies from './Dependencies'
import BoardAssist, { type Session } from '../planning/BoardAssist'
import type { Proposal } from '@/lib/changes'
import Inspector from './Inspector'
import ProjectInfo, { MilestoneInfo, SheetHeader } from './ProjectInfo'
import TaskRow from './TaskRow'
import FirstTask from './FirstTask'

type DialogState =
  { kind: 'detail' | 'edit' | 'delete'; id: string } | { kind: 'create'; task: PlanTask } | null

export type ReviewBoard = { inspect: (id: string) => void }

// The demo can change language while this notice is visible. Look up the
// current title by ID and keep the original as a fallback for deleted tasks.
function taskNotice(key: Message, { id, title }: PlanTask, count?: number) {
  return { key, id, title, count }
}

// Direct links to specific views of the sample never alter saved board settings.
export type DemoView =
  | 'workflow'
  | 'assign'
  | 'deadline'
  | 'assist'
  | 'gantt'
  | 'map'
  | 'io'
  | 'workload'
  | 'milestone'
  | 'details'

export default function PlanBoard({
  ref,
  plan,
  onUpdate,
  isSample,
  reviewing,
  activeTheme,
  role,
  person,
  pending,
  initialTaskId,
  initialPeriodId,
  initialView,
  patch,
  dismissPatch,
  tools,
  sharedProject,
  undatedSample = false,
}: {
  tools?: { id: string; create: import('../PlannerTools').NewCopy }
  sharedProject?: string
  undatedSample?: boolean
  initialView?: DemoView
  patch?: Proposal
  dismissPatch?: () => void
  ref?: Ref<ReviewBoard>
  initialPeriodId?: string
  initialTaskId?: string
  role: Role
  person: string | null
  pending: boolean
  plan: ProjectPlan
  onUpdate: (next: ProjectPlan, change?: Change) => Promise<string | null>
  isSample: boolean
  reviewing: boolean
  activeTheme: ThemeId
}) {
  const tr = useLanguage()
  const editable = role === 'owner' || role === 'editor'
  function restricted(task: PlanTask) {
    if (pending) return tr('Đang lưu thay đổi…')
    if (editable || (role === 'contributor' && person && task.assigneeIds.includes(person)))
      return null
    return role === 'viewer'
      ? tr('Bạn có quyền xem.')
      : tr('Bạn chỉ cập nhật được việc đã giao cho mình.')
  }
  const lookup = useMemo(() => indexPlan(plan), [plan])
  const load = useMemo(() => assessWorkload(plan), [plan])
  const current = useMemo(() => {
    try {
      return periodForDate(plan.periods, todayInZone(plan.project.timeZone))
    } catch {
      return { periodId: plan.periods[0].id, outside: true }
    }
  }, [plan.periods, plan.project.timeZone])
  const firstTask = initialTaskId ? lookup.byId.get(initialTaskId) : undefined
  const [periodId, setPeriodId] = useState(
    firstTask?.periodId ??
      initialPeriodId ??
      (reviewing && plan.periods.length > 1 && plan.tasks.length
        ? ''
        : isSample
          ? plan.periods[0].id
          : current.periodId),
  )
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [editingProject, setEditingProject] = useState(false)
  const [trail, setTrail] = useState<string[]>([])
  const [showInfo, setShowInfo] = useState(initialView === 'details')
  const [shown, setShown] = useState(60)
  const [message, setMessage] = useState('')
  const [failedPart, setFailedPart] = useState<{
    task: PlanTask
    id: string
    value: number
  } | null>(null)
  const [goalId, setGoalId] = useState('')
  const [memberId, setMemberId] = useState<string | null>(null)
  const [status, setStatus] = useState<StatusFilter>('all')
  const [fullBoard, setFullBoard] = useState(false)
  const [mode, setMode] = useState<'list' | 'io' | 'map' | 'gantt'>(
    initialView === 'io' || initialView === 'map' || initialView === 'gantt' ? initialView : 'list',
  )
  function logView(view: 'list' | 'io' | 'map' | 'gantt' | 'workload' | 'milestone' | 'task') {
    if (
      process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1' &&
      !isSample &&
      !reviewing &&
      !sampleBoard(plan)
    )
      measure('view_changed', view)
  }
  function chooseMode(next: typeof mode) {
    if (mode !== next) logView(next)
    setMode(next)
  }
  const [assistant, session] = useState<Session | undefined>(() =>
    initialView === 'workflow' ||
    initialView === 'assign' ||
    initialView === 'deadline' ||
    initialView === 'assist'
      ? {
          mode: initialView === 'assist' ? 'replan' : initialView,
          scope: plan.tasks
            .filter(
              (t) =>
                t.status !== 'done' &&
                (initialView !== 'workflow' || t.periodId === plan.periods[1]?.id),
            )
            .slice(0, initialView === 'deadline' ? 1 : 3)
            .map((t) => t.id),
          demo: initialView === 'deadline',
        }
      : undefined,
  )
  const [showLoad, setShowLoad] = useState(initialView === 'workload')
  const [deleted, setDeleted] = useState<{ task: PlanTask; index: number } | null>(null)
  const [unlockedId, setUnlockedId] = useState('')
  const [allMilestones, setAllMilestones] = useState(false)
  const today = todayInZone(plan.project.timeZone)
  const [query, setQuery] = useState('')
  const [dialog, setDialog] = useState<DialogState>(
    firstTask ? { kind: 'detail', id: firstTask.id } : null,
  )
  const [milestoneId, setMilestoneId] = useState<string | null>(
    initialView === 'milestone' ? (plan.milestones[0]?.id ?? null) : null,
  )
  const [notice, setNotice] = useState<string | ReturnType<typeof taskNotice>>('')
  const [deleteError, setDeleteError] = useState('')
  const entire = periodId === '' && plan.periods.length > 1
  const period = entire
    ? {
        id: '',
        label: tr('Tất cả các kỳ'),
        startDate: plan.project.startDate,
        endDate: plan.project.endDate,
      }
    : (plan.periods.find((p) => p.id === periodId) ?? plan.periods[0])
  const periodTasks = useMemo(
    () =>
      byAction(
        entire ? plan.tasks : plan.tasks.filter((t) => t.periodId === period.id),
        lookup,
        true,
      ),
    [entire, period.id, plan.tasks, lookup],
  )
  const exceeded = load.overloads.find((a) => entire || a.period.id === period.id)
  const filterCount =
    Number(!!goalId) + Number(memberId !== null) + Number(status !== 'all') + Number(!!query.trim())
  const blank = plan.tasks.length === 0
  const smallList =
    !isSample &&
    !reviewing &&
    !blank &&
    plan.periods.length === 1 &&
    plan.goals.length === 1 &&
    !plan.people.length &&
    !plan.milestones.length &&
    plan.project.name === plan.project.objective &&
    plan.tasks.length <= 60 &&
    plan.tasks.every(
      (task) =>
        !task.subtasks?.length &&
        !task.dependsOn.length &&
        !task.dueDate &&
        !task.inputs.length &&
        !task.outputs.length &&
        task.effortMinutes === null &&
        task.priority === 'P1' &&
        task.status !== 'in_progress',
    )
  const compact = smallList && !fullBoard && !filterCount && mode === 'list'
  const periodDone = periodTasks.filter((t) => t.status === 'done').length
  const narrowed = useMemo(() => {
    const needle = searchText(query.trim())
    return periodTasks.filter(
      (t) =>
        (!goalId || t.goalId === goalId) &&
        (memberId === null ||
          (memberId === '' ? t.assigneeIds.length === 0 : t.assigneeIds.includes(memberId))) &&
        (!needle || taskText(t, lookup, tr).includes(needle)),
    )
  }, [periodTasks, goalId, memberId, query, lookup, tr])
  const totals = useMemo(() => {
    const counts = {} as Record<StatusFilter, number>
    for (const state of Object.keys(filterNames) as StatusFilter[]) {
      counts[state] = narrowed.filter((t) => matches(t, lookup, state, today)).length
    }
    return counts
  }, [narrowed, lookup, today])
  const visible = compact ? plan.tasks : narrowed.filter((t) => matches(t, lookup, status, today))
  function choosePeriod(id: string) {
    setPeriodId(id)
    setNotice('')
    setShown(60)
    setAllMilestones(false)
  }
  function chooseStatus(value: StatusFilter) {
    setStatus(value)
    setNotice('')
    setShown(60)
  }
  function inspectPerson(id: string, period?: string) {
    setShowInfo(false)
    setShowLoad(false)
    clearFilters()
    choosePeriod(period ?? '')
    setMemberId(id)
    setFiltersOpen(true)
    window.scrollTo(0, 0)
  }
  function clearFilters() {
    setQuery('')
    setMemberId(null)
    setGoalId('')
    setStatus('all')
    setNotice('')
    setShown(60)
  }
  const selected =
    dialog && dialog.kind !== 'create' ? plan.tasks.find((t) => t.id === dialog.id) : undefined
  const milestones = entire
    ? plan.milestones
    : plan.milestones.filter((m) => m.periodId === period.id)
  const selectedMilestone = plan.milestones.find((m) => m.id === milestoneId)
  async function save(next: ProjectPlan, change?: Change) {
    if (pending) return tr('Đang lưu thay đổi…')
    setUnlockedId('')
    const updated = withNextOccurrence(plan, next)
    const error =
      updated.tasks.length > 2000 && updated.tasks.length > next.tasks.length
        ? tr('Đã đủ 2.000 việc. Tắt lặp lại cho việc này hoặc dành chỗ cho lần kế tiếp.')
        : await onUpdate(updated, change)
    if (error) {
      setNotice(error)
      setMessage(error)
      return error
    }
    setDeleted(null)
    return null
  }
  async function undoDelete() {
    if (!deleted || pending || !editable) return
    const restored = restoreDeleted(plan, deleted.task, deleted.index)
    if (!restored) {
      setNotice('Không thể khôi phục việc này vì dự án đã thay đổi.')
      return
    }
    if (!(await save(restored))) {
      clearFilters()
      if (!entire) setPeriodId(deleted.task.periodId)
      setNotice(taskNotice('Đã khôi phục “{0}”.', deleted.task))
    }
  }
  async function setProgress(task: PlanTask, subtaskId: string, value: number) {
    setFailedPart(null)
    const problem = restricted(task) ?? cardAction(task, lookup, tr)
    if (problem) {
      setMessage(problem)
      return
    }
    let changed: PlanTask
    try {
      changed = advance(task, subtaskId, value)
    } catch {
      setMessage(tr('Hãy hoàn tất bước trước hoặc đặt lại tiến độ của các bước sau.'))
      return
    }
    if (changed === task) return
    setMessage('')
    const error = await save(replaceTask(plan, changed), { taskId: task.id, subtaskId, value })
    if (error) {
      if (error === UNCONFIRMED || error === STORAGE_ERROR)
        setFailedPart({ task, id: subtaskId, value })
      return
    }
    const next =
      changed.status === 'done'
        ? lookup.next
            .get(task.id)
            ?.find((t) =>
              t.dependsOn.every((id) => id === task.id || lookup.byId.get(id)?.status === 'done'),
            )
        : null
    if (next) setUnlockedId(next.id)
    setNotice(
      next
        ? taskNotice('Có thể bắt đầu “{0}”.', next)
        : changed.status === 'done'
          ? taskNotice('Đã xong “{0}”.', task)
          : '',
    )
  }
  async function toggle(
    task: PlanTask,
    nextStatus: TaskStatus = task.status === 'done' ? 'todo' : 'done',
  ) {
    if (task.subtasks) {
      openTask(task.id)
      return
    }
    const problem = restricted(task) ?? cardAction(task, lookup, tr)
    if (problem) {
      setNotice(problem)
      return
    }
    if (
      !(await save(
        {
          ...plan,
          tasks: plan.tasks.map((t) => (t.id === task.id ? { ...t, status: nextStatus } : t)),
        },
        { taskId: task.id, status: nextStatus },
      ))
    ) {
      const unlocked = (lookup.next.get(task.id) ?? []).filter((t) =>
        t.dependsOn.every((id) => id === task.id || lookup.byId.get(id)?.status === 'done'),
      )
      setMessage('')
      if (nextStatus === 'done' && unlocked.length) setUnlockedId(unlocked[0].id)
      setNotice(
        nextStatus === 'in_progress'
          ? taskNotice('Đã bắt đầu “{0}”.', task)
          : nextStatus === 'done'
            ? unlocked.length
              ? unlocked.length > 1
                ? taskNotice(
                    'Có thể bắt đầu “{0}” và {1} việc khác.',
                    unlocked[0],
                    unlocked.length - 1,
                  )
                : taskNotice('Có thể bắt đầu “{0}”.', unlocked[0])
              : taskNotice('Đã xong “{0}”.', task)
            : task.status === 'done'
              ? taskNotice('Đã mở lại “{0}”.', task)
              : 'Đã chuyển về chưa làm.',
      )
      setDialog(null)
    }
  }
  async function saveTask(task: PlanTask, milestoneIds: string[]) {
    const error = await save(moveTask(plan, task, milestoneIds))
    if (!error) {
      setDialog(null)
      if (!entire) setPeriodId(task.periodId)
      clearFilters()
      setMessage('')
      setShown(Math.max(60, (lookup.counts.get(task.periodId)?.count ?? 0) + 1))
      setNotice(
        taskNotice(
          reviewing
            ? 'Đã cập nhật “{0}” trong bản nháp.'
            : isSample
              ? 'Đã cập nhật “{0}” trên bảng mẫu.'
              : 'Đã lưu “{0}”.',
          task,
        ),
      )
    }
    return error
  }
  function create() {
    if (!period || !plan.goals.length) return
    const id = 'task-' + crypto.randomUUID().replaceAll('-', '')
    setDialog({
      kind: 'create',
      task: {
        id,
        title: '',
        description: '',
        periodId: period.id || current.periodId,
        goalId: goalId || plan.goals[0].id,
        priority: 'P1',
        status: 'todo',
        assigneeIds: memberId ? [memberId] : [],
        dependsOn: [],
        inputs: [],
        outputs: [],
        definitionOfDone: '',
        dueDate: null,
        effortMinutes: null,
      },
    })
  }
  async function remove() {
    if (!selected) return
    if (
      plan.tasks.some((t) => t.dependsOn.includes(selected.id)) ||
      plan.milestones.some((m) => m.taskIds.includes(selected.id))
    ) {
      setDeleteError('Việc khác hoặc mốc bàn giao vẫn cần việc này. Gỡ liên kết trước khi xóa.')
      return
    }
    const error = await save({ ...plan, tasks: plan.tasks.filter((t) => t.id !== selected.id) })
    if (error) setDeleteError(error)
    else {
      setDialog(null)
      if (plan.tasks.length === 1) {
        clearFilters()
        setMode('list')
      }
      setDeleted({ task: selected, index: plan.tasks.findIndex((t) => t.id === selected.id) })
      setNotice('Đã xóa công việc.')
    }
  }
  function close() {
    if (pending) return
    setFailedPart(null)
    setTrail([])
    setDialog(null)
    setDeleteError('')
    setMessage('')
  }
  function openTask(id: string) {
    setTrail((history) => (selected ? [...history, selected.id].slice(-40) : []))
    setMessage('')
    logView('task')
    setDialog({ kind: 'detail', id })
  }
  useImperativeHandle(ref, () => ({
    inspect(id) {
      if (reviewing && lookup.byId.has(id) && !dialog) openTask(id)
    },
  }))
  if (editingProject && editable)
    return (
      <ProjectEditor
        plan={plan}
        onCancel={() => setEditingProject(false)}
        onSave={async (next) => {
          const problem = await onUpdate(next)
          if (!problem) {
            setEditingProject(false)
            if (periodId && !next.periods.some((p) => p.id === periodId))
              setPeriodId(next.periods[0].id)
            clearFilters()
            setNotice('Đã lưu thông tin dự án.')
          }
          return problem
        }}
      />
    )
  return (
    <div
      className="tracker-board"
      data-simple={compact || undefined}
      data-board-theme={activeTheme}
    >
      <header className="pt-project-head">
        <div>
          <h1>
            {plan.project.name}
            {isSample && <span className="visually-hidden"> {tr('· Bản mẫu')}</span>}
          </h1>
          {plan.project.objective !== plan.project.name && (
            <p title={plan.project.objective}>{plan.project.objective}</p>
          )}
        </div>
        <div className="pt-project-tools">
          {!blank && (
            <button
              className="pt-quiet pt-info pa-open"
              type="button"
              disabled={pending}
              title={tr('Điều chỉnh kế hoạch')}
              aria-label={tr('AI và công cụ')}
              aria-haspopup="dialog"
              onClick={() =>
                session({
                  mode: 'replan',
                  scope: visible
                    .filter((t) => t.status !== 'done')
                    .slice(0, 100)
                    .map((t) => t.id),
                })
              }
            >
              <WandSparkles size={16} />
              <span>{tr('AI và công cụ')}</span>
            </button>
          )}
          <button
            type="button"
            className="pt-quiet pt-info"
            aria-haspopup="dialog"
            onClick={() => setShowInfo(true)}
            aria-label={tr('Thông tin dự án')}
          >
            <Info size={16} />
            <span>{tr('Thông tin dự án')}</span>
          </button>
          {!blank && editable && (
            <button
              type="button"
              disabled={pending}
              className="primary-action pt-add"
              aria-label={tr('Thêm công việc')}
              aria-haspopup="dialog"
              onClick={create}
            >
              <Plus size={17} />
              <span>{tr('Thêm công việc')}</span>
            </button>
          )}
        </div>
      </header>
      {patch && !assistant && (
        <div className="pa-banner">
          <strong>{tr('Agent vừa gửi một bản nháp.')}</strong>
          <button
            className="pt-ghost"
            type="button"
            onClick={() => session({ scope: patch.scope, mode: 'replan', patch })}
          >
            {tr('Xem thay đổi')}
          </button>
          <button type="button" className="pt-quiet" onClick={dismissPatch}>
            {tr('Đóng')}
          </button>
        </div>
      )}
      <div className="pt-desk control-panel">
        {!compact && (
          <BoardFilters
            plan={plan}
            tasks={periodTasks}
            goal={goalId}
            member={memberId}
            opened={filtersOpen}
            setOpened={setFiltersOpen}
            setGoal={(id) => {
              setGoalId(id)
              setShown(60)
            }}
            setMember={(id) => {
              setMemberId(id)
              setShown(60)
            }}
            person={person}
            overload={
              exceeded
                ? tr('{0} quá tải · {1}', exceeded.person.name, exceeded.period.label)
                : undefined
            }
            showLoad={() => {
              logView('workload')
              setShowLoad(true)
            }}
          />
        )}
        <section
          className="pt-work"
          aria-label={compact ? tr('Công việc') : tr('Công việc theo kỳ')}
        >
          {smallList && (
            <div className="pg-board-toggle" data-compact={compact}>
              {!compact && (
                <span className="pg-single-period">
                  <CalendarRange size={16} />
                  <span>
                    <strong>{period.label}</strong>
                    {periodLabel(plan.project.startDate, plan.project.endDate, tr.language)}
                  </span>
                </span>
              )}
              {compact && <ProgressDial done={periodDone} total={periodTasks.length} />}
              {compact && (
                <div>
                  <h2 aria-live="polite">
                    {tr('{0}/{1} việc đã xong', periodDone, periodTasks.length)}
                  </h2>
                  <p>{tr('Tích vào ô để đánh dấu xong. Bấm tên việc để xem chi tiết.')}</p>
                </div>
              )}
              <button
                className="pt-quiet"
                onClick={() => {
                  if (!compact) {
                    clearFilters()
                    chooseMode('list')
                  }
                  setFullBoard(compact)
                }}
              >
                {compact ? <Columns2 size={16} /> : <List size={16} />}
                {compact ? tr('Bảng đầy đủ') : tr('Danh sách gọn')}
              </button>
            </div>
          )}
          {!smallList && !(isSample && undatedSample && plan.periods.length === 1) && (
            <PeriodStrip
              key={period.id}
              plan={plan}
              lookup={lookup}
              period={period}
              currentId={isSample ? plan.periods[0].id : current.periodId}
              todayId={!isSample && !current.outside ? current.periodId : undefined}
              choose={choosePeriod}
            />
          )}
          {!blank && !compact && (
            <>
              <div className="pt-board-actions">
                <div className="pt-task-title">
                  <h2>{period.label}</h2>
                  <div className="pt-compact-progress">
                    <span> {tr('{0}/{1} việc đã xong', periodDone, periodTasks.length)} </span>
                    <ProgressLine
                      done={periodDone}
                      total={periodTasks.length}
                      label={entire ? tr('Tiến độ mọi kỳ') : tr('Tiến độ kỳ')}
                    />
                  </div>
                  <span className="pt-total-count" aria-live="polite">
                    {filterCount ? visible.length + ' / ' : ''}{' '}
                    {tr('{0} việc', periodTasks.length)}{' '}
                  </span>
                </div>
                <div className="pt-task-tools">
                  <label className="pt-search">
                    <Search size={16} />
                    <span className="visually-hidden">{tr('Tìm công việc')}</span>
                    <input
                      type="search"
                      value={query}
                      placeholder={tr('Tìm công việc')}
                      onChange={(e) => {
                        setQuery(e.target.value)
                        setShown(60)
                      }}
                    />
                  </label>
                  <div className="pt-layout" role="group" aria-label={tr('Cách xem')}>
                    <button
                      type="button"
                      aria-label={tr('Danh sách')}
                      title={tr('Danh sách')}
                      aria-pressed={mode === 'list'}
                      onClick={() => chooseMode('list')}
                    >
                      <List size={17} />
                    </button>
                    <button
                      type="button"
                      aria-label={tr('Đầu vào và đầu ra')}
                      title={tr('Đầu vào và đầu ra')}
                      aria-pressed={mode === 'io'}
                      onClick={() => chooseMode('io')}
                    >
                      <Columns2 size={17} />
                    </button>
                    <button
                      type="button"
                      aria-label={tr('Sơ đồ phụ thuộc')}
                      title={tr('Sơ đồ phụ thuộc')}
                      aria-pressed={mode === 'map'}
                      onClick={() => chooseMode('map')}
                    >
                      <Workflow size={17} />
                    </button>
                    <button
                      type="button"
                      aria-label={tr('Biểu đồ Gantt')}
                      title={tr('Biểu đồ Gantt')}
                      aria-pressed={mode === 'gantt'}
                      onClick={() => chooseMode('gantt')}
                    >
                      <ChartGantt size={18} />
                    </button>
                  </div>
                </div>
              </div>
              <div className="pt-status-tabs">
                {(['all', 'in_progress', 'ready', 'blocked', 'done'] as const).map((key) => (
                  <button
                    type="button"
                    key={key}
                    aria-pressed={status === key}
                    onClick={() => chooseStatus(key)}
                  >
                    {tr.message(filterNames[key])}
                    <span>{totals[key]}</span>
                  </button>
                ))}
                <label className="pt-status-select" title={tr('Lọc trạng thái')}>
                  <ListFilter size={15} />
                  <span className="pt-status-label" aria-hidden="true">
                    {tr('Lọc')}
                  </span>
                  <span className="visually-hidden">{tr('Lọc theo trạng thái')}</span>
                  <span className="pt-status-value" aria-hidden="true">
                    {tr.message(filterNames[status])} <span>({totals[status]})</span>
                  </span>
                  <select
                    value={status}
                    onChange={(e) => chooseStatus(e.target.value as StatusFilter)}
                  >
                    {Object.entries(filterNames).map(([key, label]) => (
                      <option key={key} value={key}>
                        {tr.message(label)} ({totals[key as StatusFilter]})
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={14} />
                </label>
              </div>
              {filterCount > 0 && (
                <div className="pt-filter-summary">
                  {(status === 'late' || status === 'todo') && (
                    <button type="button" onClick={() => chooseStatus('all')}>
                      {tr.message(filterNames[status])}
                      <X size={13} />
                    </button>
                  )}
                  {goalId && (
                    <button onClick={() => setGoalId('')}>
                      {lookup.goals.get(goalId)?.name}
                      <X size={13} />
                    </button>
                  )}
                  {memberId !== null && (
                    <button onClick={() => setMemberId(null)}>
                      {memberId ? lookup.people.get(memberId)?.name : tr('Chưa phân công')}
                      <X size={13} />
                    </button>
                  )}
                  <span> {tr('{0} / {1} việc', visible.length, periodTasks.length)} </span>
                  <button type="button" className="text-action" onClick={clearFilters}>
                    {tr('Xóa bộ lọc')}
                  </button>
                </div>
              )}
            </>
          )}
          {notice && (
            <div
              className={compact && typeof notice !== 'string' ? 'sr-only' : 'pt-board-message'}
              role="status"
            >
              <span>
                {typeof notice === 'string'
                  ? tr.message(notice)
                  : tr(notice.key, lookup.byId.get(notice.id)?.title ?? notice.title, notice.count)}
              </span>
              {deleted && editable && notice === 'Đã xóa công việc.' && (
                <button type="button" className="pt-quiet" disabled={pending} onClick={undoDelete}>
                  {tr('Hoàn tác')}
                </button>
              )}
              {unlockedId && lookup.byId.has(unlockedId) && (
                <button
                  className="pt-quiet"
                  aria-haspopup="dialog"
                  onClick={() => openTask(unlockedId)}
                >
                  {tr('Xem việc')} <ArrowUpRight size={15} />
                </button>
              )}
              {(!compact || typeof notice === 'string') && (
                <button type="button" aria-label={tr('Ẩn thông báo')} onClick={() => setNotice('')}>
                  <X size={16} />
                </button>
              )}
            </div>
          )}
          {blank ? (
            <FirstTask
              theme={activeTheme}
              period={
                period.id
                  ? period.label
                  : (lookup.periods.get(current.periodId)?.label ?? plan.periods[0].label)
              }
              assignment={memberId ? lookup.people.get(memberId)?.name : undefined}
              reviewing={!!reviewing}
              pending={!!pending}
              create={editable ? create : undefined}
            />
          ) : visible.length > 0 ? (
            mode === 'gantt' ? (
              <Gantt
                key={'timeline-' + period.id}
                plan={plan}
                pending={pending}
                commit={
                  editable
                    ? async (task) => {
                        const problem = await save(replaceTask(plan, task))
                        if (!problem) setNotice(taskNotice('Đã lưu “{0}”.', task))
                        return problem
                      }
                    : undefined
                }
                tasks={visible.slice(0, shown)}
                period={period}
                today={today}
                open={openTask}
                milestone={(id) => {
                  logView('milestone')
                  setMilestoneId(id)
                }}
              />
            ) : mode === 'map' ? (
              <Dependencies
                key={JSON.stringify([period.id, goalId, memberId, status, query])}
                tasks={visible.slice(0, shown)}
                lookup={lookup}
                open={openTask}
              />
            ) : (
              <div className="pt-rows">
                <div className="pt-row-labels" aria-hidden="true">
                  <span>{tr('Công việc')}</span>
                  <span>{tr('Trạng thái')}</span>
                  <span className="pt-wide">{tr('Ưu tiên')}</span>
                  <span className="pt-wide">{tr('Ước lượng')}</span>
                  <span>{tr('Phụ trách')}</span>
                  <span>{tr('Hạn')}</span>
                </div>
                {visible.slice(0, shown).map((t) => (
                  <TaskRow
                    key={t.id}
                    task={t}
                    lookup={lookup}
                    showPeriod={entire}
                    restricted={restricted(t)}
                    onOpen={openTask}
                    onToggle={() => toggle(t)}
                    expanded={mode === 'io'}
                    today={today}
                  />
                ))}
              </div>
            )
          ) : (
            <div className="pt-empty">
              <ListChecks size={26} />
              <strong>
                {filterCount ? tr('Không tìm thấy việc phù hợp.') : tr('Kỳ này chưa có công việc.')}
              </strong>
              {filterCount > 0 && !entire && periodTasks.length < plan.tasks.length && (
                <button type="button" className="pt-quiet" onClick={() => choosePeriod('')}>
                  {tr('Tìm trong mọi kỳ')} <ArrowRight size={14} />
                </button>
              )}
              {!filterCount && editable && (
                <button
                  type="button"
                  disabled={pending}
                  className="pt-quiet"
                  aria-haspopup="dialog"
                  onClick={create}
                >
                  <Plus size={15} />
                  {tr('Thêm việc vào kỳ này')}
                </button>
              )}
            </div>
          )}
          {visible.length > shown && (
            <button
              type="button"
              className="pt-quiet pt-load-more"
              onClick={() => setShown((n) => n + 60)}
            >
              {' '}
              {tr('Xem thêm {0} việc', Math.min(60, visible.length - shown))}{' '}
            </button>
          )}
          {milestones.length > 0 && (
            <section className="pt-deadlines">
              <div className="pt-section-title">
                <Flag size={14} />
                {tr('Mốc bàn giao')}
              </div>
              <div>
                {milestones.slice(0, allMilestones ? undefined : 3).map((m) => {
                  const count = m.taskIds.filter(
                    (id) => lookup.byId.get(id)?.status === 'done',
                  ).length
                  return (
                    <button
                      type="button"
                      key={m.id}
                      className="pt-deadline"
                      aria-haspopup="dialog"
                      onClick={() => {
                        logView('milestone')
                        setMilestoneId(m.id)
                      }}
                    >
                      {m.dueDate && <span>{timeLabel(m.dueDate, tr.language, false)}</span>}
                      <strong>{m.name}</strong>
                      {m.taskIds.length > 0 && (
                        <small>
                          {count === m.taskIds.length
                            ? tr('Đủ điều kiện duyệt')
                            : tr('{0}/{1} đã xong', count, m.taskIds.length)}
                        </small>
                      )}
                      <ChevronRight size={16} />
                    </button>
                  )
                })}
              </div>
              {milestones.length > 3 && (
                <button
                  className="pt-quiet"
                  type="button"
                  onClick={() => setAllMilestones(!allMilestones)}
                >
                  {allMilestones ? tr('Thu gọn') : tr('Xem thêm {0} mốc', milestones.length - 3)}
                </button>
              )}
            </section>
          )}
        </section>
      </div>
      {assistant && (
        <BoardAssist
          initial={assistant}
          plan={plan}
          pending={pending}
          editable={editable}
          close={() => session(undefined)}
          logTemplate={!isSample && !reviewing && !sampleBoard(plan)}
          apply={async (next, mode, kind) => {
            if (!editable) return tr('Bạn có quyền xem.')
            const error = await save(next)
            if (!error) {
              if (assistant.patch) dismissPatch?.()
              setNotice('Đã áp dụng thay đổi.')
              if (
                process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1' &&
                !isSample &&
                !reviewing &&
                !sampleBoard(plan)
              ) {
                if (mode === 'workflow') measure('template_action', kind ?? 'workflow')
                else measure('planning_action', mode)
              }
            }
            return error
          }}
        />
      )}
      {showLoad && (
        <BoardDialog sheet title={tr('Phân bổ thời gian')} onClose={() => setShowLoad(false)}>
          <SheetHeader name={tr('Phân bổ thời gian')} close={() => setShowLoad(false)} />
          <Workload load={load} open={inspectPerson} />
          <footer className="pt-sheet-foot">
            <button
              disabled={pending}
              type="button"
              className="pt-quiet"
              onClick={() => {
                setShowLoad(false)
                session({
                  mode: 'assign',
                  scope: visible
                    .filter((t) => t.status !== 'done')
                    .slice(0, 100)
                    .map((t) => t.id),
                })
              }}
            >
              <WandSparkles size={15} />
              {tr('Thử phân công')}
            </button>
          </footer>
        </BoardDialog>
      )}
      {showInfo && (
        <ProjectInfo
          tools={tools}
          plan={plan}
          load={load}
          person={inspectPerson}
          close={() => setShowInfo(false)}
          pending={pending}
          edit={
            !reviewing && editable
              ? () => {
                  setShowInfo(false)
                  setEditingProject(true)
                }
              : undefined
          }
        />
      )}
      {selectedMilestone && (
        <MilestoneInfo
          item={selectedMilestone}
          lookup={lookup}
          close={() => setMilestoneId(null)}
          open={(id) => {
            setMilestoneId(null)
            openTask(id)
          }}
        />
      )}
      {dialog?.kind === 'create' && (
        <TaskEditor
          key={dialog.task.id}
          task={dialog.task}
          plan={plan}
          onClose={close}
          onSave={saveTask}
        />
      )}
      {selected && dialog?.kind === 'edit' && (
        <TaskEditor
          key={selected.id}
          task={selected}
          plan={plan}
          onClose={close}
          onSave={saveTask}
        />
      )}
      {selected && dialog?.kind === 'delete' && (
        <BoardDialog title={tr('Xóa công việc')} onClose={close}>
          <div className="pt-modal-head">
            <h2>{tr('Xóa công việc?')}</h2>
          </div>
          <p className="pt-confirm-title">{selected.title}</p>
          <p className="pt-hint">
            {sharedProject
              ? tr('Bạn có thể hoàn tác để lấy lại việc này. Các bình luận sẽ bị xóa vĩnh viễn.')
              : tr('Bạn có thể hoàn tác ngay sau khi xóa để lấy lại việc này.')}
          </p>
          {deleteError && (
            <p className="form-error" role="alert">
              {tr.message(deleteError)}
            </p>
          )}
          <div className="pt-actions">
            <button className="pt-quiet" type="button" disabled={pending} onClick={close}>
              {tr('Hủy')}
            </button>
            <button
              type="button"
              className="primary-action pt-delete"
              disabled={pending}
              onClick={remove}
            >
              {tr('Xóa')}
            </button>
          </div>
        </BoardDialog>
      )}
      {selected && dialog?.kind === 'detail' && (
        <Inspector
          assist={() => {
            close()
            session({ mode: 'replan', scope: [selected.id] })
          }}
          sharedProject={sharedProject}
          key={selected.id}
          item={selected}
          lookup={lookup}
          editable={editable}
          pending={pending}
          restriction={restricted(selected)}
          message={tr.message(message)}
          retry={
            message && failedPart?.task === selected
              ? () => void setProgress(selected, failedPart.id, failedPart.value)
              : undefined
          }
          close={close}
          edit={() => setDialog({ kind: 'edit', id: selected.id })}
          remove={() => setDialog({ kind: 'delete', id: selected.id })}
          open={openTask}
          previous={lookup.byId.get(trail.at(-1) ?? '')}
          back={() => {
            const id = trail.at(-1)
            if (id) {
              setTrail(trail.slice(0, -1))
              setDialog({ kind: 'detail', id })
              setMessage('')
            }
          }}
          status={(value) => void toggle(selected, value)}
          onProgress={(id, value) => void setProgress(selected, id, value)}
        />
      )}
    </div>
  )
}
