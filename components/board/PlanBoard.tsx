'use client'

import { draftStorage } from '@/lib/browser-storage'
import {progressUnits} from '@/lib/subtasks'
import { useLanguage } from '@/components/Language'
import { useDisplay } from '../Display'
import { Settings2 } from 'lucide-react'
import { ProjectSettings, ProjectCopyPanel, type BoardActions } from '../SettingsPanels'
import { available, visibleColumns, type View } from '@/lib/display'
import Eisenhower from './Eisenhower'
import ViewChooser, { type BoardLayout } from './ViewChooser'
import type { Message } from '@/lib/i18n'
import { example as sampleBoard, measure } from '@/lib/hosted/usage'
import { UNCONFIRMED, type Role, type Change } from '@/lib/cloud/client'
import { STORAGE_ERROR } from '@/lib/library'
import {
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type Ref, type RefObject,
  type SyntheticEvent,
} from 'react'
import type { ProjectPlan, PlanTask, TaskStatus } from '@/lib/types'
import type { ThemeId } from '@/lib/themes'
import BoardDialog from './BoardDialog'
import FocusPanel from './FocusPanel'
import { PageTurn } from './PageTurn'
import { atAnchor,readingPages } from '@/lib/reading-pages'
import ProjectEditor, { type EditProject, type ProjectTarget } from '../setup/ProjectEditor'
import { useBeforeLeave } from '../Navigation'
import { photoActivity } from '@/lib/sample-plan'
import { recordTasks, type TaskEvent } from '@/lib/task-history'
import { applyDates } from '@/lib/ripple'
import { counterForecasts, taskPace, type PaceTrial } from '@/lib/pace'
import { extendSchedule } from '@/lib/task-dates'
import { appendTasks, newTask, readTasks } from '@/lib/quick-plan'
import { draftKey, readCapture, writeCapture, type CaptureNote } from '@/lib/capture-draft'
import QuickEntry, { emptyNote } from './QuickEntry'
import { advance, replaceTask } from '@/lib/subtasks'
import TaskEditor from './TaskEditor'
import { assessWorkload } from '@/lib/workload'
import { cardAction, indexPlan, moveTask, searchText, timeLabel, periodLabel } from './board-logic'
import { periodForDate, todayInZone } from '@/lib/schedule'

import {
  ArrowRight,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  CalendarRange,
  WandSparkles,
  Users,
  Flag,
  Pencil,
  List,
  ListChecks,
  ListFilter,
  Plus,
  Search,
  X,
} from 'lucide-react'
import { taskState, byAction, filterNames, matches, orderTasks, taskText, type StatusFilter, type TaskOrder } from './view'
import { ActiveOrder, OrderMenu, TaskColumns, visibleFields } from './TaskOrder'
import { download as saveDownload } from '../Files'
import { calendarFile, restoreDeleted, withNextOccurrence } from '@/lib/planner-tools'
import { ProgressDial, ProgressLine } from '../Progress'
import PeriodStrip from './PeriodStrip'
import Gantt from './Gantt'
import GanttDates, { type EditSpan } from './GanttDates'
import { keepSamplePlace, samplePlace, type SamplePlace, scheduleTrial, type sampleDays } from '@/lib/practice'
import { dayNumber, timeline } from '@/lib/timeline'
import BoardFilters from './BoardFilters'
import Dependencies from './Dependencies'
import BoardAssist, { type Session } from '../planning/BoardAssist'
import type { Proposal } from '@/lib/changes'
import Inspector from './Inspector'
import ProjectInfo, { MilestoneInfo, type OverviewTab } from './ProjectInfo'
import { countHint, reviewDecision } from '@/lib/task-presets'
import { matchesProgress, progressQuery } from '@/lib/find-actions'
import TaskRow, { statusIcons, type EditField } from './TaskRow'
import ActionFinder from './ActionFinder'
import FirstTask from './FirstTask'

type DialogState =
  | { kind: 'detail' | 'edit' | 'delete'; id: string; field?: EditField; fromInspector?: boolean; countPartId?: string; offerCalendar?: boolean }
  | { kind: 'create'; task: PlanTask; fromNote?: boolean }
  | null

export type ReviewBoard = { inspect: (id: string) => void }

// The demo can change language while this notice is visible. Look up the
// current title by ID and keep the original as a fallback for deleted tasks.
function taskNotice(key: Message, { id, title }: PlanTask, count?: number, offerCalendar = false) {
  return { key, id, title, count, offerCalendar }
}

// Direct links to specific views of the sample never alter saved board settings.
export type DemoView =
  | 'workflow'
  | 'assign'
  | 'deadline'
  | 'assist'
  | 'eisenhower'
  | 'gantt'
  | 'map'
  | 'io'
  | 'workload'
  | 'overview'
  | 'milestone'
  | 'details'

// Use the same breakpoint as the two-column phone toolbar in desk.css.
// Subscribe to the boundary, not every resize while the keyboard is open.
const phoneBoard = '(max-width: 655px)'
function subscribeToBoardWidth(change: () => void) {
  const size = window.matchMedia(phoneBoard)
  size.addEventListener('change', change)
  return () => size.removeEventListener('change', change)
}
const isPhoneBoard = () => window.matchMedia(phoneBoard).matches
const desktopBoard = () => false

