import type { PlanTask, Subtask } from './types.ts'
import { canAddReview, countHint, reviewDecision, suggestReview } from './task-presets.ts'
import { inferGoal, reportedCount, unitKey } from './goal-phrases.ts'
import { activeItems, inspectFlow } from './workflow.ts'

// Keyword search stays in the tab. Match words rather than forcing people to
// remember menu labels, English product terms or Vietnamese tone marks.
export function searchKey(value: string) {
  return value
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[\u0300-\u036f]/g, '')
    .replaceAll('đ', 'd')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

// Once accents are folded, “ảnh” is also the tail of “danh” and “thanh”.
// Match word starts, including partial typing, without imposing spaces on CJK.
function containsTerm(text:string,term:string) {
  return /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(term)
    ? text.includes(term)
    : (' '+text).includes(' '+term)
}

export function matchScore(query: string, title: string, extra = '') {
  const needle = searchKey(query)
  if (!needle) return query.trim()?0:1
  const name = searchKey(title)
  if (name === needle) return 6
  if (name.startsWith(needle)) return 5
  if (containsTerm(name,needle)) return 4
  const keywords = name + ' ' + searchKey(extra)
  if (containsTerm(keywords,needle)) return 3
  // Accept a question as well as a label. Keep the literal first, since
  // these same words can be part of a real task name.
  const words = question(needle)
  return words && words.split(' ').every((t) => containsTerm(keywords,t)) ? 2 : 0
}

export type TaskDestination =
  | 'tracking'
  | 'weights'
  | 'review'
  | 'links'
  | 'due'
  | 'repeat'
  | 'criteria'
  | 'effort'
  | 'priority'
  | 'title'
  | 'people'
  | 'progress'
  | 'saveFlow'
  | 'schedule'
export function eligibleFor(task: PlanTask, destination: TaskDestination) {
  if (destination === 'title' || destination === 'progress') return true
  if (destination === 'saveFlow') return !!task.workflow?.nodes.length && !!task.subtasks?.length
  if (destination === 'weights') return (task.subtasks?.length ?? 0) > 1
  if (destination === 'review') return canAddReview(task) || !!reviewDecision(task)
  if (destination === 'tracking') return task.status !== 'done' || !!task.subtasks?.length
  return task.status !== 'done'
}

export function preferredTarget(task: PlanTask, destination: TaskDestination) {
  if (destination === 'schedule' && task.dueDate) return 3
  if (destination === 'tracking' && !task.workflow && !task.subtasks && countHint(task.title))
    return 3
  if (destination === 'review' && suggestReview(task)) return 3
  if (destination === 'people' && !task.assigneeIds.length) return 3
  if (destination === 'links' && task.dependsOn.length) return 3
  return task.status === 'in_progress' ? 2 : task.status === 'todo' ? 1 : 0
}

// An older project may have thousands of tasks. Scan only while the finder is
// open, and keep this independent of the board's current filters and sort order.
export function findTasks(
  tasks: PlanTask[],
  query: string,
  destination: TaskDestination,
  periodName: (task: PlanTask) => string,
) {
  const count = destination === 'progress' ? progressQuery(query) : undefined
  return tasks
    .flatMap((task) => {
      if (!eligibleFor(task, destination)) return []
      const score = matchScore(query, task.title, periodName(task)) ||
        (count && matchesProgress(task, count) ? 1 : 0)
      return score ? [{ task, score, priority: preferredTarget(task, destination) }] : []
    })
    .sort((a, b) => b.score - a.score || b.priority - a.priority)
    .map((item) => item.task)
}

function question(needle: string) {
  return needle
    .replace(
      /^(lam (sao|the nao) (de )?|(?:toi |minh )?muon |cho (toi|minh) |cach |how (can |do )i |how to |i want to |quiero |como puedo |je veux |comment |como )/,
      '',
    )
    .replace(/ (o dau|the nao|nhu nao|duoc khong|duoc ko|the nao nhi|nhi)$/, '')
}

