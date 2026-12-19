'use client'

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
import { cardAction, indexPlan, moveTask, searchText, timeLabel } from './board-logic'
import { periodForDate, todayInZone } from '@/lib/schedule'

import {
  ArrowRight,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  Columns2,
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
import { ProgressLine } from '../Progress'
import PeriodStrip from './PeriodStrip'
import BoardFilters from './BoardFilters'
import Dependencies from './Dependencies'
import Inspector from './Inspector'
import ProjectInfo, { MilestoneInfo, SheetHeader } from './ProjectInfo'
import TaskRow from './TaskRow'
import FirstTask from './FirstTask'

type DialogState =
  | { kind: 'detail' | 'edit' | 'delete'; id: string }
  | { kind: 'create'; task: PlanTask }
  | null

export type ReviewBoard = { inspect: (id: string) => void }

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
}: {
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
  const editable = role === 'owner' || role === 'editor'
  function restricted(task: PlanTask) {
    if (pending) return 'Đang lưu thay đổi…'
    if (editable || (role === 'contributor' && person && task.assigneeIds.includes(person)))
      return null
    return role === 'viewer' ? 'Bạn có quyền xem.' : 'Bạn chỉ cập nhật được việc đã giao cho mình.'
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
  const [showInfo, setShowInfo] = useState(false)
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
  const [mode, setMode] = useState<'list' | 'io' | 'map'>('list')
  const [showLoad, setShowLoad] = useState(false)
  const [unlockedId, setUnlockedId] = useState('')
  const [allMilestones, setAllMilestones] = useState(false)
  const today = todayInZone(plan.project.timeZone)
  const [query, setQuery] = useState('')
  const [dialog, setDialog] = useState<DialogState>(
    firstTask ? { kind: 'detail', id: firstTask.id } : null,
  )
  const [milestoneId, setMilestoneId] = useState<string | null>(null)
  const [notice, setNotice] = useState('')
  const [deleteError, setDeleteError] = useState('')
  const entire = periodId === '' && plan.periods.length > 1
  const period = entire
    ? {
        id: '',
        label: 'Tất cả các kỳ',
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
  const periodDone = periodTasks.filter((t) => t.status === 'done').length
  const narrowed = useMemo(() => {
    const needle = searchText(query.trim())
    return periodTasks.filter(
      (t) =>
        (!goalId || t.goalId === goalId) &&
        (memberId === null ||
          (memberId === '' ? t.assigneeIds.length === 0 : t.assigneeIds.includes(memberId))) &&
        (!needle || taskText(t, lookup).includes(needle)),
    )
  }, [periodTasks, goalId, memberId, query, lookup])
  const totals = useMemo(() => {
    const counts = {} as Record<StatusFilter, number>
    for (const state of Object.keys(filterNames) as StatusFilter[]) {
      counts[state] = narrowed.filter((t) => matches(t, lookup, state, today)).length
    }
    return counts
  }, [narrowed, lookup, today])
  const visible = narrowed.filter((t) => matches(t, lookup, status, today))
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
    if (pending) return 'Đang lưu thay đổi…'
    setUnlockedId('')
    const error = await onUpdate(next, change)
    if (error) {
      setNotice(error)
      setMessage(error)
      return error
    }
    return null
  }
  async function setProgress(task: PlanTask, subtaskId: string, value: number) {
    setFailedPart(null)
    const problem = restricted(task) ?? cardAction(task, lookup)
    if (problem) {
      setMessage(problem)
      return
    }
    const changed = advance(task, subtaskId, value)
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
        ? 'Có thể bắt đầu “' + next.title + '”.'
        : changed.status === 'done'
          ? 'Đã xong “' + task.title + '”.'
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
    const problem = restricted(task) ?? cardAction(task, lookup)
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
          ? 'Đã bắt đầu “' + task.title + '”.'
          : nextStatus === 'done'
            ? unlocked.length
              ? 'Có thể bắt đầu “' +
                unlocked[0].title +
                '”' +
                (unlocked.length > 1 ? ' và ' + (unlocked.length - 1) + ' việc khác.' : '.')
              : 'Đã xong “' + task.title + '”.'
            : task.status === 'done'
              ? 'Đã mở lại “' + task.title + '”.'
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
        (reviewing
          ? 'Đã cập nhật bản nháp. '
          : isSample
            ? 'Đã cập nhật bảng mẫu. '
            : 'Đã lưu việc. ') +
          '“' +
          task.title +
          '”',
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
    <div className="tracker-board" data-board-theme={activeTheme}>
      <header className="pt-project-head">
        <div>
          <h1>
            {plan.project.name}
            {isSample && <span className="visually-hidden"> · Bản mẫu</span>}
          </h1>
          <p title={plan.project.objective}>{plan.project.objective}</p>
        </div>
        <div className="pt-project-tools">
          <button
            type="button"
            className="pt-quiet pt-info"
            aria-haspopup="dialog"
            onClick={() => setShowInfo(true)}
            aria-label="Thông tin dự án"
          >
            <Info size={16} />
            <span>Thông tin dự án</span>
          </button>
          {!blank && editable && (
            <button
              type="button"
              disabled={pending}
              className="primary-action pt-add"
              aria-label="Thêm công việc"
              aria-haspopup="dialog"
              onClick={create}
            >
              <Plus size={17} />
              <span>Thêm công việc</span>
            </button>
          )}
        </div>
      </header>
      <div className="pt-desk control-panel">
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
            exceeded ? exceeded.person.name + ' quá tải · ' + exceeded.period.label : undefined
          }
          showLoad={() => setShowLoad(true)}
        />
        <section className="pt-work" aria-label="Công việc theo kỳ">
          <PeriodStrip
            key={period.id}
            plan={plan}
            lookup={lookup}
            period={period}
            currentId={isSample ? plan.periods[0].id : current.periodId}
            todayId={!isSample && !current.outside ? current.periodId : undefined}
            choose={choosePeriod}
          />
          {!blank && (
            <>
              <div className="pt-board-actions">
                <div className="pt-task-title">
                  <h2>{period.label}</h2>
                  <div className="pt-compact-progress">
                    <span>
                      {periodDone}/{periodTasks.length} việc đã xong
                    </span>
                    <ProgressLine
                      done={periodDone}
                      total={periodTasks.length}
                      label={entire ? 'Tiến độ mọi kỳ' : 'Tiến độ kỳ'}
                    />
                  </div>
                  <span className="pt-total-count" aria-live="polite">
                    {filterCount ? visible.length + ' / ' : ''}
                    {periodTasks.length} việc
                  </span>
                </div>
                <div className="pt-task-tools">
                  <label className="pt-search">
                    <Search size={16} />
                    <span className="visually-hidden">Tìm công việc</span>
                    <input
                      type="search"
                      value={query}
                      placeholder="Tìm công việc"
                      onChange={(e) => {
                        setQuery(e.target.value)
                        setShown(60)
                      }}
                    />
                  </label>
                  <div className="pt-layout" role="group" aria-label="Cách xem">
                    <button
                      type="button"
                      aria-label="Danh sách"
                      title="Danh sách"
                      aria-pressed={mode === 'list'}
                      onClick={() => setMode('list')}
                    >
                      <List size={17} />
                    </button>
                    <button
                      type="button"
                      aria-label="Đầu vào và đầu ra"
                      title="Đầu vào và đầu ra"
                      aria-pressed={mode === 'io'}
                      onClick={() => setMode('io')}
                    >
                      <Columns2 size={17} />
                    </button>
                    <button
                      type="button"
                      aria-label="Sơ đồ phụ thuộc"
                      title="Sơ đồ phụ thuộc"
                      aria-pressed={mode === 'map'}
                      onClick={() => setMode('map')}
                    >
                      <Workflow size={17} />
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
                    {filterNames[key]}
                    <span>{totals[key]}</span>
                  </button>
                ))}
                <label className="pt-status-select" title="Lọc trạng thái">
                  <ListFilter size={15} />
                  <span className="pt-status-label" aria-hidden="true">
                    Lọc
                  </span>
                  <span className="visually-hidden">Lọc theo trạng thái</span>
                  <span className="pt-status-value" aria-hidden="true">
                    {filterNames[status]} <span>({totals[status]})</span>
                  </span>
                  <select
                    value={status}
                    onChange={(e) => chooseStatus(e.target.value as StatusFilter)}
                  >
                    {Object.entries(filterNames).map(([key, label]) => (
                      <option key={key} value={key}>
                        {label} ({totals[key as StatusFilter]})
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
                      {filterNames[status]}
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
                      {memberId ? lookup.people.get(memberId)?.name : 'Chưa phân công'}
                      <X size={13} />
                    </button>
                  )}
                  <span>
                    {visible.length} / {periodTasks.length} việc
                  </span>
                  <button type="button" className="text-action" onClick={clearFilters}>
                    Xóa bộ lọc
                  </button>
                </div>
              )}
            </>
          )}
          {notice && (
            <div className="pt-board-message" role="status">
              <span>{notice}</span>
              {unlockedId && lookup.byId.has(unlockedId) && (
                <button
                  className="pt-quiet"
                  aria-haspopup="dialog"
                  onClick={() => openTask(unlockedId)}
                >
                  Xem việc <ArrowUpRight size={15} />
                </button>
              )}
              <button type="button" aria-label="Ẩn thông báo" onClick={() => setNotice('')}>
                <X size={16} />
              </button>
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
            mode === 'map' ? (
              <Dependencies
                key={JSON.stringify([period.id, goalId, memberId, status, query])}
                tasks={visible.slice(0, shown)}
                lookup={lookup}
                open={openTask}
              />
            ) : (
              <div className="pt-rows">
                <div className="pt-row-labels" aria-hidden="true">
                  <span>Công việc</span>
                  <span>Trạng thái</span>
                  <span className="pt-wide">Ưu tiên</span>
                  <span className="pt-wide">Ước lượng</span>
                  <span>Phụ trách</span>
                  <span>Hạn</span>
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
                {filterCount ? 'Không tìm thấy việc phù hợp.' : 'Kỳ này chưa có công việc.'}
              </strong>
              {filterCount > 0 && !entire && periodTasks.length < plan.tasks.length && (
                <button type="button" className="pt-quiet" onClick={() => choosePeriod('')}>
                  Tìm trong mọi kỳ <ArrowRight size={14} />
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
                  Thêm việc vào kỳ này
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
              Xem thêm {Math.min(60, visible.length - shown)} việc
            </button>
          )}
          {milestones.length > 0 && (
            <section className="pt-deadlines">
              <div className="pt-section-title">
                <Flag size={14} />
                Mốc bàn giao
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
                      onClick={() => setMilestoneId(m.id)}
                    >
                      {m.dueDate && <span>{timeLabel(m.dueDate).slice(0, 5)}</span>}
                      <strong>{m.name}</strong>
                      {m.taskIds.length > 0 && (
                        <small>
                          {count === m.taskIds.length
                            ? 'Đủ điều kiện duyệt'
                            : count + '/' + m.taskIds.length + ' đã xong'}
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
                  {allMilestones ? 'Thu gọn' : 'Xem thêm ' + (milestones.length - 3) + ' mốc'}
                </button>
              )}
            </section>
          )}
        </section>
      </div>
      {showLoad && (
        <BoardDialog sheet title="Phân bổ thời gian" onClose={() => setShowLoad(false)}>
          <SheetHeader name="Phân bổ thời gian" close={() => setShowLoad(false)} />
          <Workload load={load} open={inspectPerson} />
        </BoardDialog>
      )}
      {showInfo && (
        <ProjectInfo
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
        <BoardDialog title="Xóa công việc" onClose={close}>
          <div className="pt-modal-head">
            <h2>Xóa công việc?</h2>
          </div>
          <p className="pt-confirm-title">{selected.title}</p>
          <p className="pt-hint">Bạn sẽ mất cả mô tả, đầu vào và đầu ra của việc này.</p>
          {deleteError && (
            <p className="form-error" role="alert">
              {deleteError}
            </p>
          )}
          <div className="pt-actions">
            <button className="pt-quiet" type="button" disabled={pending} onClick={close}>
              Hủy
            </button>
            <button
              type="button"
              className="primary-action pt-delete"
              disabled={pending}
              onClick={remove}
            >
              Xóa
            </button>
          </div>
        </BoardDialog>
      )}
      {selected && dialog?.kind === 'detail' && (
        <Inspector
          key={selected.id}
          item={selected}
          lookup={lookup}
          editable={editable}
          pending={pending}
          restriction={restricted(selected)}
          message={message}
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
