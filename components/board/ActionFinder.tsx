'use client'

import { tabHref } from '@/lib/browser-storage'
import { Fragment, useContext, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  ChartGantt,
  CheckCheck,
  ChevronRight,
  CircleCheck,
  ClipboardCheck,
  ClipboardList,
  Clock3,
  Columns2,
  Download,
  FileCheck2,
  FileStack,
  FolderSync,
  GitBranch,
  GitFork,
  Grid2x2,
  LayoutList,
  ListChecks,
  ListFilter,
  LoaderCircle,
  Pencil,
  Plus,
  Repeat2,
  Scale,
  Search,
  Settings2,
  Share2,
  SignalHigh,
  SlidersHorizontal,
  Sparkles,
  SquareUser,
  Star,
  Trash2,
  UserPlus,
  Users,
  WandSparkles,
  X,
  type LucideIcon,
} from 'lucide-react'
import { useLanguage } from '../Language'
import { BackButton } from '../Navigation'
import { useDisplay } from '../Display'
import { TemplatesContext } from '../templates/LibraryLink'
import { procedureTemplate } from '@/lib/templates'
import { extractProcedure } from '@/lib/workflow'
import { useReview } from '../evidence/Entry'
import type { BoardActions } from '../SettingsPanels'
import type { ProjectPlan, PlanTask } from '@/lib/types'
import { pagePath } from '@/lib/site-navigation'
import { atAnchor, readingPages } from '@/lib/reading-pages'
import { usePhoneBoard } from './usePhoneBoard'
import { PageTurn } from './PageTurn'
import SuggestionConsent from './SuggestionConsent'
import type { Role } from '@/lib/cloud/client'
import type { DirectAction, FinderAccess } from '@/lib/action-suggestions'
import { useActionSuggestions } from './useActionSuggestions'
import { useFinderHistory } from './useFinderHistory'
import { actionRef, starLimit, taskRef } from '@/lib/finder-history'
import type { Switch } from '@/lib/display'
import {
  eligibleFor,
  findTasks,
  matchingCounters,
  progressQuery,
  matchScore,
  searchKey,
  requestGoal,
  practiceForGoal,
  nextAction,
  goalRoutes,
  type Destination,
  type Goal,
  type TaskDestination,
} from '@/lib/find-actions'
import { countHint, reviewDecision, suggestReview } from '@/lib/task-presets'
import type { OverviewTab } from './ProjectInfo'
import type { BoardLayout } from './ViewChooser'
import type { Mode } from '../planning/BoardAssist'
import type { EditProject } from '../setup/ProjectEditor'
import BoardDialog from './BoardDialog'

type DiscoverySignal = 'button' | 'shortcut' | 'browse' | 'empty' | 'suggestion' | 'search' | 'goal' | 'task'
type Props = {
  finder?: FinderAccess
  localId?: string
  track?: (signal: DiscoverySignal) => void
  plan: ProjectPlan
  current: PlanTask[]
  disabled: boolean
  active: boolean
  editable: boolean
  canUpdate: (task: PlanTask) => boolean
  role: Role
  canExportCalendar: boolean
  simple: boolean
  blocked: boolean
  ready: boolean
  overload: boolean
  cloud: boolean
  actions?: BoardActions
  calendar?: () => void
  edit?: EditProject
  add: () => void
  switchTo: (layout: BoardLayout) => void
  overview: (target: OverviewTab) => void
  inspectReady: () => void
  settings: () => void
  assist: (mode: Mode) => void
  task: (task: PlanTask, target: TaskDestination, offerCalendar?: boolean, countPartId?: string) => void
}

type Entry = {
  id: Destination | DirectAction
  title: string
  icon: LucideIcon
  subtitle?: string
  aliases?: string
  run?: () => void
  target?: TaskDestination
  hiddenBy?: Switch
  offerCalendar?: boolean
  score?: number
  inactive?: boolean
}

const noPlatformChanges = () => () => {}
const platformKey = () => /Mac|iPad|iPhone|iPod/i.test(navigator.platform) ? '⌘ K' : 'Ctrl K'
export default function ActionFinder(props: Props) {
  const t = useLanguage()
  const { prefs } = useDisplay()
  const shortcut = useSyncExternalStore(noPlatformChanges, platformKey, () => '')
  const [opened, show] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const track = props.track
  useEffect(() => {
    if (!props.active || props.disabled || opened) return
    function invoke(event: KeyboardEvent) {
      if (
        event.defaultPrevented ||
        event.isComposing ||
        event.altKey ||
        event.shiftKey ||
        !(event.metaKey || event.ctrlKey) ||
        event.key.toLowerCase() !== 'k' ||
        !trigger.current?.isConnected ||
        trigger.current.closest('[inert],[hidden]') ||
        document.querySelector('[role="dialog"][aria-modal="true"]') ||
        (event.target instanceof Element &&
          event.target.closest('input,textarea,select,[contenteditable="true"]'))
      )
        return
      event.preventDefault()
      trigger.current.focus({ preventScroll: true })
      track?.('shortcut')
      show(true)
    }
    document.addEventListener('keydown', invoke)
    return () => document.removeEventListener('keydown', invoke)
  }, [props.active, props.disabled, opened, track])
  return (
    <>
      <button
        className="pt-quiet pt-info pg-finder-trigger"
        type="button"
        ref={trigger}
        disabled={props.disabled}
        onClick={() => { track?.('button'); show(true) }}
        aria-keyshortcuts="Meta+K Control+K"
        title={t('Tìm thao tác hoặc công việc') + (shortcut ? ' (' + shortcut + ')' : '')}
        aria-label={t('Tìm thao tác hoặc công việc')}
        aria-haspopup="dialog"
        aria-expanded={opened}
      >
        <Search size={16} aria-hidden />
        <span>{t('Tìm thao tác')}<kbd aria-hidden>{shortcut}</kbd></span>
      </button>
      {opened && <Finder key={prefs?.userId ?? 'guest'} {...props} shortcut={shortcut} close={() => show(false)} />}
    </>
  )
}