// These are complete requests. “tải lịch” must never pick “So hạn” just
// because one of its many aliases mentions both tài liệu and lịch.
const questions = {
  repeat: [
    'lặp lại',
    'định kỳ',
    'repeat',
    'recurring task',
    '繰り返し',
    '반복',
    '重复',
    'répéter',
    'repetir',
    'tarea recurrente',
    'tarefa recorrente',
  ],
  criteria: [
    'tiêu chí',
    'tiêu chí hoàn thành',
    'điều kiện hoàn thành',
    'definition of done',
    'acceptance criteria',
    '完了条件',
    '완료 조건',
    '完成标准',
    'critères de validation',
    'criterios de aceptación',
    'critérios de aceitação',
  ],
  effort: [
    'ước lượng',
    'ước tính thời gian',
    'estimate',
    'estimate effort',
    '見積もり',
    '예상 시간',
    '预计用时',
    'durée estimée',
    'tiempo estimado',
    'tempo estimado',
  ],
  urgent: [
    'eisenhower',
    'ma trận ưu tiên',
    'việc gấp',
    'việc nào cần làm trước',
    'urgent vs important',
    'priority matrix',
    'matrice des priorités',
    'matriz de prioridades',
    '優先順位マトリクス',
    '우선순위 매트릭스',
    '优先级矩阵',
  ],
  scope: ['nhờ ai', 'hỏi ai', 'ai và mcp', 'mcp', 'ask ai', 'nhờ ai sửa kế hoạch', 'replan with ai'],
  compare: [
    'so hạn',
    'so sánh hạn',
    'compare deadlines',
    'check deadlines',
    '期限を比較',
    '마감일 비교',
    '核对截止日期',
    'comparer les échéances',
    'comparar plazos',
    'comparar prazos',
  ],
  batch: [
    'gắn quy trình',
    'áp dụng quy trình',
    'apply workflow',
    'attach workflow',
    'ワークフローを適用',
    '워크플로 적용',
    '应用工作流',
    'appliquer un processus',
    'aplicar flujo de trabajo',
    'aplicar fluxo de trabalho',
  ],
  updates: [
    'cập nhật mẫu',
    'mẫu đã dùng',
    'template updates',
    'update template',
    'used templates',
    'テンプレートを更新',
    '템플릿 업데이트',
    '更新模板',
    'mettre à jour un modèle',
    'actualizar plantilla',
    'atualizar modelo',
  ],
  layout: [
    'tùy chỉnh bảng',
    'ẩn cột',
    'bật tắt tính năng',
    'show columns',
    'hide columns',
    'simplify board',
    'board settings',
    '列を非表示',
    '열 숨기기',
    '隐藏列',
    'masquer les colonnes',
    'ocultar columnas',
    'ocultar colunas',
  ],
  add: [
    'thêm công việc',
    'thêm việc',
    'tạo công việc',
    'tạo việc',
    'thêm việc mới',
    'add task',
    'add a task',
    'new task',
    'タスクを追加',
    '작업 추가',
    '添加任务',
    'ajouter une tâche',
    'añadir tarea',
    'adicionar tarefa',
  ],
  next: [
    'bắt đầu từ đâu',
    'làm gì tiếp',
    'làm gì bây giờ',
    'việc nào làm được',
    'hôm nay làm gì',
    'what next',
    'what should i do next',
    'what can i do now',
    'what to do next',
    '何から始める',
    '다음 할 일',
    '下一步做什么',
    'par quoi commencer',
    'qué hago ahora',
    'por onde começar',
  ],
  count: [
    'đếm số trang',
    'theo dõi số trang',
    'đếm trang',
    'đếm số lượng',
    'đếm số ảnh',
    'theo dõi từng phần',
    'chia nhỏ công việc',
    'count photos',
    'count pages',
    'track pages',
    'how many are left',
    'ページ数',
    '페이지 수',
    '页数',
    'compter les pages',
    'contar páginas',
  ],
  breakdown: [
    'chia việc',
    'chia nhỏ',
    'chia nhỏ việc',
    'tách việc',
    'chia việc con',
    'tạo việc con',
    'thêm checkbox',
    'thêm thanh trượt',
    'split a task',
    'split task',
    'add subtasks',
    'break it down',
    'break down a task',
  ],
  weights: [
    'tính phần trăm',
    'tính tiến độ',
    'chia điểm',
    'trọng số',
    'đặt trọng số',
    'chia tỉ lệ',
    'chia tỷ lệ',
    'cách tính tiến độ',
    'set weights',
    'weight progress',
    'weighted progress',
    'weights',
    '重み付け',
    '가중치',
    '权重',
    'pondération',
    'ponderación',
    'pesos',
  ],
  review: [
    'thêm bước duyệt',
    'duyệt bài',
    'bàn giao bài',
    'thêm bước kiểm tra',
    'duyệt bản nháp',
    'add a review',
    'review my draft',
    'review a draft',
    'add an approval step',
    '原稿を確認',
    '검토 추가',
    '添加审核',
    'ajouter une relecture',
    'añadir una revisión',
    'adicionar revisão',
  ],
  history: [
    'xem ai làm gì',
    'xem ai đã làm gì',
    'ai làm gì',
    'ai làm việc gì',
    'ai đã làm gì',
    'xem đóng góp',
    'xem lịch sử',
    'ai làm nhiều nhất',
    'lịch sử đóng góp',
    'lịch đóng góp',
    'who did what',
    'who has done what',
    'history',
    'lịch sử',
    '履歴',
    '기록',
    '历史记录',
    'historique',
    'historial',
    'histórico',
    'contributions',
    'view history',
    '誰が何をした',
    '기여 내역',
    '谁做了什么',
    'qui a fait quoi',
    'quién hizo qué',
    'quem fez o quê',
  ],
  wait: [
    'ai đang chờ mình',
    'ai đang đợi mình',
    'ai đang chờ tôi',
    'ai chờ ai',
    'ai đang chờ ai',
    'sao bị khóa',
    'mắc ở đâu',
    'ai đang bị chặn',
    'bị kẹt',
    'xem phụ thuộc',
    'who is waiting for me',
    'who is waiting on me',
    'who is blocked',
    'what is blocked',
    'blocked tasks',
    'who is waiting',
    '依存関係',
    '의존 관계',
    '依赖关系',
    'qui attend',
    'quién espera',
    'quem está esperando',
  ],
  pace: [
    'có kịp không',
    'có kịp hạn không',
    'bao giờ xong',
    'khi nào xong',
    'bao giờ làm xong',
    'kịp deadline không',
    'kịp không',
    'xem dự báo',
    'dự báo',
    'ước tính ngày xong',
    'will i finish on time',
    'are we on track',
    'will we finish on time',
    'when will i finish',
    'when will we finish',
    'forecast',
    'いつ終わる',
    '언제 끝나나요',
    '什么时候完成',
    'finir à temps',
    'cuándo terminaré',
    'quando vou terminar',
  ],
  shift: [
    'lùi hạn',
    'lùi lịch',
    'lùi ngày',
    'thử dời lịch',
    'thử lùi hạn',
    'trễ hạn thì sao',
    'nếu trễ thì sao',
    'so sánh lịch',
    'what if i am late',
    'what if we are late',
    'preview a delay',
    'delay a task',
    'reschedule a task',
    '日程変更',
    '일정 미루기',
    '推迟日期',
    'décaler une tâche',
    'posponer una tarea',
    'adiar tarefa',
  ],
  calendar: [
    'xuất lịch',
    'tải lịch',
    'tải lịch về',
    'tải về lịch',
    'tải file lịch',
    'tải lịch dự án',
    'lưu lịch',
    'ics',
    'ical',
    'xuất ics',
    'google calendar',
    'outlook',
    'apple calendar',
    'export calendar',
    'download calendar',
    'save calendar',
    'export dates',
    'カレンダーに出力',
    '캘린더 내보내기',
    '导出日历',
    'exporter le calendrier',
    'exportar calendario',
    'exportar calendário',
  ],
  people: [
    'phân công lại',
    'đổi người',
    'đổi người làm',
    'chia lại việc',
    'chia lại công việc',
    'giao lại việc',
    'chia đều việc',
    'phân việc',
    'giao việc',
    'chia việc cho nhóm',
    'reassign tasks',
    '担当を変える',
    '업무 재배정',
    '重新分配',
    'répartir le travail',
    'repartir el trabajo',
    'redistribuir tarefas',
  ],
  workload: [
    'ai rảnh',
    'ai đang quá tải',
    'ai bận nhất',
    'xem ai rảnh',
    'workload',
    'who is overloaded',
    'who has time',
    'balance workload',
    'bạn nào đang rảnh',
    'xem phân bổ thời gian',
    'phân bổ thời gian',
    '空いている人',
    '작업량',
    '工作量',
    'charge de travail',
    'carga de trabajo',
    'carga de trabalho',
  ],
  report: [
    'nộp cho giáo viên',
    'nộp bài cho cô',
    'nộp bài',
    'gửi cho cô',
    'cho cô xem',
    'gửi cho thầy',
    'gửi báo cáo',
    'xem báo cáo',
    'báo cáo nhóm',
    'chia sẻ báo cáo',
    'gửi cho giảng viên',
    'báo cáo đóng góp',
    'giảng viên',
    'giáo viên',
    'share report',
    'share a report',
    'send to professor',
    'share with teacher',
    'teacher report',
    'report',
    '先生に見せる',
    '교수님께 공유',
    '分享报告',
    'partager un rapport',
    'compartir informe',
    'compartilhar relatório',
  ],
  proof: [
    'nộp minh chứng',
    'gửi minh chứng',
    'xác nhận đóng góp',
    'xác nhận kết quả',
    'ai đã xác nhận',
    'xem minh chứng',
    'minh chứng',
    'proof',
    'submit proof',
    'proof of work',
    'verify work',
    '確認記録',
    '작업 증명',
    '工作证明',
    'justificatifs',
    'evidencia',
    'comprovante',
  ],
  invite: [
    'mời bạn',
    'mời bạn bè',
    'mời người',
    'mời nhóm',
    'mời thành viên',
    'thêm bạn',
    'tạo mã qr',
    'mã qr',
    'qr',
    'gửi link',
    'mời bằng link',
    'cùng làm',
    'làm việc nhóm',
    'invite',
    'invite friends',
    'invite my team',
    'invite someone',
    'invite teammates',
    '招待',
    '초대',
    '邀请',
    'inviter',
    'invitar',
    'convidar',
  ],
  storage: [
    'đổi nơi lưu',
    'đổi chỗ lưu',
    'đổi máy',
    'chuyển sang cloud',
    'chuyển lên mây',
    'lưu lên mây',
    'lưu online',
    'lưu vào tài khoản',
    'lưu trên máy',
    'sao chép về máy',
    'mở trên điện thoại',
    'sync devices',
    'change storage',
    'move to account',
    'move to cloud',
    'move to browser',
    '保存先',
    '저장 위치',
    '更改存储位置',
    'changer de stockage',
    'cambiar almacenamiento',
    'mudar armazenamento',
  ],
  reuse: [
    'lưu quy trình',
    'dùng lại quy trình',
    'reuse workflow',
    'save workflow',
    'dùng lại',
    'lưu mẫu',
  ],
  duplicate: [
    'làm lại từ đầu',
    'dùng lại dự án',
    'nhân bản dự án',
    'sao chép dự án',
    'duplicate project',
    'copy project',
    'reuse project',
  ],
  template: [
    'tái sử dụng',
    'lưu dự án làm mẫu',
    'lưu làm mẫu',
    'lưu thành mẫu',
    'save a template',
    'save as template',
    'テンプレートを保存',
    '템플릿 저장',
    '保存为模板',
    'enregistrer un modèle',
    'guardar plantilla',
    'salvar modelo',
  ],
} as const
export type Goal = keyof typeof questions
const byPhrase = new Map<string, Goal>()
for (const goal of Object.keys(questions) as Goal[])
  for (const phrase of questions[goal]) {
    byPhrase.set(searchKey(phrase), goal)
  }