export default function PlanBoard({
  ref,
  plan,
  onUpdate: commit,
  history,
  isSample,
  reviewing,
  activeTheme,
  role,
  person,
  pending,
  initialTaskId,
  initialPeriodId,
  initialView: requestedView,
  samplePositionRef,
  sampleShift,
  patch,
  dismissPatch,
  tools,
  sharedProject,
  projectActions,
  finder,
  draftAccount,
  undatedSample = false,
  sampleTimeline = false,
}: {
  tools?: { id: string; create: import('../PlannerTools').NewCopy }
  sharedProject?: string
  projectActions?: BoardActions
  finder?: import('@/lib/action-suggestions').FinderAccess
  draftAccount?: string
  undatedSample?: boolean
  sampleTimeline?: boolean
  initialView?: DemoView
  samplePositionRef?: RefObject<SamplePlace | undefined>
  sampleShift?: typeof sampleDays[number]
  patch?: Proposal
  dismissPatch?: () => void
  ref?: Ref<ReviewBoard>
  initialPeriodId?: string
  initialTaskId?: string
  role: Role
  person: string | null
  pending: boolean
  plan: ProjectPlan
  history?: TaskEvent[]
  onUpdate: (next: ProjectPlan, change?: Change) => Promise<string | null>
  isSample: boolean
  reviewing: boolean
  activeTheme: ThemeId
}) {
  const tr = useLanguage()
  const editable = role === 'owner' || role === 'editor'
  const [illustration] = useState(() =>
    isSample && sampleTimeline ? photoActivity(plan, initialTaskId === 'chuthich') : null,
  )
  const [sessionLog, setSessionLog] = useState<TaskEvent[]>(() => illustration?.events ?? [])
  async function onUpdate(next: ProjectPlan, change?: Change) {
    const issue = await commit(next, change)
    if (!issue && !history && !reviewing) {
      setSessionLog(recordTasks(plan, next, sessionLog, illustration?.now()))
    }
    return issue
  }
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
  const sampleId = isSample && !sampleTimeline && !reviewing && !sharedProject ? tools?.id : undefined
  const [returnTo] = useState(() =>
    sampleId && !initialTaskId && initialPeriodId===undefined && !requestedView
      ? samplePlace(sampleId,plan) : undefined,
  )
  const initialView=requestedView??returnTo?.view
  const firstTask = initialTaskId ? lookup.byId.get(initialTaskId) : undefined
  const captureKey =
    editable && tools && !reviewing && !isSample && (!sharedProject || draftAccount)
      ? draftKey(tools.id, draftAccount)
      : null
  const [recovered] = useState(() => readCapture(captureKey, plan))
  const restorePlace = !firstTask && !initialPeriodId ? recovered?.place : undefined
  const [periodId, setPeriodId] = useState(
    firstTask?.periodId ??
      initialPeriodId ??
      returnTo?.periodId ??
      (restorePlace?.periodId || undefined) ??
      (reviewing && plan.periods.length > 1 && plan.tasks.length
        ? ''
        : isSample
          ? plan.periods[0].id
          : current.periodId),
  )
  const phone = useSyncExternalStore(subscribeToBoardWidth, isPhoneBoard, desktopBoard)
  const [refining, setRefining] = useState(false)
  const refineId = useId()
  const refineButton = useRef<HTMLButtonElement>(null)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const { settings } = useDisplay()
  const [settingsOpen, showSettings] = useState(false)
  const [copyOpen, showCopy] = useState(false)
  const boardActions =
    projectActions && tools
      ? { ...projectActions, duplicate: () => showCopy(true) }
      : projectActions

  const [settingsRow, restoreSettingsRow] = useState<string>()
  const columns = useMemo(() => visibleColumns(settings, plan.tasks), [settings, plan.tasks])
  const [order, setOrder] = useState<TaskOrder>(null)
  if (order && !visibleFields(columns).includes(order.field)) setOrder(null)
  function sortTasks(next: TaskOrder) {
    setOrder(next)
    setShown(60)
  }
  const [editingProject, setEditingProject] = useState<ProjectTarget | null>(null)
  const panel = useRef<HTMLElement>(null)
  const needsRestore = useRef(false)
  const returnPoint = useRef<{
    button: HTMLButtonElement
    top: number
    label: string | null
    milestone?: string
  }>(null)
  // The board stays mounted while editing. Preserve a day or person selection,
  // the workload breakdown, and the place where the user opened the editor.
  function finishProjectEdit(next: ProjectPlan) {
    const point = returnPoint.current
    setEditingProject(null)
    if (!settingsOpen && point?.milestone && next.milestones.some((m) => m.id === point.milestone)) {
      setMilestoneId(point.milestone)
      return
    }
    needsRestore.current = true
  }
  useLayoutEffect(() => {
    // A full-page edit remounts Settings. Give its row focus first. Only
    // return to the original board button once the person exits Settings.
    if (editingProject || settingsOpen || pending || !needsRestore.current) return
    needsRestore.current = false
    const point = returnPoint.current
    const root = panel.current?.closest('.tracker-board')
    if (!root || !point) return
    const button = point.button.isConnected
      ? point.button
      : [...root.querySelectorAll<HTMLButtonElement>('button[aria-label]')].find(
          (b) =>
            point.label &&
            b.getAttribute('aria-label') === point.label &&
            b.getClientRects().length,
        )
    const target = button?.getClientRects().length ? button : panel.current
    if (!target) return
    target.focus({ preventScroll: true })
    const y = Math.min(Math.max(108, point.top), Math.max(108, window.innerHeight - 112))
    const offset = target.getBoundingClientRect().top - y
    if (Math.abs(offset) > 1) window.scrollBy(0, offset)
  }, [editingProject, settingsOpen, pending])
  const [note, showNote] = useState<CaptureNote>(() =>
    recovered ? { text: recovered.text, done: recovered.done } : emptyNote,
  )
  const [capture, setCapture] = useState(!!recovered)
  const [unsavedNote, flagNote] = useState(false)
  const [restored, markRestored] = useState(!!recovered)
  useBeforeLeave(() => window.confirm(tr('Bỏ những thay đổi chưa lưu?')), unsavedNote)
  useLayoutEffect(() => {
    if (!unsavedNote || !captureKey) return
    const guard = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = true
    }
    window.addEventListener('beforeunload', guard)
    return () => window.removeEventListener('beforeunload', guard)
  }, [unsavedNote, captureKey])
  const [trail, setTrail] = useState<string[]>([])
  const contentId = useId()
  const [overview, setOverview] = useState<OverviewTab | null>(
    initialView === 'details'
      ? 'details'
      : initialView === 'workload'
        ? 'workload'
        : initialView === 'overview'||(sharedProject && settings.start==='auto' && !firstTask && !initialPeriodId && !recovered && !!plan.tasks.length)
          ? 'summary'
          : null,
  )
  const [overviewPeriod, setOverviewPeriod] = useState('')
  const overviewTasks = useMemo(
    () => (overviewPeriod ? plan.tasks.filter((t) => t.periodId === overviewPeriod) : plan.tasks),
    [overviewPeriod, plan.tasks],
  )
  function focusContent() {
    requestAnimationFrame(() => {
      const el = panel.current
      if (!el) return
      el.focus({ preventScroll: true })
      const top = el.getBoundingClientRect().top
      if (top < 80 || top > window.innerHeight * 0.46) el.scrollIntoView({ block: 'start' })
    })
  }
  function returnToTasks() {
    setOverview(null)
    setFiltersOpen(false)
    focusContent()
  }
  const edit: EditProject | undefined =
    !reviewing && editable && !pending
      ? (area, id) => {
          setMilestoneId(null)
          if (settingsOpen) restoreSettingsRow(area)
          setEditingProject({ area, id })
        }
      : undefined
  function visit(tab: OverviewTab) {
    if (tab === 'workload') logView('workload')
    setFiltersOpen(false)
    if (!deleted && !unlockedId && (!message || notice !== message)) setNotice('')
    if (!overview) focusContent()
    setOverview(tab)
  }
  const [shown, setShown] = useState(60)
  const [recent, setRecent] = useState<string[]>([])
  const [message, setMessage] = useState('')
  const [dateTrial, tryDates] = useState<EditSpan|undefined>(()=>
isSample && initialView === 'gantt' && sampleShift
      ? scheduleTrial(plan, sampleShift).initial
      : undefined
  )
  const [failedPart, setFailedPart] = useState<{
    task: PlanTask
    id: string
    value: number
  } | null>(null)
  const [goalId, setGoalId] = useState(restorePlace?.goalId ?? '')
  const [memberId, setMemberId] = useState<string | null>(restorePlace?.memberId ?? null)
  const [status, setStatus] = useState<StatusFilter>('all')
  const layoutKey = tools && !sharedProject ? 'progress-tracker:layout:' + tools.id : null
  const demoView =
    initialView === 'io' ||
    initialView === 'map' ||
    initialView === 'gantt' ||
    initialView === 'eisenhower'
      ? initialView
      : undefined
  const start = demoView ?? (reviewing || isSample ? 'auto' : settings.start)
  const [layout, selectLayout] = useState(() => {
    let full = false
    try {
      full = !!layoutKey && draftStorage().getItem(layoutKey) === 'full'
    } catch {
      /* The board also works when storage is unavailable. */
    }
    return {
      start,
      full: start === 'auto' ? full : true,
      view: start === 'auto' ? ('list' as View) : start,
    }
  })
  const { view: mode, full: fullBoard } = layout
  useLayoutEffect(()=>{
    if (!sampleId && !samplePositionRef)return
    const place:SamplePlace={periodId, view:overview==='summary'?'overview':(overview??mode)}
    if (samplePositionRef) samplePositionRef.current=place
    if(sampleId)keepSamplePlace(sampleId,place)
  },[mode,overview,periodId,sampleId,samplePositionRef])
  // Reset just the view when the default changes. Keep filters, edits and drafts.
  if (layout.start !== start) {
    selectLayout({ start, full: start !== 'auto', view: start === 'auto' ? 'list' : start })
    if (note.text.trim() && !capture) setCapture(true)
  } else if (!available(settings, mode) && demoView !== mode) {
    selectLayout({ ...layout, view: 'list' })
  }
  function logView(view: View | 'workload' | 'milestone' | 'task') {
    if (
      process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1' &&
      !isSample &&
      !reviewing &&
      !sampleBoard(plan)
    )
      measure('view_changed', view)
  }
  function chooseMode(next: View) {
    if (mode !== next) logView(next)
    selectLayout({ start, full: true, view: next })
  }
  function changeLayout(next: BoardLayout) {
    const full = next !== 'compact'
    if (next === 'compact') {
      clearFilters()
      if (mode !== 'list') logView('list')
      selectLayout({ start, full: false, view: 'list' })
    } else {
      chooseMode(next)
      if (note.text.trim()) setCapture(true)
    }
    try {
      if (layoutKey && start === 'auto') {
        if (full) draftStorage().setItem(layoutKey, 'full')
        else draftStorage().removeItem(layoutKey)
      }
    } catch {
      /* A session preference is optional. */
    }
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
          // The assignment lesson starts with three named sample tasks.
          // Switching from a different tool should start with no selection.
          suggested: initialView !== 'assign',
          demo: initialView === 'deadline',
        }
      : undefined,
  )
  const [deleted, setDeleted] = useState<{ task: PlanTask; index: number } | null>(null)
  const [unlockedId, setUnlockedId] = useState('')
  const [allMilestones, setAllMilestones] = useState(false)
  const today = todayInZone(
    plan.project.timeZone,
    illustration ? new Date(illustration.now()) : undefined,
  )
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
  const exceeded = load.overloads.find((a) =>
    overview
      ? !overviewPeriod || a.period.id === overviewPeriod
      : entire || a.period.id === period.id,
  )
  const filterCount =
    Number(!!goalId) + Number(memberId !== null) + Number(status !== 'all') + Number(!!query.trim())
  const blank = plan.tasks.length === 0
  const smallList =
    !isSample &&
    !reviewing &&
    plan.periods.length === 1 &&
    plan.goals.length === 1 &&
    !plan.people.length &&
    !plan.milestones.length &&
    plan.project.name === plan.project.objective
  const compact = smallList && !fullBoard && !filterCount && mode === 'list'
  const periodDone = periodTasks.filter((t) => t.status === 'done').length
  const narrowed = useMemo(() => {
    const needle = searchText(query.trim())
    const count = progressQuery(query)
    return periodTasks.filter(
      (t) =>
        (!goalId || t.goalId === goalId) &&
        (memberId === null ||
          (memberId === '' ? t.assigneeIds.length === 0 : t.assigneeIds.includes(memberId))) &&
        (!needle || taskText(t, lookup, tr).includes(needle) || (count && matchesProgress(t, count))),
    )
  }, [periodTasks, goalId, memberId, query, lookup, tr])
  const totals = useMemo(() => {
    const counts = {} as Record<StatusFilter, number>
    for (const state of Object.keys(filterNames) as StatusFilter[]) {
      counts[state] = narrowed.filter((t) => matches(t, lookup, state, today)).length
    }
    return counts
  }, [narrowed, lookup, today])
  const filtered = useMemo(
    () => compact ? plan.tasks : narrowed.filter((t) => matches(t, lookup, status, today)),
    [compact, plan.tasks, narrowed, lookup, status, today],
  )
  // The phone timeline is chronological. Remember the list sort when switching back.
  const canSort = mode !== 'map' && !(phone && mode === 'gantt')
  const listOrder = canSort ? order : null
  const ordered = useMemo(
    () => orderTasks(filtered, lookup, listOrder, tr.language),
    [filtered, lookup, listOrder, tr.language],
  )
  // Keep the last save within the rendered page without mounting an entire
  // large project or changing its order in storage.
  const recentlyAdded = new Set(recent)
  const visible =
    !listOrder && recentlyAdded.size && (filtered.length > 60 || plan.tasks.length > 60)
      ? [
          ...filtered.filter((t) => recentlyAdded.has(t.id)),
          ...filtered.filter((t) => !recentlyAdded.has(t.id)),
        ]
      : ordered
  const forecasts = useMemo(
    () => counterForecasts(plan.tasks, history ?? sessionLog, plan.project.timeZone, today),
    [plan.tasks, plan.project.timeZone, history, sessionLog, today],
  )
  const filteredWork = editable && settings.assistant && !overview && memberId !== null
    ? visible.filter(task => task.status !== 'done').map(task => task.id)
    : []
  function tryAssignment(candidates: string[], selected: boolean) {
    session({
      mode: 'assign',
      candidates,
      scope: selected && candidates.length <= 100 ? candidates : [],
    })
  }
  const availability = useMemo(() => {
    let ready=false, blocked=false
    for (const item of plan.tasks) {
      const state = taskState(item, lookup)
      if (state === 'ready') ready=true
      if (state === 'blocked') blocked=true
      if (ready && blocked) break
    }
    return {ready, blocked}
  }, [plan.tasks, lookup])
  function setNote(next: CaptureNote) {
    showNote(next)
    markRestored(false)
    const stored = writeCapture(captureKey, {
      ...next,
      place: { periodId: period.id, goalId, memberId },
    })
    flagNote(!stored && !!next.text.trim())
  }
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
  function inspect(filters: {
    member?: string
    goal?: string
    status?: StatusFilter
    period?: string
  }) {
    returnToTasks()
    clearFilters()
    choosePeriod(filters.period ?? overviewPeriod)
    setMemberId(filters.member ?? null)
    setGoalId(filters.goal ?? '')
    setStatus(filters.status ?? 'all')
    setFiltersOpen(false)
    chooseMode('list')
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
const [mileAnchor,moveMile]=useState(0)
  const sections=readingPages(milestones,phone?3:6,()=>1)
  const landing=atAnchor(sections,Math.min(mileAnchor,milestones.length-1))
  const openMile=(id:string)=>{
    logView('milestone')
    setMilestoneId(id)
  }
  const closeMiles=()=>setAllMilestones(false)
  const selectedMilestone = plan.milestones.find((m) => m.id === milestoneId)
  function rememberButton(event: SyntheticEvent<HTMLDivElement>) {
    // Keyboard shortcuts focus the Finder trigger without clicking it.
    // Ignore events bubbling through a portal outside the board.
    const button = event.target instanceof Element ? event.target.closest('button') : null
    if (!button || !event.currentTarget.contains(button)) return
    returnPoint.current = {
      button,
      top: button.getBoundingClientRect().top,
      label: button.getAttribute('aria-label'),
      milestone: selectedMilestone?.id,
    }
  }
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
  function previewDates(task: PlanTask, trial?: PaceTrial) {
    if (!editable || reviewing || !settings.gantt || pending) return
    const slot = lookup.periods.get(task.periodId) ?? period
    const [row] = timeline(plan, [task], slot).rows
    tryDates({ task, start: row.start, end: trial ? dayNumber(trial.end) : row.end, forecast: trial })
  }
  async function saveDates(task: PlanTask, cascade?: boolean) {
    if (!editable) return tr('Bạn có quyền xem.')
    const changed = applyDates(plan, task, cascade)
    const total = changed.tasks.filter((v,i) => v !== plan.tasks[i]).length
    const problem = await save(changed)
    if (!problem) {
      setMessage('')
      setNotice(total > 1 ? tr('Đã đổi lịch {0} việc.', total) : taskNotice('Đã lưu “{0}”.', task))
    }
    return problem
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
    const error = await save(moveTask(extendSchedule(plan, task), task, milestoneIds))
    if (!error) {
      if (dialog?.kind === 'create' && dialog.fromNote) {
        setNote(emptyNote)
        setCapture(false)
      }
      const returnToTask = dialog?.kind === 'edit' && (
        dialog.fromInspector ||
        (dialog.field==='tracking' && !selected?.subtasks?.length && !!task.subtasks?.length) ||
        (dialog.field==='review' && !!task.workflow)
      )
      const countPartId = returnToTask && dialog.field === 'tracking'
        && !selected?.subtasks?.length && !task.workflow
        && task.subtasks?.length === 1 && task.subtasks[0].kind === 'slider'
        && task.subtasks[0].value === 0
        && !task.dependsOn.some(id => lookup.byId.get(id)?.status !== 'done')
        ? task.subtasks[0].id : undefined
      setDialog(returnToTask ? { kind: 'detail', id: task.id, field: countPartId ? undefined : dialog.field, countPartId } : null)
      if (!overview) {
        if (!entire && (dialog?.kind === 'create' || selected?.periodId !== task.periodId))
          setPeriodId(task.periodId)
        if (dialog?.kind === 'create') clearFilters()
      }
      setMessage('')
      setRecent([task.id])
      setNotice(
        taskNotice(
          reviewing
            ? 'Đã cập nhật “{0}” trong bản nháp.'
            : isSample
              ? 'Đã cập nhật “{0}” trên bảng mẫu.'
              : 'Đã lưu “{0}”.',
          task,
          undefined,
          dialog?.kind === 'edit' && dialog.offerCalendar === true && !!task.dueDate,
        ),
      )
    }
    return error
  }
  const placement = {
    periodId: period.id || current.periodId,
    goalId: goalId || plan.goals[0].id,
    memberId,
  }
  const entryContext = [
    !compact && lookup.periods.get(placement.periodId)?.label,
    goalId && lookup.goals.get(goalId)?.name,
    memberId && lookup.people.get(memberId)?.name,
  ]
    .filter(Boolean)
    .join(' · ')
  function add() {
    if (!editable || pending) return
    setOverview(null)
    setCapture(true)
    if (overview) {
      requestAnimationFrame(() => {
        const entry = panel.current?.querySelector<HTMLTextAreaElement>('.pg-capture textarea')
        entry?.focus({ preventScroll: true })
        entry?.scrollIntoView({ block: 'center' })
      })
      return
    }
    const field = panel.current?.querySelector<HTMLTextAreaElement>('.pg-capture textarea')
    if (field) {
      field.focus({ preventScroll: true })
      field.scrollIntoView({ block: 'nearest' })
    }
  }
  function more() {
    const parsed = readTasks(tr.language, note.text, note.done, plan.tasks.length)
    if ('message' in parsed) return parsed.message
    if (parsed.items.length > 1) return tr('Mỗi dòng một việc')
    const task = {
      ...newTask(placement),
      ...(parsed.items[0] ?? { status: note.done ? ('done' as const) : ('todo' as const) }),
    }
    setDialog({ kind: 'create', task, fromNote: true })
    return null
  }
  async function captureTasks() {
    if (!editable) return tr('Bạn có quyền xem.')
    const result = appendTasks(plan, tr.language, note.text, placement, note.done)
    if ('message' in result) return result.message
    const issue = await save(result.plan)
    if (issue) return issue
    // Keep the selected goal, person, period and any compatible status.
    // Reveal new work if an old search, view or status would hide it.
    if (query) setQuery('')
    if (result.added.some((t) => !matches(t, lookup, status, today))) setStatus('all')
    if (mode !== 'list' && mode !== 'io' && mode !== 'eisenhower') chooseMode('list')
    setMessage('')
    setRecent(result.added.slice(0, 60).map((t) => t.id))
    setNotice(
      result.added.length === 1
        ? taskNotice('Đã thêm “{0}”.', result.added[0])
        : tr('Đã thêm {0} việc.', result.added.length),
    )
    return null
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
        selectLayout({ ...layout, view: 'list' })
      }
      setDeleted({ task: selected, index: plan.tasks.findIndex((t) => t.id === selected.id) })
      setNotice('Đã xóa công việc.')
    }
  }
  function close() {
    if (pending) return
    if (dialog?.kind === 'edit' && dialog.fromInspector) {
      setDialog({ kind: 'detail', id: dialog.id, field: dialog.field })
      return
    }
    setFailedPart(null)
    setTrail([])
    setDialog(null)
    setDeleteError('')
    setMessage('')
  }
  function openTask(id: string, countPartId?: string) {
    setTrail((history) => (selected ? [...history, selected.id].slice(-40) : []))
    setMessage('')
    logView('task')
    setDialog({ kind: 'detail', id, countPartId })
  }
  useImperativeHandle(ref, () => ({
    inspect(id) {
      if (reviewing && lookup.byId.has(id) && !dialog) openTask(id)
    },
  }))
  const editor = editingProject && editable && (
    <ProjectEditor
      plan={plan}
      target={editingProject}
      fromSettings={settingsOpen}
      onCancel={() => finishProjectEdit(plan)}
      onSave={async (next) => {
        const problem = await onUpdate(next)
        if (!problem) {
          finishProjectEdit(next)
          if (!next.periods.some((p) => p.id === overviewPeriod)) setOverviewPeriod('')
          if (periodId && !next.periods.some((p) => p.id === periodId))
            setPeriodId(next.periods[0].id)
          if (goalId && !next.goals.some((g) => g.id === goalId)) setGoalId('')
          if (memberId && !next.people.some((p) => p.id === memberId)) setMemberId(null)
          setUnlockedId('')
          setNotice('Đã lưu thông tin dự án.')
        }
        return problem
      }}
    />
  )
  // One affordance per list, even if a student pasted a hundred numbered tasks.
  // It only opens the tracking editor. A checkbox still completes the whole task.
  const countable = (compact || plan.tasks.length === 1) && editable && !overview
    ? visible.slice(0, shown).find(task =>
        task.status === 'todo' && !task.workflow && !task.subtasks && countHint(task.title))
    : undefined
  const exportCalendar = tools && (plan.tasks.some(task => task.dueDate) || plan.milestones.some(m => m.dueDate))
    ? () => saveDownload(calendarFile(plan, tools.id), 'purrgress.ics')
    : undefined
  const searchField = (
    <label className="pt-search">
      <Search size={16} />
      <span className="visually-hidden">{tr('Tìm công việc')}</span>
      <input
        type="search"
        value={query}
        placeholder={phone ? tr('Tìm kiếm') : tr('Tìm công việc')}
        onChange={(e) => {
          setQuery(e.target.value)
          setShown(60)
        }}
      />
    </label>
  )