function Finder({
  finder,
  localId,
  shortcut,
  track,
  plan,
  current,
  disabled,
  editable,
  canUpdate,
  role,
  canExportCalendar,
  simple,
  blocked,
  ready,
  overload,
  cloud,
  actions,
  calendar,
  edit,
  add,
  switchTo,
  overview,
  inspectReady,
  settings: showSettings,
  assist,
  task: goTask,
  close,
}: Props & { shortcut: string; close: () => void }) {
  const t = useLanguage()
  const review = useReview()
  const templates = useContext(TemplatesContext)
  const { settings, open, theme, prefs } = useDisplay()
  const history = useFinderHistory(prefs, localId)
  const phone=usePhoneBoard()
  const [consent,setConsent]=useState(false)
  const [collection,setCollection]=useState<'stars'|'recent'>()
  const [anchor,turn]=useState(0)
  const [focusedKey,hold]=useState<string>()
  const fromPage=useRef(0)
  function pageAt(index:number) {hold(undefined);turn(index)}
  const [query, setQuery] = useState('')
  const [composing, compose] = useState(false)
  const [picked, select] = useState<Pick<Entry, 'id' | 'target' | 'title' | 'offerCalendar'>>()
  const target = picked?.target
  const [all, expand] = useState(false)
  const [examples, setExamples] = useState(false)
  const previous = useRef('')
  const chosenBy = useRef<DiscoverySignal>('task')
  const input = useRef<HTMLInputElement>(null)
  const results = useRef<HTMLDivElement>(null)
  const focusedResult = useRef<HTMLButtonElement | null>(null)
  const id = useId()
  const note = useId()
  useLayoutEffect(() => {
    if (results.current) results.current.scrollTop = 0
  }, [query, target, all, examples, collection, anchor])
  const { tasks } = plan
  const any = !!tasks.length
  const scope = current.length ? current : tasks
  const hasPeople = plan.people.length > 0
  const unfinished = tasks.some((task) => task.status !== 'done')
  const canInvite = !cloud && !!actions?.storage
  const readOnly =
    role === 'viewer' ? t('Bạn có quyền xem.') : t('Bạn chỉ cập nhật được việc đã giao cho mình.')
  const countable =
    editable &&
    scope.some((task) => task.status === 'todo' && !task.subtasks && countHint(task.title))
  const multi = editable && tasks.some((task) => (task.subtasks?.length ?? 0) > 1)
  const drafting = editable && scope.some(suggestReview)
  const hasSchedule = tasks.some((task) => task.dueDate)
  const entries: Entry[] = []
  const include = (condition: unknown, item: Entry) => {
    if (condition && (!item.target || tasks.some((task) => eligibleFor(task, item.target!))))
      entries.push(item)
  }
  const view = (id: BoardLayout) => () => switchTo(id)
  const planning = () => overview('summary')
  include(editable, {
    id: 'add',
    title: t('Thêm công việc'),
    icon: Plus,
    aliases: 'add new capture tạo việc thêm task ghi nhanh dán danh sách',
    run: add,
    score: any ? 50 : 100,
  })
  include(editable, {
    id: 'tracking',
    title: t('Chia nhỏ công việc'),
    subtitle: t('Đếm từng phần hoặc tích từng việc con'),
    icon: ListChecks,
    aliases:
      'checklist count pages photos captions questions split subtasks slider mixed progress counter thanh trượt đếm số lượng trang poster câu hỏi chia task gắn tiến độ nhiều phần chia nhỏ theo dõi phần trăm',
    target: 'tracking',
    score: countable ? 109 : 70,
  })
  include(editable, {
    id: 'review',
    title: t('Làm, duyệt và bàn giao'),
    subtitle: drafting ? t('Thêm bước duyệt mà vẫn giữ phần đã làm') : undefined,
    icon: CheckCheck,
    aliases:
      'kiểm tra sửa nháp duyệt bài review draft send handoff approval revision workflow quy trình',
    target: 'review',
    hiddenBy: 'workflows',
    score: drafting ? 106 : 10,
  })
  include(editable && multi, {
    id: 'weights',
    title: t('Cách tính tiến độ'),
    subtitle: t('Tính theo thời gian hoặc tự chia điểm'),
    icon: Scale,
    aliases: 'weights weighted effort minutes percentage tỉ lệ tỷ lệ trọng số phần trăm điểm',
    target: 'weights',
    score: multi ? 92 : 10,
  })
  include(editable && tasks.length > 1, {
    id: 'links',
    title: t('Việc nào cần xong trước?'),
    subtitle: t('Việc nào đang chờ việc nào?'),
    icon: GitBranch,
    aliases:
      'nối việc phụ thuộc bị chặn liên kết dependency prerequisite blocked wait for blockers',
    target: 'links',
    score: blocked ? 38 : 42,
  })
  include(editable, {
    id: 'due',
    title: t('Hạn'),
    subtitle: t('Chọn ngày'),
    aliases: 'due date deadline hạn nộp hẹn ngày giao bài đặt lịch ngày kết thúc',
    icon: CalendarDays,
    target: 'due',
    score: hasSchedule ? 30 : 78,
  })
  include(editable, {
    id: 'repeat',
    title: t('Lặp lại'),
    subtitle: t('Hằng ngày') + ' · ' + t('Hằng tuần'),
    aliases: 'định kỳ hàng ngày hàng tuần repeat recurring daily weekly',
    icon: Repeat2,
    target: 'repeat',
  })
  include(editable, {
    id: 'effort',
    title: t('Ước lượng'),
    subtitle: t('Thời gian dự kiến cho một việc'),
    aliases: 'thời gian thời lượng ước tính duration time estimate effort minutes hours',
    icon: Clock3,
    target: 'effort',
  })
  include(editable, {
    id: 'criteria',
    title: t('Khi nào việc này được tính là xong?'),
    aliases: 'mục tiêu yêu cầu đầu ra tiêu chí nghiệm thu criteria acceptance definition of done',
    icon: ClipboardCheck,
    target: 'criteria',
  })
  include(editable, {
    id: 'priority',
    title: t('Ưu tiên'),
    aliases: 'urgent important khẩn cấp quan trọng priority ưu tiên',
    icon: SignalHigh,
    target: 'priority',
  })
  include(editable && hasPeople, {
    id: 'assignee',
    title: t('Phụ trách'),
    aliases: 'assignee assign giao việc chia việc ai làm',
    icon: SquareUser,
    target: 'people',
  })
  include(editable, {
    id: 'editTask',
    title: t('Sửa công việc'),
    aliases: 'sửa tên edit rename',
    icon: Pencil,
    target: 'title',
  })
  include(ready, {
    id: 'ready',
    title: t('Làm được ngay'),
    subtitle: plan.periods.length > 1 ? t('Tìm trong mọi kỳ') : undefined,
    icon: CircleCheck,
    aliases:
      'ready now available next what can do làm gì tiếp theo bây giờ việc nào được làm bắt đầu',
    run: inspectReady,
    score: unfinished ? 64 : 0,
  })
  include(any, {
    id: 'overview',
    title: t('Tổng quan dự án'),
    subtitle: t('Hoạt động'),
    aliases:
      'ai đã làm gì lịch sử đóng góp tổng hợp biểu đồ dự báo project history insights activity contributions timeline forecast pace heatmap',
    icon: ClipboardList,
    run: planning,
    score: any ? 60 : 0,
  })
  include(hasPeople, {
    id: 'workload',
    title: t('Phân bổ thời gian'),
    subtitle: t('Xem ai đang quá tải'),
    icon: Users,
    aliases:
      'khối lượng ai rảnh ai bận ai quá tải sức chứa capacity workload overload team hours overloaded',
    run: () => overview('workload'),
    score: overload ? 110 : 54,
  })
  include(any, {
    id: 'eisenhower',
    title: 'Eisenhower',
    subtitle: t('Việc nào cần làm trước?'),
    aliases: 'urgency priority matrix ma trận khẩn cấp quan trọng ưu tiên',
    icon: Grid2x2,
    run: view('eisenhower'),
    hiddenBy: 'eisenhower',
    score: tasks.length > 6 ? 76 : 16,
  })
  include(any, {
    id: 'gantt',
    title: t('Biểu đồ Gantt'),
    subtitle: editable ? t('Dời lịch và xem việc nào bị ảnh hưởng') : t('Lịch dự án'),
    aliases:
      'gantt dời lịch đổi hạn trễ hạn đổi ngày lịch lùi hạn nộp muộn dời hạn calendar schedule deadline critical path float slack shift timeline',
    icon: ChartGantt,
    run: view('gantt'),
    hiddenBy: 'gantt',
    score: hasSchedule ? 80 : 11,
  })
  include(unfinished && editable, {
    id: 'schedule',
    title: t('Thử dời lịch'),
    subtitle: t('Dời lịch và xem việc nào bị ảnh hưởng'),
    aliases:
      'thử đổi lịch trễ hạn lùi hạn muộn mô phỏng ghim lịch so sánh dời ngày reschedule move dates preview compare what if slip pin delay',
    icon: CalendarDays,
    target: 'schedule',
    hiddenBy: 'gantt',
  })
  include(any, {
    id: 'map',
    title: t('Sơ đồ phụ thuộc'),
    subtitle: t('Việc nào đang chờ việc nào?'),
    aliases: 'blocking blocked dependencies map kẹt phụ thuộc chặn',
    icon: GitFork,
    run: view('map'),
    hiddenBy: 'map',
    score: blocked ? 105 : 4,
  })
  include(any, {
    id: 'io',
    title: t('Đầu vào và đầu ra'),
    subtitle: t('Xem cần gì và bàn giao gì'),
    aliases: 'input output bàn giao handoff',
    icon: Columns2,
    run: view('io'),
    hiddenBy: 'io',
  })
  include(any, {
    id: 'list',
    title: simple ? t('Bảng đầy đủ') : t('Danh sách'),
    subtitle: t('Lọc, sắp xếp và phân công'),
    aliases: 'full list sort filter tìm kiếm',
    icon: LayoutList,
    run: view('list'),
    score: simple ? 35 : 0,
  })
  include(simple && any, {
    id: 'compact',
    title: t('Danh sách gọn'),
    aliases: 'compact list tối giản',
    icon: LayoutList,
    run: view('compact'),
  })
  include(edit, {
    id: 'projectName',
    title: t('Tên và mô tả'),
    aliases: 'đổi tên dự án rename title project',
    icon: Pencil,
    run: () => edit?.('overview'),
  })
  include(edit, {
    id: 'projectDates',
    title: t('Lịch dự án'),
    aliases: 'kỳ chia kỳ thời gian giai đoạn date period sprint schedule timeline deadline',
    icon: CalendarDays,
    run: () => edit?.('schedule'),
    score: 40,
  })
  include(edit, {
    id: 'team',
    title: t('Mục tiêu và thành viên'),
    subtitle: t('Thêm thành viên'),
    aliases: 'phân công giao việc nhóm vai trò role people teammate add members goals team assign',
    icon: UserPlus,
    run: () => edit?.('team'),
    score: !hasPeople ? 47 : 19,
  })
  include(edit, {
    id: 'milestones',
    title: t('Mốc bàn giao'),
    aliases: 'milestone handoff',
    icon: FileCheck2,
    run: () => edit?.('milestones'),
  })
  include(any, {
    id: 'replan',
    title: t('AI và MCP'),
    subtitle: t('Điều chỉnh kế hoạch'),
    aliases: 'AI agent prompt MCP JSON model replan',
    icon: WandSparkles,
    run: () => assist('replan'),
    hiddenBy: 'assistant',
  })
  include(unfinished && editable, {
    id: 'workflow',
    title: t('Gắn quy trình'),
    subtitle: t('Chọn việc chưa xong'),
    aliases: 'template workflow bundle nhiều việc hàng loạt quy trình mẫu biến công thức batch',
    icon: GitFork,
    run: () => assist('workflow'),
    hiddenBy: !settings.workflows ? 'workflows' : 'assistant',
  })
  include(actions && templates, {
    id: 'templates',
    title: t('Thư viện mẫu'),
    icon: FileStack,
    aliases: 'workflow bundle library hub browse templates',
    run: () => templates?.open(),
  })
  include(actions && editable && templates, {
    id: 'projectTemplate',
    title: t('Tạo mẫu để chia sẻ'),
    subtitle: t('Thư viện mẫu'),
    icon: FileStack,
    aliases: 'create template dùng lại lưu dự án làm mẫu reuse plan variables công thức',
    run: () => templates?.open(plan),
  })
  include(actions && templates?.used, {
    id: 'usedTemplates',
    title: t('So sánh với dự án'),
    subtitle: t('Thư viện mẫu') + ' · ' + t('Đã dùng'),
    icon: FileStack,
    aliases: 'template version update compare latest phiên bản mới cập nhật mẫu đã dùng',
    run: templates?.used,
  })
  include(actions && editable && templates, {
    id: 'saveFlow',
    title: t('Lưu quy trình làm mẫu'),
    aliases: 'workflow reuse template lưu mẫu dùng lại',
    icon: FileStack,
    target: 'saveFlow',
    hiddenBy: 'workflows',
  })
  include(unfinished && hasPeople && editable, {
    id: 'assignment',
    title: t('Thử phân công'),
    aliases:
      'thử chuyển người đổi việc giao lại phân chia lại tải workload capacity simulate assignment',
    icon: Users,
    run: () => assist('assign'),
    hiddenBy: 'assistant',
  })
  include(unfinished && editable, {
    id: 'compareDeadline',
    title: t('So hạn'),
    aliases: 'so sánh lịch ngày nộp tài liệu deadline date PDF brief compare',
    icon: Clock3,
    run: () => assist('deadline'),
    hiddenBy: 'assistant',
  })
  include(actions?.share, {
    id: 'invite',
    title: t('Chia sẻ và phân quyền'),
    subtitle: t('Mời người khác bằng liên kết hoặc mã QR'),
    aliases: 'invite qr link team pair role mời người liên kết kết nối gửi nhóm thêm bạn cộng tác',
    icon: UserPlus,
    run: actions?.share,
    inactive: actions?.blocked,
  })
  include(review, {
    id: 'proof',
    title: t('Minh chứng và xác nhận'),
    subtitle: role === 'viewer' ? readOnly : undefined,
    aliases: 'proof evidence xác nhận kiểm tra xác minh review peer verify',
    icon: ClipboardCheck,
    run: () => review?.log(),
  })
  include(review?.manage, {
    id: 'report',
    title: t('Chia sẻ báo cáo'),
    aliases:
      'professor teacher report share redact privacy ẩn tên bằng chứng giảng viên giáo viên đóng góp',
    icon: Share2,
    run: review?.share,
    inactive: actions?.blocked,
  })
  include(actions?.storage, {
    id: canInvite ? 'upload' : 'downloadCopy',
    title: t('Đổi nơi lưu'),
    subtitle: canInvite
      ? t('Chuyển dự án lên tài khoản để mời người khác')
      : role === 'owner'
        ? t('Trên trình duyệt này')
        : t('Chỉ chủ dự án mới có thể di chuyển. Bạn có thể lưu bản sao riêng.'),
    aliases:
      'lưu sao chép chuyển dữ liệu đổi chỗ lưu tải lên mây cloud browser local offline backup sync đồng bộ' +
      (canInvite ? ' invite qr share link mời chia sẻ nhóm tài khoản thêm bạn cộng tác' : ''),
    icon: FolderSync,
    run: actions?.storage,
    inactive: actions?.blocked,
  })
  include(calendar, {
    id: 'exportCalendar',
    title: t('Tải lịch (.ics)'),
    subtitle: t('Nhập tệp vào ứng dụng lịch. Tệp không tự cập nhật.'),
    aliases: 'export calendar ics google outlook lịch mốc hạn',
    icon: CalendarDays,
    run: calendar,
  })
  include(actions && canExportCalendar, {
    id: 'duplicate',
    title: t('Thông tin dự án'),
    subtitle: t('Dùng làm mẫu'),
    aliases: 'dùng lại sao chép bảng duplicate restart new dates reuse project',
    icon: FileStack,
    run: () => overview('details'),
  })
  include(actions?.account, {
    id: 'account',
    title: t('Cài đặt tài khoản'),
    aliases: 'tài khoản đồng bộ cài đặt mặc định ngôn ngữ language account preferences',
    icon: SquareUser,
    run: actions?.account,
  })
  include(actions, {
    id: 'theme',
    title: t('Giao diện'),
    subtitle: t('Cài đặt dự án'),
    aliases: 'đổi theme giao diện mèo sáng tối đổi nền theme dark light cat color',
    icon: SlidersHorizontal,
    run: () => theme('project'),
  })
  include(actions, {
    id: 'backup',
    title: t('Tải JSON'),
    aliases: 'tải file tệp bản sao lưu export download backup offline',
    icon: Download,
    run: actions?.download,
  })
  include(actions, {
    id: 'projectSettings',
    title: t('Cài đặt dự án'),
    aliases: 'settings project preferences tùy chọn lưu trữ',
    icon: Settings2,
    run: showSettings,
  })
  include(actions, {
    id: 'display',
    title: t('Tùy chỉnh bảng'),
    aliases: 'show hide layout dark mode bật tắt tuỳ chỉnh hiển thị cột sidebar',
    icon: SlidersHorizontal,
    run: open,
  })

  const periodMap = new Map(plan.periods.map((p) => [p.id, p.label]))
  const period = (task: PlanTask) => periodMap.get(task.periodId) ?? ''
  const typed = query.trim()
  const isHidden = (item: Entry) => !!item.hiddenBy && !settings[item.hiddenBy]
  // Show the next usable step. A local project may need a copy in the
  // account before a teammate can contribute proof or read a report.
  const goals: Partial<Record<Goal, string>> = {
    next: t('Làm gì tiếp theo?'),
    count: t('Làm sao để đếm số trang?'),
    repeat: t('Lặp lại một việc mỗi tuần'),
    urgent: t('Phân biệt việc gấp và việc quan trọng'),
    wait: t('Ai đang chờ mình?'),
    pace: t('Có kịp hạn không?'),
    shift: t('Trễ hạn thì sao?'),
    compare: t('Đề bài ghi hai hạn nộp khác nhau'),
    calendar: t('Tải lịch (.ics)'),
    history: t('Ai đã làm gì?'),
    ...(editable
      ? { people: t('Chia lại việc cho cả nhóm') }
      : { workload: t('Xem ai đang quá tải') }),
    invite: t('Mời bạn vào nhóm'),
    report: t('Gửi báo cáo cho giảng viên'),
    proof: t('Minh chứng và xác nhận'),
    weights: t('Chia điểm cho từng phần thế nào?'),
    review: t('Thêm bước duyệt'),
    batch: t('Dùng một quy trình cho nhiều việc'),
    reuse: t('Dùng lại quy trình'),
    duplicate: t('Dùng làm mẫu'),
    updates: t('Mẫu đã dùng có gì mới?'),
    scope: t('Chỉ nhờ AI sửa vài việc'),
    layout: t('Ẩn bớt cột trên bảng'),
    storage: role === 'owner' ? t('Đổi nơi lưu') : t('Sao chép'),
  }
  const groups: [string, Goal[]][] = [
    [t('Bắt tay vào làm'), ['next', 'count', 'repeat', 'urgent']],
    [t('Kế hoạch và thời hạn'), ['wait', 'pace', 'shift', 'compare', 'calendar']],
    [t('Làm việc nhóm'), ['history', 'people', 'workload', 'invite', 'proof', 'report']],
    [t('Quy trình và mẫu'), ['weights', 'review', 'batch', 'reuse', 'duplicate', 'updates']],
    [t('Công cụ và cài đặt'), ['scope', 'layout', 'storage']],
  ]
  const goalNames = Object.keys(goals) as Goal[]
  const available = new Set(entries.map((item) => item.id))
  const directGoal = typed
    ? (goalNames.find((k) => searchKey(goals[k]!) === searchKey(typed)) ?? requestGoal(typed))
    : undefined
  function resolve(goal: Goal) {
    if (goal === 'calendar' && !canExportCalendar) return
    const id = nextAction(goal, available)
    if (!id) return
    const item = entries.find((item) => item.id === id)!
    let subtitle = item.subtitle
    if (goal === 'reuse' && id === 'workflow')
      subtitle = t('Gắn quy trình vào một việc trước. Sau đó, bạn có thể lưu các bước thành mẫu.')
    if (id === 'workload' && goal === 'people' && !editable) subtitle = readOnly
    if (id === 'team' && (goal === 'people' || goal === 'workload'))
      subtitle = t('Thêm thành viên trong phần sửa dự án để thử phân công.')
    if (goal === 'calendar' && id !== 'exportCalendar')
      subtitle = t('Đặt hạn cho một việc hoặc một mốc để tải lịch.')
    if (goal === 'scope' && id === 'replan') subtitle = t('Chọn những việc muốn gửi cho AI.')
    if (goal === 'compare' && id === 'compareDeadline')
      subtitle = t('So hạn trên bảng với ngày trong tài liệu.')
    if (id === 'upload' && (goal === 'report' || goal === 'proof'))
      subtitle = t('Lưu dự án vào tài khoản để mời nhóm xác nhận và gửi báo cáo.')
    if (id === 'tracking' && goal === 'weights')
      subtitle = t('Chia việc thành ít nhất hai phần rồi chọn cách tính tiến độ.')
    if (goal === 'pace' && id === 'overview')
      subtitle = t('Khi có đủ lịch sử, bạn sẽ thấy ngày dự kiến hoàn thành.')
    if (goal === 'history' && id === 'overview')
      subtitle = t('Chọn một ngày để xem ai đã cập nhật việc nào.')
    if (id === 'upload' && (goal === 'report' || goal === 'invite' || goal === 'proof'))
      return { ...item, subtitle, run: () => actions?.storage?.(goal) }
    return { ...item, subtitle, offerCalendar: goal === 'calendar' && id === 'due' }
  }
  const byGoal = directGoal ? resolve(directGoal) : undefined
  const browsing = examples && !typed && !target
  const matched: { item: Entry; score: number; group?: string }[] = browsing
    ? groups.flatMap(([group, groupGoals]) =>
        groupGoals.flatMap((goal) => {
          const title = goals[goal]
          if (!title) return []
          const item = resolve(goal)
          if (!item || isHidden(item) || item.id === 'add') return []
          // One explanation is enough when the question is already the label.
          const detail = item.subtitle ?? (title === item.title ? undefined : item.title)
          return [{ item: { ...item, title, subtitle: detail }, score: 1, group }]
        }),
      )
    : byGoal
      ? [{ item: byGoal, score: 7 }]
      : entries
          .flatMap((item) => {
            if (isHidden(item) && !typed) return []
            // Never send a permission-limited user to an unrelated fuzzy match.
            if (directGoal) return []
            const score = typed
              ? matchScore(typed, item.title, [item.subtitle ?? '', item.aliases ?? ''].join(' '))
              : (item.score ?? 0)
            if (typed && !score) return []
            return [{ item, score }]
          })
          .sort((a, b) => b.score - a.score)
  const matches = typed || target ? findTasks(tasks, typed, target ?? 'progress', period) : []
  // Enter on a task named “Submit report” must still open that task.
  const exactTitle = typed && !target ? searchKey(typed) : ''
  const countQuery = !target && progressQuery(typed)
  const counters = countQuery ? matchingCounters(tasks, typed, canUpdate) : undefined
  const exact = exactTitle
    ? matches.filter((task) => searchKey(task.title) === exactTitle)
    : []
  // A literal task name takes precedence over matches in an action’s
  // synonyms, even when there are enough actions to fill the first page.
  const named = typed&&!target&&!directGoal&&!matched.some(r=>r.score>=4)?
    matches.filter(item=>matchScore(typed,item.title)>=4).slice(0,2):[]
  const pinned = [...new Set([...exact, ...(counters?.keys() ?? []), ...named])]
  const hits = pinned.length ? [...new Set([...pinned, ...matches])] : matches
  const top = !typed && !target && !browsing && !all
  const home=top&&!collection
  const shortcuts = new Map<string, Entry | PlanTask>()
  if (top) {
    for (const item of entries) {
      if (!isHidden(item) && !item.inactive) shortcuts.set(actionRef(item.id), item)
    }
    for (const task of tasks) shortcuts.set(taskRef(task.id), task)
  }
  const starred = [...history.stars].filter((ref) => shortcuts.has(ref))
  const recent = history.recent.filter((ref) => shortcuts.has(ref) && !history.stars.has(ref))
  const used = new Set([...starred, ...recent])
  // A word found only in explanatory copy is a weak match. Keep it as a
  // fallback, never competing with a task literally named by the search.
  const candidates=named.length ? matched.filter(({item})=>matchScore(typed,item.title,item.aliases)) : matched
  const remaining=home?candidates.filter(({item})=>!used.has(actionRef(item.id))):candidates
  const choices = target || (top&&collection) ? [] : home ? remaining.slice(0, Math.max(1, (phone ? 4 : 6) - +!!starred.length - +!!recent.length)) : candidates
  const count = (target ? 0 : candidates.length) + hits.length
  // A name lookup, task picker and unfinished IME composition are local.
  // Public intent IDs are resolved against *this* board at render time.
  const nameLookup = !!countQuery || (!!exactTitle && hits.some((task) => searchKey(task.title).includes(exactTitle)))
  const drex = useActionSuggestions(finder, prefs, typed, !!target || composing || nameLookup || disabled)
  const recommended: Entry[] = []
  for (const intent of drex.suggestions ?? []) {
    const item = Object.hasOwn(goalRoutes, intent)
      ? resolve(intent as Goal)
      : entries.find((entry) => entry.id === intent)
    if (
      item && !item.inactive && (item.run || item.target) && !isHidden(item) &&
      (item.id !== 'add' || intent === 'add') &&
      !recommended.some((other) => other.id === item.id)
    ) recommended.push(item)
  }
  const hasAnswer = recommended.length > 0
  const waiting = drex.waiting && !composing
  // Merge by actual destination, not translated labels. If the same action
  // matches in both lists, render it once and keep its original button key.
  const moreChoices = choices.filter(({ item }) => !recommended.some((row) => row.id === item.id))
  const rows: { item: Entry; group?: string }[] = [
    ...recommended.map((item) => ({ item })),
    ...moreChoices,
  ]
  useLayoutEffect(() => {
    const button = focusedResult.current
    if (hasAnswer && button?.isConnected && results.current?.contains(button)) {
      // Moving a keyed DOM node can blur it in some browsers.
      if (document.activeElement === document.body) button.focus({ preventScroll: true })
      if (document.activeElement === button) button.scrollIntoView({ block: 'nearest' })
    }
  }, [hasAnswer])
  const noMatches = !count && !waiting && !hasAnswer
  const missed = useRef(false)
  useEffect(() => {
    if (!track || !typed || !noMatches || composing || missed.current) return
    const timer = window.setTimeout(() => {
      if (!document.hidden && !missed.current) {
        missed.current = true
        track('empty')
      }
    }, 1000)
    return () => clearTimeout(timer)
  }, [track, noMatches, composing, typed])
  const reset = () => {
    pageAt(target?fromPage.current:0)
    if (target) {
      select(undefined)
      setQuery(previous.current)
    } else {
      setExamples(false)
      setQuery('')
      expand(false)
      setCollection(undefined)
    }
    input.current?.focus()
  }
  function go(action?: () => void, signal?: DiscoverySignal, ref?: string) {
    if (disabled || !action) return
    if (ref) history.record(ref)
    track?.(signal ?? (browsing ? 'goal' : typed ? 'search' : 'suggestion'))
    flushSync(close)
    action()
  }
  function choose(item: Entry) {
    if (item.inactive || disabled) return
    if (isHidden(item)) return go(open)
    const field = item.target
    if (!field) return go(item.run, undefined, actionRef(item.id))
    const suitable = tasks.filter((task) => eligibleFor(task, field))
    if (suitable.length === 1 && field !== 'saveFlow')
      return go(() => goTask(suitable[0], field, item.offerCalendar), undefined, actionRef(item.id))
    fromPage.current=pages[page]?.first??0
    previous.current = query
    chosenBy.current = browsing ? 'goal' : typed ? 'search' : 'suggestion'
    select({ id: item.id, target: field, title: item.title, offerCalendar: item.offerCalendar })
    setQuery('')
    pageAt(0)
    input.current?.focus()
  }
  function chooseTask(task: PlanTask) {
    const ref = picked ? actionRef(picked.id) : taskRef(task.id)
    if (target === 'saveFlow' && templates && task.workflow && task.subtasks && editable) {
      const doc = procedureTemplate(
        extractProcedure(task),
        t.language,
        task.workflow.nodes[0].instructions.slice(0, 460),
      )
      return go(() => templates.open(doc), chosenBy.current, ref)
    }
    const countPartId = exact.includes(task) ? undefined : counters?.get(task)?.id
    go(
      () => goTask(task, target ?? 'progress', picked?.offerCalendar, countPartId),
      target ? chosenBy.current : 'task',
      ref,
    )
  }
  const emptyMessage = () => {
    if (target) return t('Không tìm thấy việc phù hợp.')
    if (directGoal === 'invite' || directGoal === 'report' || directGoal === 'proof')
      return cloud
        ? t('Chỉ chủ dự án mới có thể mời thành viên và gửi báo cáo.')
        : t('Bạn có thể mời nhóm và gửi báo cáo trên dự án lưu trong tài khoản tại purrgress.app.')
    if (directGoal === 'calendar' && !canExportCalendar)
      return (
        t('Bạn có thể tải lịch từ dự án của mình.') +
        ' ' +
        t('Nhập tệp vào ứng dụng lịch. Tệp không tự cập nhật.')
      )
    if (directGoal === 'updates')
      return t(
        'Đăng nhập trên purrgress.app rồi mở {0} để xem bản mới.',
        t('Thư viện mẫu') + ' → ' + t('Đã dùng'),
      )
    if (directGoal && !editable) return readOnly
    if (directGoal === 'reuse')
      return t('Gắn quy trình vào một việc trước. Sau đó, bạn có thể lưu các bước thành mẫu.')
    if (directGoal === 'calendar') return t('Đặt hạn cho một việc hoặc một mốc để tải lịch.')
    return t('Không tìm thấy thao tác hay công việc nào.')
  }
  const practice = !target && !hits.length ? practiceForGoal(directGoal) : undefined
  const title = t('Tìm thao tác hoặc công việc')
  function drexStatus() {
    if (drex.saving) return t('Đang lưu…')
    if (drex.failed) return t('Chưa lưu được. Gợi ý đang tắt trên trình duyệt này.')
    if (!drex.checked) return ''
    if (drex.unavailable) return t('AI chưa phản hồi. Bạn vẫn tìm được theo từ khóa.')
    if (drex.limited) return t('Đã hết lượt gợi ý. Bạn vẫn tìm được theo từ khóa.')
    if (waiting) return t('AI đang tìm thao tác…')
    if (!typed || composing) return ''
    if (drex.localOnly) return t('Chỉ tìm trên máy với nội dung này.')
    if (!hasAnswer) return t('AI chưa tìm thấy thao tác phù hợp.')
    return t('AI gợi ý {0} thao tác', recommended.length)
  }

  type ChoiceRow={
    item:PlanTask|Entry
    key:string
    group?:string
    source?:'recent'|'stars'
    suggested?:boolean
    detail?:string
    period?:string
  }
  const items:ChoiceRow[]=[]
  function showItem(item:PlanTask|Entry,group?:string,source?:'stars'|'recent',suggested=false){
    if ('icon' in item){
      // Preserve qualifications (scope, additional data, prerequisites)
      // where they affect the choice. Search still indexes every alias.
      const detail=isHidden(item)? t('Đang ẩn. Mở cài đặt để bật.'):
        item.inactive || directGoal || ['backup','upload','downloadCopy','report','proof'].includes(item.id)
          ? item.subtitle:undefined
      items.push({item,key:browsing?item.title:actionRef(item.id),group,source,suggested,detail})
    }else{
      const counter=counters?.get(item)
      const detail=counter?[counter.value+'/'+counter.steps,counter.unit].filter(Boolean).join(' '):
        target==='review'&&reviewDecision(item)?t('Xem bước duyệt'):undefined
      items.push({item,key:taskRef(item.id),group,source,suggested,detail,period:period(item)})
    }
  }
  const bucket={stars:t('Đã đánh sao'),recent:t('Gần đây')}
  const refs={stars:starred,recent}
  for(const kind of ['stars','recent'] as const){
    if(!top || (collection&&collection!==kind))continue
    const list=collection?refs[kind]:refs[kind].slice(0,1)
    list.forEach(ref=>showItem(shortcuts.get(ref)!,bucket[kind],kind))
  }
  const heading=drex.visible?t('Thao tác trên bảng'):t('Gợi ý cho dự án này')
  pinned.forEach(task=>showItem(task))
  rows.forEach(({item,group},i)=>showItem(item,group??(hasAnswer?(i<recommended.length?undefined:t('Theo từ khóa')):home&&used.size?heading:undefined),undefined,i<recommended.length))
  hits.slice(pinned.length).forEach(task=>showItem(task,rows.length&&!target?t('Công việc'):undefined))
  const ai=drex.visible&&!target&&!browsing&&!all&&!collection
  const hint=ai?drexStatus():''
  const status=hasAnswer||waiting?'':hint
  const goBack=!!target||browsing||all||!!collection
  const issue=history.issue=== 'limit'? t('Bạn có thể đánh sao tối đa {0} mục mỗi loại.',starLimit):history.issue==='stale'? t('Cài đặt vừa thay đổi. Hãy thử lại.'):history.issue?t('Chưa lưu được thay đổi. Hãy thử lại.'):''
  const label=target?picked?.title:all&&!typed?t('Xem mọi thao tác'):home&&!used.size?heading:
    typed&&!hasAnswer&&count?(drex.checked?t('Theo từ khóa'):t('{0} kết quả',count)):undefined
  const availableSpace = (phone?169:311) - (label?.length??0)
    -(typed?0:(target?t('Tìm công việc'):drex.checked?t('Bạn muốn làm gì?'):t('Việc hoặc thao tác')).length)
    -(ai?t('Gợi ý bằng AI').length+status.length:0)
    -(home?t('Xem mọi thao tác').length+t('Tìm theo mục đích').length:practice?t('Thử trên dữ liệu mẫu ở thẻ mới').length:0)
    -issue.length
  const orderedPages=readingPages(items,Math.max(30,availableSpace),(row,previous)=>
    ('icon' in row.item?row.item.title.length:4)+(row.detail?.length??0)+(row.group===previous?.group?0:row.group?.length??0)+(row.source?4:0)+2,phone?7:9)
  // Home is a shortlist. Show all shortcuts, then fill the remaining space
  // with recommendations. Full keyword results and categories keep every row.
  const pages=home ? orderedPages.filter((_,n)=>n===0 || orderedPages[n].rows.some(r=>r.source)) : orderedPages
  // An AI response can arrive while an arrow key is held. Keep the
  // current result by identity even if it crosses a page boundary.
  const chosen=focusedKey?items.findIndex(r=>r.key===focusedKey):-1
  const page=atAnchor(pages,chosen<0?anchor:chosen)
  const visibleRows=pages[page]?.rows??[]
  function resultRow({item,suggested,detail,period:phase,key}:ChoiceRow) {
    const action = 'icon' in item
    const ref = action ? actionRef(item.id) : taskRef(item.id)
    const hidden = action && isHidden(item)
    const Icon = action ? item.icon : ClipboardList
    const saved = history.stars.has(ref)
    const canStar = (action || history.hasBoard) && !hidden
    const starLabel = saved ? t('Bỏ sao “{0}”', item.title) : t('Đánh sao “{0}”', item.title)
    return (
      <div className="pg-find-row" data-drex={suggested||undefined} data-choice={key}>
        <button type="button" className="pg-find-result" disabled={disabled|| (action&&item.inactive)}
           onClick={()=>action?choose(item):chooseTask(item)}>
          <Icon size={18} aria-hidden/>
          <span>
            {suggested&&<span className="visually-hidden">{t('Gợi ý bằng AI')} · </span>}
            <strong data-user-content={action?undefined:''}>{item.title}</strong>
            {(detail||phase)&&<small>{detail}{phase&&detail?' · ':''}{phase&&<span data-user-content="">{phase}</span>}</small>}
          </span>
          {action && item.target && !hidden && <ChevronRight size={16} aria-hidden />}
        </button>
        {canStar && (
          <button
            type="button"
            className="pg-find-star"
            title={starLabel}
            aria-label={starLabel}
            aria-pressed={saved}
            aria-disabled={!!history.saving || !!prefs?.saving}
            onClick={() => {
              if (history.saving || prefs?.saving) return
              if(top) {hold(undefined);input.current?.focus({ preventScroll: true })}
              void history.toggle(ref, new Set(tasks.map((task) => taskRef(task.id))))
            }}
          >
            {history.saving === ref ? (
              <LoaderCircle size={16} aria-hidden />
            ) : (
              <Star size={16} fill={saved ? 'currentColor' : 'none'} aria-hidden />
            )}
          </button>
        )}
      </div>
    )
  }
  function navigate(next:'all'|'goals'|'stars'|'recent'){
    pageAt(0)
    setQuery('')
    expand(next==='all')
    setExamples(next==='goals')
    setCollection(next==='stars'||next==='recent'?next:undefined)
    input.current?.focus()
  }
  function shortcutsGroup(kind:'stars'|'recent'){
    const list=refs[kind]
    return <div className="pg-find-shortcuts-head">
      <h2>{bucket[kind]}</h2>
      {!collection&&list.length>1&&<button type="button" onClick={()=>navigate(kind)} aria-label={bucket[kind]+' · '+t('Xem thêm')+' ('+list.length+')'}>
        {list.length} <ChevronRight size={15} aria-hidden/>
      </button>}
      {kind==='recent'&& <button type="button" title={t('Xóa danh sách gần đây')} aria-label={t('Xóa danh sách gần đây')}
        onClick={()=>{history.clear();reset()}}>
        <Trash2 size={15} aria-hidden/>
      </button>}
    </div>
  }
  function optionsInPage(){
     return Array.from(results.current?.querySelectorAll<HTMLButtonElement>('.pg-find-result:not([disabled])')??[])
  }
  return (
    <BoardDialog title={title} onClose={close} onBack={goBack ? reset : undefined}>
      <div className="pg-finder"
        onFocusCapture={(event) => {
          const el=event.target
          focusedResult.current=el instanceof HTMLButtonElement?el:null
          const item=el.closest<HTMLElement>('[data-choice]')
          if(item)hold(item.dataset.choice)
        }}
        onKeyDown={(e) => {
          if (consent||e.nativeEvent.isComposing || e.altKey || e.metaKey || e.ctrlKey) return
          const options = optionsInPage()
          const fromInput = e.target === input.current
          if (e.key === 'Enter' && fromInput && (typed || target) && !e.repeat) {
            e.preventDefault()
            options[0]?.click()
          }
          if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && options.length) {
            e.preventDefault()
            const from = e.target as HTMLButtonElement
            const index = options.indexOf(
              from.closest('.pg-find-row')?.querySelector('button') ?? from,
            )
            const next =
              index < 0
                ? e.key === 'ArrowDown'
                  ? 0
                  : options.length - 1
                : index + (e.key === 'ArrowDown' ? 1 : -1)
            const adjacent=pages[page+(next<0?-1:1)]
            if(index!==-1&&!options[next]&&adjacent){
              flushSync(()=>pageAt(adjacent.first))
              const newChoices=optionsInPage()
              ;(next<0?newChoices.at(-1):newChoices[0])?.focus()
            }else (options[next]??input.current)?.focus()
          }
        }}
      >
        <div className="pg-finder-top">
          <div className="pg-finder-head">
            {goBack ? <BackButton onBack={reset} /> : <Search size={19} />}
            <input
              data-start-focus
              ref={input}
              value={query}
              role="searchbox"
              maxLength={160}
              aria-label={target ? t('Tìm theo tên việc') : title}
              autoComplete="off"
              spellCheck={false}
              placeholder={
                target
                  ? t('Tìm công việc')
                  : drex.checked
                    ? t('Bạn muốn làm gì?')
                    : t('Việc hoặc thao tác')
              }
              aria-controls={id}
              onCompositionStart={() => compose(true)}
              onCompositionEnd={() => compose(false)}
              onChange={(e) => {
                setQuery(e.target.value)
                if (!target) setExamples(false)
                if(!target){expand(false);setCollection(undefined)}
                pageAt(0)
              }}
            />
            <kbd aria-hidden>{shortcut}</kbd>
            <button type="button" className="pt-ghost" aria-label={t('Đóng')} onClick={close}>
              <X size={17} />
            </button>
          </div>
          {ai && (
            <section className="pg-finder-assist" aria-label={t('Gợi ý bằng AI')}>
              <button
                type="button"
                role="switch"
                aria-label={t('Gợi ý bằng AI')}
                aria-checked={drex.checked}
                aria-describedby={hint&&!hasAnswer?note:undefined}
                aria-haspopup={!drex.checked?'dialog':undefined}
                aria-disabled={drex.saving || !!prefs?.saving}
                onClick={(event) => {
                  if (drex.saving || prefs?.saving) return
                  if(!drex.checked){setConsent(true);return}
                  if (event.detail > 0) input.current?.focus({ preventScroll: true })
                  void drex.toggle()
                }}
                className="pg-display-toggle"
              >
                {waiting ? (
                  <LoaderCircle size={15} aria-hidden />
                ) : (
                  <Sparkles size={15} aria-hidden />
                )}
                <span>{waiting ? t('AI đang tìm thao tác…') : t('Gợi ý bằng AI')}</span>
                <i aria-hidden />
              </button>
              {hint&&<span id={note} className={hasAnswer||waiting?'visually-hidden':'pg-finder-hints'} role="status" aria-atomic="true">{hint}</span>}
            </section>
          )}
        </div>
        <div className="pg-finder-list" id={id} ref={results}>
          {issue&&<p className="pg-find-issue" role="alert">{issue}</p>}
          {label&&<h2 aria-live="polite">{label}</h2>}
          {!items.length&&<p role="status">{collection||noMatches?emptyMessage():t('Không có kết quả theo từ khóa.')}</p>}
          {visibleRows.map((row,i)=><Fragment key={row.key}>
            {row.group&&row.group!==visibleRows[i-1]?.group&&(row.source?shortcutsGroup(row.source):<h3>{row.group}</h3>)}
            {resultRow(row)}
          </Fragment>)}
        </div>
        {(home||pages.length>1||practice||(!target&&noMatches&&!collection)) && (
          <div className="pg-finder-foot">
            <PageTurn pages={pages} index={page} total={home?pages.reduce((n,p)=>n+p.rows.length,0):items.length} move={pageAt}/>
            {(home||(!target&&noMatches&&!collection&&!browsing))&&(
              <div className="pg-finder-paths">
               <button type="button" className="pt-link pg-find-all" onClick={()=>navigate('all')}>
                  <ListFilter size={16} aria-hidden/>{t('Xem mọi thao tác')}
                </button>
                {any&&<button type="button" className="pt-link" onClick={()=>{
                    track?.('browse')
                    navigate('goals')
                  }}>
                   {t('Tìm theo mục đích')} <ArrowRight size={14} aria-hidden/>
                </button>}
              </div>
            )}
            {practice&&!target&&(
              <a className="pt-link" target="_blank" rel="noopener noreferrer"
                href={
                  pagePath('home', location.pathname, true, location.protocol === 'file:') +
                  tabHref('?lang=' + t.language) +
                  '&lesson=' +
                  practice +
                  (directGoal === 'weights' ? '&withReview=1' : '') +
                  '#practice'
                }
              >
                {t('Thử trên dữ liệu mẫu ở thẻ mới')} <ArrowUpRight size={15} aria-hidden />
              </a>
            )}
          </div>
        )}
      </div>
      {consent&&drex.visible&&<SuggestionConsent cancel={()=>setConsent(false)} allow={()=>{
        setConsent(false)
        if(!drex.checked&&!drex.saving&&!prefs?.saving)void drex.toggle()
      }}/>}
    </BoardDialog>
  )
}