// Preserve "8/20 pages" for intent matching. Ordinary keyword and title
// searches still treat punctuation as spaces.
function goalKey(query: string) {
  return searchKey(query.replace(/(\d)\s*\/\s*(?=\d)/g, '$1 of '))
}

export function requestGoal(query: string) {
  const raw = goalKey(query)
  const exact = byPhrase.get(raw) ?? byPhrase.get(question(raw))
  if (exact) return exact
  return inferGoal(raw, byPhrase)
}

// The task filter and action finder share a vocabulary. A fraction on its
// own might be a date, so only match the exact count already on the board.
export function progressQuery(query: string) {
  if (query.length > 180 || !/\d/.test(query)) return
  const raw = goalKey(query)
  const named = reportedCount(raw)
  if (named && (named.whole || requestGoal(query) === 'count')) return named
  // Also support a pasted counter with a custom unit, including CJK scripts.
  const match = /^(\d{1,5})\s*\/\s*([1-9]\d{0,4})\s*([\p{L}\p{M} \-]{0,32})$/u.exec(query.normalize('NFKC').trim())
  if (!match) return
  const value = Number(match[1]), steps = Number(match[2])
  if (steps < 2 || steps > 10000 || value > steps) return
  return { value, steps, unit: unitKey(searchKey(match[3])) }
}
type ProgressQuery = NonNullable<ReturnType<typeof progressQuery>>