// A chart already owns a time axis. Bring period and status into the
  // view controls so the first rows are usable without scrolling past a second timeline.
  const lensBar = !phone && !blank && !compact && (reviewing || mode!=='list')
  const datesBar = (!smallList && !(isSample && undatedSample && plan.periods.length === 1) && (
    <PeriodStrip
      key={period.id}
      plan={plan}
      lookup={lookup}
      period={period}
      shortProgress={phone && !blank && !entire ? `${periodDone}/${periodTasks.length}` : undefined}
      phoneSummary={
        (phone || lensBar) && !blank
          ? entire
            ? tr('{0} việc', periodTasks.length)
            : tr('{0}/{1} đã xong', periodDone, periodTasks.length)
          : undefined
      }
      currentId={isSample ? plan.periods[0].id : current.periodId}
      todayId={!isSample && !current.outside ? current.periodId : undefined}
      choose={choosePeriod}
      edit={edit && (() => edit('schedule'))}
    />
  ))
  const statusSelector = (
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
  )
  const orderField = canSort && <OrderMenu columns={columns} order={order} change={sortTasks} />
  const calendarReady = typeof notice !== 'string' && notice.offerCalendar && exportCalendar
const announceOnly =
    ((compact && !overview) || (overview && typeof notice !== 'string' && notice.key==='Đã lưu “{0}”.')) &&
    !unlockedId && typeof notice !== 'string' && !calendarReady
  const feedback = notice && (
    <div className={announceOnly ? 'sr-only' : 'pt-board-message'} role="status">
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
      {calendarReady && (
        <button type="button" className="pt-quiet" onClick={() => { calendarReady(); setNotice('') }}>
          {tr('Tải lịch (.ics)')}
        </button>
      )}
      {unlockedId && lookup.byId.has(unlockedId) && (
        <button className="pt-quiet" aria-haspopup="dialog" onClick={() => openTask(unlockedId)}>
          {tr('Xem việc')} <ArrowUpRight size={15} />
        </button>
      )}
      {!announceOnly && (
        <button type="button" aria-label={tr('Ẩn thông báo')} onClick={() => setNotice('')}>
          <X size={16} />
        </button>
      )}
    </div>
  )
  return (
    <>
      {editor}
      <div
        hidden={!!editor}
        className={editor ? undefined : 'tracker-board'}
        onClickCapture={rememberButton}
        onFocusCapture={rememberButton}
        data-simple={compact || undefined}
        data-density={settings.density}
        data-view={mode}
        data-board-theme={activeTheme}
      >
        {settingsOpen && !editor && boardActions && (
          <ProjectSettings
            restore={settingsRow}
            plan={plan}
            edit={edit}
            actions={boardActions}
            close={() => { restoreSettingsRow(undefined); showSettings(false) }}
            overview={() => visit('summary')}
          />
        )}
        {copyOpen && tools && (
          <ProjectCopyPanel
            plan={plan}
            tools={tools}
            back={settingsOpen ? () => showCopy(false) : undefined}
            close={() => {
              showCopy(false)
              restoreSettingsRow(undefined)
              showSettings(false)
            }}
          />
        )}
<header className="pt-project-head">
          <div className="pg-name">
            <h1 title={plan.project.name}>
<span data-user-content={!isSample||undefined}>{plan.project.name}</span>
              {isSample && <span className="visually-hidden"> {tr('· Bản mẫu')}</span>}
            </h1>
            {edit && (
              <button
                type="button"
                className="pg-pen"
                aria-label={tr('Sửa dự án')}
                title={tr('Sửa dự án')}
                onClick={() => edit('overview')}
              >
                <Pencil size={15} />
              </button>
            )}
            {projectActions && (
              <button
                className="pg-settings-trigger"
                type="button"
                aria-haspopup="dialog"
                title={tr('Cài đặt dự án')}
                aria-label={tr('Cài đặt dự án')}
                onClick={() => showSettings(true)}
              >
                <Settings2 size={16} />
                <span>{tr('Cài đặt')}</span>
              </button>
            )}
          </div>
          <div className="pt-project-tools">
            {!reviewing && (
              <ActionFinder
                localId={!sharedProject ? tools?.id : undefined}
                finder={finder}
                track={process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1' && !isSample && !sampleBoard(plan)
                  ? (signal) => measure('finder_action', signal) : undefined}
                role={role}
                canUpdate={(task) => !restricted(task)}
                canExportCalendar={!!tools}
                plan={plan}
                current={overview ? overviewTasks : visible}
                active={!editor && !dialog && !assistant && !settingsOpen && !dateTrial}
                disabled={pending}
                editable={editable}
                simple={smallList}
                {...availability}
                overload={load.overloads.length>0}
                cloud={!!sharedProject}
                actions={boardActions}
                calendar={exportCalendar}
                edit={edit}
                add={add}
                switchTo={next => {returnToTasks(); changeLayout(next)}}
                overview={tab=>{setOverviewPeriod('');visit(tab)}}
                inspectReady={()=>inspect({status:'ready',period:''})}
                settings={()=>showSettings(true)}
                assist={mode=>{
                  const current = overview ? overviewTasks : visible
                  const open = current.filter(t=>t.status!=='done')
                  if (mode === 'assign') tryAssignment(open.map(t => t.id), !!filteredWork.length)
                  else session({
                    mode, scope: open.slice(0, 100).map(t => t.id),
                    candidates: filteredWork.length ? filteredWork : undefined,
                    suggested: !filteredWork.length || filteredWork.length > 100,
                  })
                }}
                task={(task, field, offerCalendar, countPartId)=>{
                  const decision = field === 'review' && reviewDecision(task)
                  if (decision) {
                    openTask(task.id, decision)
                  } else if (field==='schedule') {
                    previewDates(task)
                  } else if (field==='progress' || field==='saveFlow' || !editable) {
                    openTask(task.id, countPartId)
                  } else {
                    setMessage('')
                    setDialog({ kind: 'edit', id: task.id, field, offerCalendar })
                  }
                }}
              />
            )}
            {!blank && settings.assistant && (
              <button
                className="pt-quiet pt-info pa-open"
                type="button"
                disabled={pending}
title={tr('AI và công cụ')}
                aria-label={tr('AI và công cụ')}
                aria-haspopup="dialog"
                onClick={() =>
                  session({
                    mode: 'replan',
                    candidates: filteredWork.length ? filteredWork : undefined,
                    suggested: !filteredWork.length || filteredWork.length > 100,
                    scope: (overview ? overviewTasks : visible)
                      .filter((t) => t.status !== 'done')
                      .slice(0, 100)
                      .map((t) => t.id),
                  })
                }
              >
                <WandSparkles size={16} />
<span>AI</span>
              </button>
            )}
            {((!blank && !compact) || overview) && editable && (
              <button
                type="button"
                disabled={pending}
                className={reviewing ? 'pt-quiet pt-add' : 'primary-action pt-add'}
                aria-label={tr('Thêm công việc')}
                aria-expanded={!overview && capture}
                onClick={add}
              >
                <Plus size={17} />
<span>{lensBar?tr('Thêm'):tr('Thêm việc')}</span>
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
              report={setNotice}
              plan={plan}
              tasks={overview ? overviewTasks : periodTasks}
              goal={overview ? '' : goalId}
              member={overview ? null : memberId}
              current={overview}
              contentId={contentId}
              opened={filtersOpen}
              setOpened={setFiltersOpen}
              setGoal={(id) => {
                if (overview) return inspect({ goal: id })
                setGoalId(id)
                setShown(60)
              }}
              setMember={(id) => {
                if (overview) return inspect({ member: id ?? undefined })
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
                if (overview === 'workload') return returnToTasks()
                if (!overview) setOverviewPeriod(exceeded?.period.id ?? '')
                visit('workload')
                if (overview) focusContent()
              }}
              showInfo={() => {
                if (overview === 'summary') return returnToTasks()
                if (overview) focusContent()
                setOverviewPeriod('')
                visit('summary')
              }}
              edit={edit}
            />
          )}
          <section
            ref={panel}
            tabIndex={-1}
            id={contentId}
            className="pt-work"
            aria-label={
              overview ? tr('Tổng quan dự án') : compact ? tr('Công việc') : tr('Công việc theo kỳ')
            }
          >
            {overview && feedback}
            {overview ? (
              <ProjectInfo
assignedOnly={role === 'contributor'}
                plan={plan}
                tools={tools}
                lookup={lookup}
                load={load}
                today={today}
                person={person}
                events={history ?? sessionLog}
                temporary={!history}
                shared={!!sharedProject}
                milestone={(id) => {
                  logView('milestone')
                  setMilestoneId(id)
                }}
                example={!!illustration}
                reviewing={reviewing}
                current={overview}
                periodId={overviewPeriod}
                choosePeriod={setOverviewPeriod}
                visit={visit}
                inspect={inspect}
                open={openTask}
                edit={edit}
                close={returnToTasks}
                assign={
                  editable && !pending && settings.assistant
                    ? (scope) => tryAssignment(scope, false)
                    : undefined
                }
              />
            ) : (
              <>
                {smallList && (
                  <div className="pg-board-toggle" data-compact={compact}>
                    {!compact && (
                      <span className="pg-single-period">
                        <CalendarRange size={16} />
                        <span data-user-content>
                          {periodLabel(plan.project.startDate, plan.project.endDate, tr.language)}
                        </span>
                        {edit && (
                          <button
                            type="button"
                            className="pg-pen"
                            aria-label={tr('Sửa lịch')}
                            title={tr('Sửa lịch')}
                            onClick={() => edit('schedule')}
                          >
                            <Pencil size={13} />
                          </button>
                        )}
                      </span>
                    )}
                    {compact && (
                      <div className="pg-compact-total">
                        <ProgressDial units={progressUnits(periodTasks)} done={periodDone} total={periodTasks.length} />
                        <div>
                          <h2 aria-live="polite">
                            {blank
                              ? tr('Tổng quan dự án')
                              : tr('{0}/{1} việc đã xong', periodDone, periodTasks.length)}
                            <ChevronRight size={15} />
                          </h2>
                          <p>
                            {blank ? tr('Thêm việc ngay khi bạn nghĩ ra.') : tr('Mở tổng quan')}
                          </p>
                        </div>
                        <button
                          type="button"
                          className="pg-overview-trigger"
                          aria-label={tr('Tổng quan dự án')}
                          title={tr('Tổng quan dự án')}
                          aria-controls={contentId}
                          onClick={() => {
                            setOverviewPeriod('')
                            visit('summary')
                          }}
                        />
                      </div>
                    )}
                    {compact ? (
                      <ViewChooser mode="compact" simple change={changeLayout} />
                    ) : (
                      <button
                        type="button"
                        className="pt-quiet"
                        onClick={() => changeLayout('compact')}
                      >
                        <List size={16} />
                        {tr('Danh sách gọn')}
                      </button>
                    )}
                  </div>
                )}
{!lensBar && datesBar}
                  {!blank && !compact && (
                    <>
                      <div className="pt-board-actions" data-toolbar={lensBar||undefined}>
                        {lensBar&&datesBar ? datesBar : <div className="pt-task-title" data-single={smallList || undefined}>
                        <h2 data-user-content={(!smallList && !!period.id) || undefined}>
                          {!smallList
                            ? entire ? tr('Mọi kỳ') : period.label
                            : mode === 'io'
                              ? tr('Đầu vào và đầu ra')
                              : mode === 'map'
                                ? tr('Sơ đồ phụ thuộc')
                                : mode === 'gantt'
                                  ? tr('Biểu đồ Gantt')
                                  : tr('Bảng việc')}
                        </h2>
                        <div className="pt-compact-progress">
                          <span>
                            {' '}
                            {tr('{0}/{1} việc đã xong', periodDone, periodTasks.length)}{' '}
                          </span>
                          <ProgressLine
                            done={progressUnits(periodTasks)}
                            total={periodTasks.length}
                            label={entire ? tr('Tiến độ mọi kỳ') : tr('Tiến độ kỳ')}
                          />
                        </div>
                        {!filterCount && (
                          <span className="pt-total-count">
                            {tr('{0} việc', periodTasks.length)}
                          </span>
                        )}
</div>}
                      <div className="pt-task-tools">
                        {!phone && searchField}
{lensBar&&statusSelector}
                        <div className="pg-view-tools">
                          <ViewChooser
                            mode={mode}
                            simple={smallList}
                            change={changeLayout}
                            demo={demoView}
short={phone||lensBar}
                          />
                          {phone ? (
                            <button
                              type="button"
                              ref={refineButton}
                              className="pg-refine"
                              aria-controls={refineId}
                              aria-expanded={refining}
                              aria-label={[tr('Lọc'), tr('Tìm công việc'), canSort && tr('Sắp xếp')]
                                .filter(Boolean).join(' · ')}
                              data-active={!!(query.trim() || status !== 'all' || listOrder)}
                              onClick={() => setRefining(!refining)}
                            >
                              <ListFilter size={16} />
                              <span>{tr('Lọc')}</span>
                            </button>
                          ) : orderField}
                        </div>
                      </div>
                    </div>
{!lensBar&&<div
                      id={refineId}
                      className="pt-status-tabs"
                      data-refine={phone ? refining : undefined}
                      hidden={phone && !refining}
                      onKeyDown={(e) => {
                        if (phone && e.key === 'Escape' && !e.defaultPrevented && !query) {
                          e.preventDefault()
                          setRefining(false)
                          refineButton.current?.focus()
                        }
                      }}
                    >
                      {phone ? searchField : (['all', 'in_progress', 'ready', 'blocked', 'done'] as const).map((key) => {
                            const Icon = key === 'all' ? null : statusIcons[key]
                            return (
                              <button
                                type="button"
                                key={key}
                                aria-pressed={status === key}
                                onClick={() => chooseStatus(key)}
                              >
                                {Icon && <Icon size={16} aria-hidden="true" />}
                                {tr.message(filterNames[key])}
                                <span>{totals[key]}</span>
                              </button>
                            )
                          })}
                        {statusSelector}
                      {phone && orderField}
</div>}
                    {listOrder && (
                      <ActiveOrder
                        order={listOrder}
                        change={sortTasks}
                        timeline={mode === 'gantt' || mode === 'eisenhower'}
                      />
                    )}
                    {filterCount > 0 && (
                      <div className="pt-filter-summary">
                        {phone && !refining && query.trim() && (
                          <button
                            type="button"
                            className="pg-query-chip"
                            aria-label={tr('Xóa bộ lọc') + ' · ' + query.trim()}
                            onClick={() => {
                              setQuery('')
                              setShown(60)
                            }}
                          >
                            <span>{query.trim()}</span>
                            <X size={13} />
                          </button>
                        )}
                        {((phone && !refining && status !== 'all') ||
                          status === 'late' || status === 'todo' || status === 'missing') && (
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
                        <span aria-live="polite">
                          {tr('{0} / {1} việc', visible.length, periodTasks.length)}
                        </span>
                        {!!filteredWork.length && (
                          <button type="button" className="pg-assign-filtered" disabled={pending}
                            aria-haspopup="dialog" onClick={() => tryAssignment(filteredWork, true)}>
                            <Users size={15} />
                            {filteredWork.length <= 100
                              ? tr('Thử phân công {0} việc', filteredWork.length)
                              : tr('Chọn việc để phân công')}
                          </button>
                        )}
                        <button type="button" className="text-action" onClick={clearFilters}>
                          {tr('Xóa bộ lọc')}
                        </button>
                      </div>
                    )}
                  </>
                )}
                {feedback}
                {editable && (compact || blank || capture) && (
                  <QuickEntry
                    value={note}
                    change={setNote}
                    restored={restored}
                    unsaved={!!captureKey && unsavedNote}
                    pending={pending}
                    first={blank}
                    context={entryContext}
                    close={!compact && !blank ? () => setCapture(false) : undefined}
                    more={more}
                    save={captureTasks}
                  />
                )}
                {blank ? (
                  <FirstTask theme={activeTheme} editable={editable} reviewing={reviewing}
                    counting={editable && !reviewing && !note.done && !note.text.includes('\n') && !!countHint(note.text)}
                    example={editable && !pending && !reviewing && !note.text && !note.done ?
                      text => {
                        setNote({text, done:false})
                        add()
                      } : undefined} />
                ) : visible.length > 0 ? (
                  mode === 'eisenhower' ? (
                    <Eisenhower
                      key={JSON.stringify([period.id, goalId, memberId, status, query])}
                      tasks={ordered}
                      lookup={lookup}
                      today={today}
                      open={openTask}
                      toggle={toggle}
                      restricted={restricted}
                      sorted={!!listOrder}
                      pending={pending}
                      commit={
                        editable
                          ? async (task) => {
                              const problem = await save(replaceTask(plan, task))
                              if (!problem) {
                                setMessage('')
                                setNotice(taskNotice('Đã lưu “{0}”.', task))
                              }
                              return problem
                            }
                          : undefined
                      }
                    />
                  ) : mode === 'gantt' ? (
                    <Gantt
                      key={'timeline-' + period.id}
                      phone={phone}
                      hasScheduleHeader={smallList}
                      plan={plan}
                      pending={pending}
                      commit={editable ? saveDates : undefined}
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
                    <div
                      className="pt-rows"
                      data-columns={Object.entries(columns)
                        .filter(([, show]) => show)
                        .map(([key]) => key)
                        .join(' ')}
                    >
                      {compact ? (
                        <div className="pg-order-line">
                          <span>{tr('{0} việc', visible.length)}</span>
                          <OrderMenu columns={columns} order={order} change={sortTasks} compact />
                        </div>
                      ) : (
                        <TaskColumns columns={columns} order={order} change={sortTasks} />
                      )}
                      {visible.slice(0, shown).map((t) => (
                        <TaskRow
                          key={t.id}
                          task={t}
                          lookup={lookup}
                          columns={columns}
                          priorityAlways={settings.priority === 'show'}
showPeriod={entire&&plan.periods.length>1}
                          compact={compact}
                            showStateLabel={phone}
                          forecast={forecasts.get(t.id)}
                          count={t === countable ? countHint(t.title) : undefined}
showGoal={!smallList&&(plan.goals.length>1||plan.goals[0]?.name!==plan.project.name)}
                          restricted={restricted(t)}
                          onOpen={openTask}
                          pending={pending}
                          edit={
                            editable
                              ? (field) => setDialog({ kind: 'edit', id: t.id, field })
                              : undefined
                          }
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
                      {filterCount === 1 && status === 'blocked'
                        ? tr('Không còn việc nào phải chờ.')
                        : filterCount
                          ? tr('Không tìm thấy việc phù hợp.')
                          : tr('Kỳ này chưa có công việc.')}
                    </strong>
                    {filterCount > 0 && !entire && periodTasks.length < plan.tasks.length && (
                      <button type="button" className="pt-quiet" onClick={() => choosePeriod('')}>
                        {tr('Tìm trong mọi kỳ')} <ArrowRight size={14} />
                      </button>
                    )}
                    {!filterCount && editable && !capture && (
                      <button type="button" disabled={pending} className="pt-quiet" onClick={add}>
                        <Plus size={15} />
                        {tr('Thêm việc vào kỳ này')}
                      </button>
                    )}
                  </div>
                )}
                {mode !== 'eisenhower' && visible.length > shown && (
                  <button
                    type="button"
                    className="pt-quiet pt-load-more"
                    onClick={() => setShown((n) => n + 60)}
                  >
                    {' '}
                    {tr('Xem thêm {0} việc', Math.min(60, visible.length - shown))}{' '}
                  </button>
                )}
{milestones.length>0&&<section className="pt-mile-shelf">
                    <button type="button" className="pt-mile-index" aria-haspopup="dialog"
                      onClick={()=>{
                        if(milestones.length===1){openMile(milestones[0].id);return}
                        moveMile(0)
                        setAllMilestones(true)
                      }}>
                      <Flag size={16}/>
                      <span className="pt-mile-body">
                        <strong>{tr('Mốc bàn giao')}</strong>
                      {milestones.length>1?<b>{milestones.length}</b>:<>
                        <span data-user-content>{milestones[0].name}</span>
                        {milestones[0].dueDate&&<time data-user-content dateTime={milestones[0].dueDate}>
                          {timeLabel(milestones[0].dueDate,tr.language,false)}
                        </time>}
                      </>}
                      </span>
                      <ChevronRight size={16}/>
                    </button>
                    {edit&&<button type="button" className="pg-pen" aria-label={tr('Sửa mốc bàn giao')}
                       title={tr('Sửa mốc bàn giao')} onClick={()=>edit('milestones')}><Pencil size={14}/></button>}
                    {allMilestones&&sections[landing]&&<FocusPanel title={tr('Mốc bàn giao')} back={closeMiles} close={closeMiles}>
                      <div className="pt-mile-list">
                        {sections[landing].rows.map(m=>{
                          const count=m.taskIds.filter(id=>lookup.byId.get(id)?.status==='done').length
                          return <button type="button" key={m.id} className="pt-deadline" aria-haspopup="dialog" onClick={()=>openMile(m.id)}>
                            {m.dueDate&&<time data-user-content dateTime={m.dueDate}>{timeLabel(m.dueDate,tr.language,false)}</time>}
                            <strong data-user-content>{m.name}</strong>
                            {m.taskIds.length>0&&<small>{count===m.taskIds.length?tr('Đủ điều kiện duyệt'):tr('{0}/{1} đã xong',count,m.taskIds.length)}</small>}
                            <ChevronRight size={16}/>
                          </button>
                        })}
                        <PageTurn pages={sections} index={landing} total={milestones.length} move={moveMile}/>
                      </div>
                    </FocusPanel>}
                  </section>}
              </>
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
        {selectedMilestone && (
          <MilestoneInfo
            item={selectedMilestone}
            edit={edit && (() => edit('milestones', selectedMilestone.id))}
            lookup={lookup}
            close={() => setMilestoneId(null)}
            open={(id) => {
              setMilestoneId(null)
              openTask(id)
            }}
          />
        )}
        {editable && dateTrial && !(dialog?.kind === 'detail' && dateTrial.task.id === selected?.id) && (
          <GanttDates
            plan={plan}
            initial={dateTrial}
            commit={saveDates}
            close={()=>tryDates(undefined)}
          />
        )}
        {editable && dialog?.kind === 'create' && (
          <TaskEditor
            today={today}
            key={dialog.task.id}
            task={dialog.task}
            plan={plan}
            onClose={close}
            onSave={saveTask}
          />
        )}
        {editable && selected && dialog?.kind === 'edit' && (
          <TaskEditor
            today={today}
            focus={dialog.field}
            key={selected.id}
            task={selected}
            plan={plan}
            onClose={close}
            onSave={saveTask}
          />
        )}
        {editable && selected && dialog?.kind === 'delete' && (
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
            dates={editable && dateTrial?.task.id === selected.id
              ? { plan, initial: dateTrial, commit: saveDates, close: () => tryDates(undefined) }
              : undefined}
            forecast={forecasts.get(selected.id) ?? taskPace(selected,history??sessionLog,plan.project.timeZone,today)}
            onTryDates={editable && !reviewing && settings.gantt
              ? trial => previewDates(selected, trial)
              : undefined}
            follow={() => {
              setTrail([])
              setDialog({ kind: 'create', task: newTask(placement, selected) })
            }}
            assist={
              settings.assistant
                ? () => {
                    close()
                    session({ mode: 'replan', scope: [selected.id] })
                  }
                : undefined
            }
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
            resume={dialog.field}
            countPartId={dialog.countPartId}
            edit={(field) =>
              setDialog({ kind: 'edit', id: selected.id, field, fromInspector: true })
            }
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
    </>
  )
}
