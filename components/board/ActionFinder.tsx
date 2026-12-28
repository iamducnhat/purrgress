'use client'

import { Fragment, useContext, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'
import {
  ArrowLeft,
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
  UserPlus,
  Users,
  WandSparkles,
  X,
  type LucideIcon,
} from 'lucide-react'
import { useLanguage } from '../Language'
import { useDisplay } from '../Display'
import { TemplatesContext } from '../templates/LibraryLink'
import { procedureTemplate } from '@/lib/templates'
import { extractProcedure } from '@/lib/workflow'
import { useReview } from '../evidence/Entry'
import type { BoardActions } from '../SettingsPanels'
import type { ProjectPlan, PlanTask } from '@/lib/types'
import { pagePath } from '@/lib/site-navigation'
import { policyHref } from '@/lib/policy'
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
  const [allStars, showStars] = useState(false)
  const [allRecent, showRecent] = useState(false)
  const [query, setQuery] = useState('')
  const [composing, compose] = useState(false)
  const [picked, select] = useState<Pick<Entry, 'id' | 'target' | 'title' | 'offerCalendar'>>()
  const target = picked?.target
  const [all, expand] = useState(false)
  const [examples, setExamples] = useState(false)
  const [limit, more] = useState(16)
  const previous = useRef('')
  const chosenBy = useRef<DiscoverySignal>('task')
  const input = useRef<HTMLInputElement>(null)
  const results = useRef<HTMLDivElement>(null)
  const focusedResult = useRef<HTMLButtonElement | null>(null)
  const id = useId()
  const note = useId()
  useLayoutEffect(() => {
    if (results.current) results.current.scrollTop = 0
  }, [query, target, all, examples])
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
    ? matches.slice(0, limit).filter((task) => searchKey(task.title) === exactTitle)
    : []
  const pinned = [...new Set([...exact, ...(counters?.keys() ?? [])])].slice(0, limit)
  const hits = counters?.size ? [...new Set([...pinned, ...matches])] : matches
  const home = !typed && !target && !browsing && !all
  const shortcuts = new Map<string, Entry | PlanTask>()
  if (home) {
    for (const item of entries) {
      if (!isHidden(item) && !item.inactive) shortcuts.set(actionRef(item.id), item)
    }
    for (const task of tasks) shortcuts.set(taskRef(task.id), task)
  }
  const starred = [...history.stars].filter((ref) => shortcuts.has(ref))
  const recent = history.recent.filter((ref) => shortcuts.has(ref) && !history.stars.has(ref))
  const used = new Set([...starred, ...recent])
  const remaining = home ? matched.filter(({ item }) => !used.has(actionRef(item.id))) : matched
  const choices = target ? [] : home ? remaining.slice(0, 5) : matched
  const count = (target ? 0 : matched.length) + hits.length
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
    if (target) {
      select(undefined)
      setQuery(previous.current)
    } else {
      setExamples(false)
      setQuery('')
      expand(false)
    }
    more(16)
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
    previous.current = query
    chosenBy.current = browsing ? 'goal' : typed ? 'search' : 'suggestion'
    select({ id: item.id, target: field, title: item.title, offerCalendar: item.offerCalendar })
    setQuery('')
    more(16)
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
    if (!drex.checked) return t('Khi bật, AI chỉ nhận câu bạn gõ để tìm thao tác phù hợp.')
    if (drex.unavailable) return t('AI chưa phản hồi. Bạn vẫn tìm được theo từ khóa.')
    if (drex.limited) return t('Đã hết lượt gợi ý. Bạn vẫn tìm được theo từ khóa.')
    if (waiting) return t('AI đang tìm thao tác…')
    if (!typed || composing) return t('Thử hỏi “Nếu lùi hai ngày thì ai phải chờ?”')
    if (drex.localOnly) return t('Chỉ tìm trên máy với nội dung này.')
    if (!hasAnswer) return t('AI chưa tìm thấy thao tác phù hợp.')
    return t('AI gợi ý {0} thao tác', recommended.length)
  }
  function resultRow(item: PlanTask | Entry, suggested = false) {
    const action = 'icon' in item
    const counter = !action && counters?.get(item)
    const ref = action ? actionRef(item.id) : taskRef(item.id)
    const hidden = action && isHidden(item)
    const hint = counter
      ? [counter.value + '/' + counter.steps, counter.unit].filter(Boolean).join(' ')
      : !action && target === 'review' && reviewDecision(item) ? t('Xem bước duyệt') : undefined
    const detail = action
      ? hidden ? t('Đang ẩn. Mở cài đặt để bật.') : item.subtitle
      : [hint, period(item)].filter(Boolean).join(' · ')
    const Icon = action ? item.icon : ClipboardList
    const saved = history.stars.has(ref)
    const canStar = (action || history.hasBoard) && !hidden
    const starLabel = saved ? t('Bỏ sao “{0}”', item.title) : t('Đánh sao “{0}”', item.title)
    return (
      <div className="pg-find-row" data-drex={suggested || undefined} key={ref}>
        <button
          type="button"
          className="pg-find-result"
          disabled={disabled || (action && item.inactive)}
          onClick={() => action ? choose(item) : chooseTask(item)}
        >
          <Icon size={18} aria-hidden />
          <span>
            <strong>{item.title}</strong>
            {suggested && <span className="visually-hidden"> · {t('Gợi ý bằng AI')}</span>}
            {detail && <small>{detail}</small>}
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
              if (home) input.current?.focus({ preventScroll: true })
              void history.toggle(ref, new Set(tasks.map((task) => taskRef(task.id))))
            }}
          >
            {history.saving === ref
              ? <LoaderCircle size={16} aria-hidden />
              : <Star size={16} fill={saved ? 'currentColor' : 'none'} aria-hidden />}
          </button>
        )}
      </div>
    )
  }
  function shortcutsGroup(kind: 'stars' | 'recent', refs: string[]) {
    if (!refs.length) return null
    const stars = kind === 'stars'
    const expanded = stars ? allStars : allRecent
    const update = stars ? showStars : showRecent
    const label = stars ? t('Đã đánh sao') : t('Gần đây')
    return (
      <section className="pg-find-shortcuts" aria-label={label}>
        <div className="pg-find-shortcuts-head">
          <h2>{label}</h2>
          {refs.length > 3 && (
            <button type="button" aria-expanded={expanded} onClick={() => update(!expanded)}>
              {expanded ? t('Thu gọn') : t('Xem thêm') + ' (' + (refs.length - 3) + ')'}
            </button>
          )}
          {!stars && (
            <button type="button" aria-label={t('Xóa danh sách gần đây')} title={t('Xóa danh sách gần đây')}
              onClick={() => { input.current?.focus({ preventScroll: true }); history.clear(); showRecent(false) }}>
              {t('Xóa danh sách')}
            </button>
          )}
        </div>
        {(expanded ? refs : refs.slice(0, 3)).map((ref) => resultRow(shortcuts.get(ref)!))}
      </section>
    )
  }
  return (
    <BoardDialog title={title} onClose={target || browsing ? reset : close}>
      <div
        className="pg-finder"
        onFocusCapture={(event) => {
          focusedResult.current = event.target instanceof HTMLButtonElement ? event.target : null
        }}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing || e.altKey || e.metaKey || e.ctrlKey) return
          // Keyboard focus stays on the actual button, not an index that
          // would change when a late reply inserts suggestions above it.
          const options = Array.from(
            results.current?.querySelectorAll<HTMLButtonElement>('.pg-find-result:not([disabled]), [data-find-more]') ?? [],
          )
          const fromInput = e.target === input.current
          if (e.key === 'Enter' && fromInput && (typed || target) && !e.repeat) {
            e.preventDefault()
            options[0]?.click()
          }
          if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && options.length) {
            e.preventDefault()
            const from = e.target as HTMLButtonElement
            const index = options.indexOf(from.closest('.pg-find-row')?.querySelector('button') ?? from)
            const next =
              index < 0
                ? e.key === 'ArrowDown'
                  ? 0
                  : options.length - 1
                : index + (e.key === 'ArrowDown' ? 1 : -1)
            ;(options[next] ?? input.current)?.focus()
          }
        }}
      >
        <div className="pg-finder-top">
          <div className="pg-finder-head">
            {target || browsing ? (
              <button type="button" className="pt-ghost" onClick={reset} aria-label={t('Quay lại')}>
                <ArrowLeft size={18} />
              </button>
            ) : (
              <Search size={19} />
            )}
            <input
              data-start-focus
              ref={input}
              value={query}
              role="searchbox"
              maxLength={160}
              aria-label={target ? t('Tìm theo tên việc') : title}
              autoComplete="off"
              spellCheck={false}
              placeholder={target ? t('Tìm công việc') : drex.checked ? t('Bạn muốn làm gì?') : t('Việc hoặc thao tác')}
              aria-controls={id}
              onCompositionStart={() => compose(true)}
              onCompositionEnd={() => compose(false)}
              onChange={(e) => {
                setQuery(e.target.value)
                if (!target) setExamples(false)
                more(16)
              }}
            />
            <kbd aria-hidden>{shortcut}</kbd>
            <button type="button" className="pt-ghost" aria-label={t('Đóng')} onClick={close}>
              <X size={17} />
            </button>
          </div>
          {drex.visible && !target && !browsing && (
            <section className="pg-finder-assist" aria-label={t('Gợi ý bằng AI')}>
              <button
                type="button"
                role="switch"
                aria-label={t('Gợi ý bằng AI')}
                aria-checked={drex.checked}
                aria-describedby={!hasAnswer ? note : undefined}
                aria-disabled={drex.saving || !!prefs?.saving}
                onClick={(event) => {
                  if (drex.saving || prefs?.saving) return
                  if (event.detail > 0) input.current?.focus({ preventScroll: true })
                  void drex.toggle()
                }}
                className="pg-display-toggle"
              >
                {waiting ? <LoaderCircle size={15} aria-hidden /> : <Sparkles size={15} aria-hidden />}
                <span>{waiting ? t('AI đang tìm thao tác…') : t('Gợi ý bằng AI')}</span>
                <i aria-hidden />
              </button>
              <span id={note} className={hasAnswer || waiting ? 'visually-hidden' : 'pg-finder-hints'} role="status" aria-atomic="true">
                {drexStatus()}
                {!drex.checked && !drex.saving && (
                  <a className="pt-link" href={policyHref('privacy', t.language) + '#section-5'}
                    target="_blank" rel="noopener noreferrer">{t('Quyền riêng tư')}</a>
                )}
              </span>
            </section>
          )}
        </div>
        <div className="pg-finder-list" id={id} ref={results}>
          {history.issue && (
            <p className="pg-find-issue" role="alert">
              {history.issue === 'limit' ? t('Bạn có thể đánh sao tối đa {0} mục mỗi loại.', starLimit)
                : history.issue === 'stale' ? t('Cài đặt vừa thay đổi. Hãy thử lại.')
                  : t('Chưa lưu được thay đổi. Hãy thử lại.')}
            </p>
          )}
          {shortcutsGroup('stars', starred)}
          {shortcutsGroup('recent', recent)}
          {!hasAnswer && (count > 0 || noMatches) && (!home || rows.length > 0) && (
            <h2 aria-live="polite">
              {target
                ? picked?.title
                : typed
                  ? drex.checked && count
                    ? t('Theo từ khóa')
                    : !count && directGoal && goals[directGoal]
                      ? goals[directGoal]
                      : t('{0} kết quả', count)
                  : browsing
                    ? t('Bạn muốn làm gì?')
                    : all
                      ? t('Xem mọi thao tác')
                      : drex.visible ? t('Thao tác trên bảng') : t('Gợi ý cho dự án này')}
            </h2>
          )}
          {!count && !hasAnswer && <p role="status">{noMatches ? emptyMessage() : t('Không có kết quả theo từ khóa.')}</p>}
          {pinned.map((task) => resultRow(task))}
          {rows.map(({ item, group }, index) => {
            return (
              <Fragment key={browsing ? item.title : item.id}>
                {hasAnswer && index === recommended.length && <h2>{t('Theo từ khóa')}</h2>}
                {group && rows[index - 1]?.group !== group && <h3>{group}</h3>}
                {resultRow(item, index < recommended.length)}
              </Fragment>
            )
          })}
          {home && (remaining.length > choices.length || used.size > 0) && (
            <button
              className="pg-find-result pg-find-all"
              type="button"
              onClick={() => {
                expand(true)
                input.current?.focus()
              }}
            >
              <ListFilter size={17} />
              <strong>{t('Xem mọi thao tác')}</strong>
              <ArrowRight size={16} />
            </button>
          )}
          {hits.length > pinned.length && rows.length > 0 && !target && (
            <h2>{hasAnswer && !moreChoices.length ? t('Theo từ khóa') : t('Công việc')}</h2>
          )}
          {hits.slice(pinned.length, limit).map((task) => resultRow(task))}
          {hits.length > limit && (
            <button type="button" className="pt-quiet" data-find-more onClick={() => more((n) => n + 32)}>
              {t('Xem thêm')}
            </button>
          )}
        </div>
        {!target && !browsing && (!typed || noMatches || practice) && (
          <div className="pg-finder-foot">
            {practice ? (
              <a
                className="pt-link"
                target="_blank"
                rel="noopener noreferrer"
                href={
                  pagePath('home', location.pathname, true, location.protocol === 'file:') +
                  '?lang=' +
                  t.language +
                  '&lesson=' +
                  practice +
                  (directGoal === 'weights' ? '&withReview=1' : '') +
                  '#practice'
                }
              >
                {t('Thử trên dữ liệu mẫu ở thẻ mới')} <ArrowUpRight size={15} aria-hidden />
              </a>
            ) : (
              <span>
                {editable
                  ? t('Thử “lịch”, “chia nhỏ” hoặc tên một việc.')
                  : t('Thử “lịch”, “ai đã làm gì” hoặc tên một việc.')}
              </span>
            )}
            {any && (!typed || !count) && (
              <button
                className="pt-link"
                type="button"
                onClick={() => {
                  track?.('browse')
                  setExamples(true)
                  setQuery('')
                  input.current?.focus()
                }}
              >
                {t('Tìm theo mục đích')} <ArrowRight size={14} />
              </button>
            )}
          </div>
        )}
      </div>
    </BoardDialog>
  )
}