function mentions(text: string, unit: string) {
  const name = searchKey(text)
  if (/[^\x00-\x7F]/.test(unit)) return name.includes(unit)
  const words = ' ' + name + ' '
  return words.includes(' ' + unit + ' ') ||
    (unitKey(unit + 's') === unit && words.includes(' ' + unit + 's '))
}

function counterScore(task: PlanTask, part: Subtask, target: ProgressQuery) {
  if (part.kind !== 'slider' || part.steps !== target.steps) return 0
  const unit = target.unit
  if (!unit) return part.value === target.value ? 1 : 0
  if (part.unit && unitKey(searchKey(part.unit)) === unit) return 3
  if (mentions(part.title, unit)) return 2
  return mentions(task.title, unit) ? 1 : 0
}

export function matchesProgress(task: PlanTask, target: ProgressQuery) {
  return !!task.subtasks && activeItems(task.subtasks, task.workflow)
    .some(part => counterScore(task, part, target) > 0)
}

// Only offer a shortcut to a single, editable, open counter. A title is a
// useful fallback ("captions" are counted in "photos"), but an actual unit
// wins. Clicking the result opens the existing value and never enters one.
export function matchingCounters(
  tasks: PlanTask[],
  query: string,
  canUpdate: (task: PlanTask) => boolean,
) {
  const result = new Map<PlanTask, Subtask>()
  const target = progressQuery(query)
  if (!target) return result
  const byName = new Map<PlanTask, Subtask>()
  const done = new Set(tasks.filter((task) => task.status === 'done').map((task) => task.id))
  for (const task of tasks) {
    const parts = task.subtasks
    if (!parts || done.has(task.id) || !canUpdate(task) || task.dependsOn.some((id) => !done.has(id))) continue
    let state: ReturnType<typeof inspectFlow> | undefined
    let best = 0
    let part: Subtask | undefined
    for (const p of parts) {
      const score = counterScore(task, p, target)
      if (!score || score < best || p.value === p.steps) continue
      const node = task.workflow?.nodes.find((n) => n.partIds.includes(p.id))
      if (node && task.workflow) {
        state ??= inspectFlow(task.workflow, parts)
        if (state.skipped.has(node.id) || state.waiting(node.id).length || state.holding(node.id).length) continue
      }
      part = score === best ? undefined : p
      best = score
    }
    if (part && (best === 3 || !target.unit)) result.set(task, part)
    else if (part && byName.size < 3) byName.set(task, part)
    if (result.size === 3) break
  }
  return result.size ? result : byName
}

// Explicit practice links are safe to open in another tab. Never put a board
// identifier, the user's search text, task titles or a share code in them.
export function practiceForGoal(goal?: Goal) {
  switch (goal) {
    case 'count':
    case 'review':
    case 'weights':
      return 'captions'
    case 'breakdown':
      return 'paper'
    case 'reuse':
    case 'template':
    case 'batch':
      return 'print'
    case 'history':
      return 'history'
    case 'shift':
      return 'dates'
    case 'proof':
    case 'report':
      return 'proof'
    default:
      return undefined
  }
}

export const goalRoutes = {
  repeat: ['repeat', 'add'],
  criteria: ['criteria', 'add'],
  effort: ['effort', 'add'],
  urgent: ['eisenhower', 'add'],
  scope: ['replan', 'add'],
  compare: ['compareDeadline', 'add'],
  batch: ['workflow', 'add'],
  updates: ['usedTemplates'],
  layout: ['display'],
  add: ['add'],
  workload: ['workload', 'team'],
  template: ['projectTemplate', 'duplicate'],
  duplicate: ['duplicate', 'projectTemplate'],
  next: ['ready', 'map', 'overview', 'add'],
  count: ['tracking', 'add'],
  breakdown: ['tracking', 'add'],
  weights: ['weights', 'tracking', 'add'],
  review: ['review', 'workflow', 'add'],
  history: ['overview', 'add'],
  wait: ['map', 'links', 'add'],
  pace: ['overview', 'add'],
  shift: ['schedule', 'gantt', 'add'],
  calendar: ['exportCalendar', 'due', 'milestones', 'add'],
  people: ['assignment', 'workload', 'team'],
  report: ['report', 'upload'],
  proof: ['proof', 'upload'],
  invite: ['invite', 'upload'],
  storage: ['upload', 'downloadCopy'],
  reuse: ['saveFlow', 'workflow'],
} as const
export type Destination = (typeof goalRoutes)[Goal][number]

export function nextAction(goal: Goal, available: ReadonlySet<string>) {
  return goalRoutes[goal].find((action) => available.has(action))
}
