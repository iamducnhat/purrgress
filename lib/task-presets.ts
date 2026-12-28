import type { Translator } from './i18n.ts'
import type { Subtask, PlanTask, Procedure, WorkflowNode } from './types.ts'
import { flowId } from './workflow.ts'
import { metrics, rollup, weightOf } from './subtasks.ts'

// Only suggest a counter when a short title contains one unambiguous count.
// We never send titles away, parse untrusted formulas, or change a task until
// the author asks us to. Dates, prices, durations and ambiguous ranges are out.
const units = [
  'trang chiếu',
  'trang',
  'posters?',
  'áp phích',
  'bản vẽ',
  'bức ảnh',
  'tấm hình',
  'tờ rơi',
  'tờ',
  'phiếu',
  'thẻ',
  'đề',
  'bài thuyết trình',
  'bài đăng',
  'tài liệu',
  'báo cáo',
  'sản phẩm',
  'bản dịch',
  'chú thích',
  'video ngắn',
  'clip ngắn',
  'phỏng vấn',
  'cuộc phỏng vấn',
  'flashcards?',
  'reports?',
  'essays?',
  'interviews?',
  'sketches',
  'sketch',
  'illustrations?',
  'postcards?',
  'designs?',
  'problems?',
  'flyers?',
  'cards?',
  'documents?',
  'posts?',
  'paragraphs?',
  'files?',
  'stickers?',
  'affiches?',
  'carteles',
  'cartazes',
  'pósters?',
  'ảnh',
  'bài tập',
  'bài viết',
  'bài',
  'chương',
  'câu hỏi',
  'câu',
  'đoạn',
  'cảnh',
  'bức tranh',
  'tấm ảnh',
  'buổi',
  'từ vựng',
  'từ',
  'phần',
  'tập',
  'tranh',
  'màn hình',
  'lần',
  'pages?',
  'chapters?',
  'exercises?',
  'questions?',
  'shots?',
  'scenes?',
  'slides?',
  '(?:photo )?captions?',
  'short (?:videos?|clips?)',
  'v[ií]deos? cortos?',
  'videos?',
  'photos?',
  'words?',
  'episodes?',
  'screens?',
  'drawings?',
  'lessons?',
  'sessions?',
  'items?',
  'articles?',
  'clips?',
  'tasks?',
  'chapitres?',
  'exercices?',
  'scènes?',
  'légendes?',
  'vidéos? courtes?',
  'vidéos?',
  'mots',
  'leçons?',
  'diapositives?',
  'páginas?',
  'capítulos?',
  'ejercicios?',
  'preguntas?',
  'fotos?',
  'escenas?',
  'pies de foto',
  'palabras?',
  'legendas?',
  'vídeos? curtos?',
  'vídeos?',
  'diapositivas?',
  'exercícios?',
  'perguntas?',
  'cenas?',
  'palavras?',
  'aulas?',
]
const quantity = new RegExp(
  '(?:^|\\s)([1-9][0-9]{0,4})\\s+(' + units.join('|') + ')(?=$|[\\s,.!?。:;)])',
  'iu',
)
const cjk =
  /(?:^|[^0-9a-zA-Z+−第-])([1-9][0-9]{0,4})\s*(ポスター|ページ|シーン|カット|キャプション|枚|問|章|本|話|回|张海报|張海報|个短?视频|条短视频|条图注|張照片|张照片|页|頁|題|题|集|项|장의 포스터|장면|페이지|문제|단어|장|개의 캡션|개|편|회)/u
export type CountHint = { steps: number; unit: string }
// Ignore one explicitly introduced deadline at the end, never a bare date
// or a range. This is a quantity suggestion, not a request to schedule work.
const deadline = /[\s,]+(?:trước(?: ngày)?|hạn(?: nộp)?|chậm nhất|by|before|due(?: on)?|avant le|antes del|até)\s*:?\s*(?:\d{4}-\d{1,2}-\d{1,2}|\d{1,2}[./-]\d{1,2}(?:[./-]\d{2,4})?|(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d{1,2}(?:st|nd|rd|th)?(?:,?\s+\d{4})?)[.!]?$/iu
export function countHint(title: string): CountHint | undefined {
  if (title.length > 600) return
  const normalized = title.normalize('NFKC').trim()
  if (normalized.length > 240) return
  // A project can mix languages. Only join a thousands group when the
  // unit identifies the convention. Keep decimal quantities ambiguous.
  const name = normalized.replace(deadline, '').replace(
    /(^|\s)([1-9]\d?)([.,])(\d{3})(?=\s+(từ|words?|palavras?|palabras?)(?![\p{L}\p{N}]))/iu,
    (match, space, whole, separator, group, unit) =>
      separator === (/^words?$/i.test(unit) ? ',' : '.') ? space + whole + group : match,
  )
  if (
    name.match(/[0-9]+/g)?.length !== 1 ||
    /(?:[0-9][.,:/-]|[−+-]\s*[0-9])/.test(name)
  )
    return
  const found = quantity.exec(name) ?? cjk.exec(name)
  if (!found || +found[1] < 2 || +found[1] > 10000) return
  return { steps: Number(found[1]), unit: found[2] }
}
export function counter(name: string, hint: CountHint, id = flowId()): Subtask {
  return {
    id,
    kind: 'slider',
    title: name
      .trim()
      .slice(0, 160)
      .replace(/[\uD800-\uDBFF]$/u, ''),
    steps: hint.steps,
    unit: hint.unit,
    value: 0,
  }
}
export function validCount({ value, steps }: Subtask) {
  return Number.isInteger(value) && value >= 0 && value <= steps
}

// Saved plans have no preset ID. Recognize the four-step review by its
// decision and conditional revision, even after changing language or labels.
// A different branching workflow should never be offered as a review.
export function reviewDecision(task: PlanTask) {
  if (task.workflow?.chains.length !== 1 || task.workflow.nodes.length !== 4) return
  const [first, review, revision, delivery] = task.workflow.nodes
  if (first.when || review.when || delivery.when || review.partIds.length !== 1 ||
      revision.when?.step !== review.id || revision.when.answer !== 2) return
  const decision = task.subtasks?.find(part => part.id === review.partIds[0])
  if (decision?.kind === 'choice' && decision.options?.length === 2) return decision.id
}

export function canAddReview(task: PlanTask) {
  const items = task.subtasks ?? []
  return (
    task.status !== 'done' &&
    !task.workflow &&
    items.length <= 97 &&
    items.every(
      (p) =>
        p.title.trim() &&
        p.kind !== 'choice' &&
        validCount(p) &&
        Number.isInteger(p.steps) &&
        p.steps >= (p.kind === 'slider' ? 2 : 1) &&
        p.steps <= 10000,
    )
  )
}
// This only ranks a suggestion, never gates the command. Personal reading
// or exercise counts are not usually drafts that need a handoff.
const deliverable = /(?:^|[\s:–-])(?:viết|soạn|vẽ|thiết kế|dịch|biên tập|quay|dựng|bản nháp|báo cáo|áp phích|thuyết trình|gửi|nộp|bàn giao|poster|write|draft|design|draw|translate|record|film|edit|deliver|send|submit|report|publish|presentation|essay|script|flyer|rédiger|écrire|dessiner|concevoir|traduire|escribir|redactar|diseñar|dibujar|traducir|escrever|desenhar|traduzir)(?=$|[\s:.,!?])|執筆|作成|制作|ポスター|原稿|提出|撰写|編輯|编辑|设计|海报|初稿|提交|작성|디자인|원고|제출|포스터/iu

export function suggestReview(task: PlanTask) {
  return Boolean(task.subtasks?.some(part => part.value > 0) &&
    (task.outputs.length || task.assigneeIds.length > 1 || deliverable.test(task.title.normalize('NFC'))) &&
    canAddReview(task))
}

// Turn existing counters and checklists into the first step. Keep their IDs,
// values, groups, units and weights. One decision controls the optional rework.
export function withReview(task: PlanTask, t: Translator, id = flowId): Procedure {
  if (!canAddReview(task)) throw Error('workflow_unavailable')
  const chainId = id(),
    title =
      task.title
        .trim()
        .slice(0, 160)
        .replace(/[\uD800-\uDBFF]$/u, '') || t('Quy trình mới')
  const old = task.subtasks ?? []
  const hint = countHint(title)
  const part: Subtask = hint
    ? counter(title, hint, id())
    : { id: id(), kind: 'check', title: t('Bản đầu đã sẵn sàng'), value: 0, steps: 1 }
  // A task created with the preset and one upgraded later use the same
  // 60/10/20/10 split. Allocate equal units within the original work unless
  // the author has already given it an explicit weight or duration.
  const specified = old.some(p => p.weight !== undefined || p.minutes !== undefined)
  const first: Subtask[] = (old.length ? old : [part]).map(p =>
    specified ? { ...p } : { ...p, weight: 6 },
  )
  const key = first.some((p) => p.minutes !== undefined) ? 'minutes' : 'weight'
  const base = Math.max(
    1,
    Math.round(first.reduce((n, p) => n + (p.minutes ?? p.weight ?? 1), 0) / 6),
  )
  const size = (n: number) => ({ [key]: Math.min(10000, n * base) })
  const choice: Subtask = {
    id: id(),
    kind: 'choice',
    title: t('Có cần sửa trước khi gửi?'),
    steps: 2,
    value: 0,
    options: [t('Dùng bản này'), t('Cần sửa')],
    ...size(1),
  }
  const change: Subtask = {
    id: id(),
    kind: 'check',
    title: t('Đã sửa và kiểm tra lại'),
    steps: 1,
    value: 0,
    ...size(2),
  }
  const end: Subtask = {
    id: id(),
    kind: 'check',
    title: t('Đã gửi bản cuối'),
    steps: 1,
    value: 0,
    ...size(1),
  }
  const step = (label: string, instructions: string, parts: Subtask[]): WorkflowNode => ({
    id: id(),
    title: label,
    chainId,
    instructions,
    partIds: parts.map((p) => p.id),
    dependsOn: [],
  })
  const review = step(
    t('Duyệt kết quả'),
    t('So với yêu cầu ban đầu. Nếu dùng được ngay, bạn có thể bỏ qua bước sửa.'),
    [choice],
  )
  const build = step(t('Thực hiện'), task.description.trim() || title, first)
  if (task.definitionOfDone.trim() && task.definitionOfDone !== task.title)
    build.criteria = task.definitionOfDone.trim().slice(0, 1400)
  return {
    workflow: {
      title,
      chains: [{ id: chainId, title: t('Làm, duyệt và bàn giao') }],
      nodes: [
        build,
        review,
        {
          ...step(t('Chỉnh sửa'), t('Xử lý góp ý rồi kiểm tra lại những chỗ vừa sửa.'), [change]),
          when: { step: review.id, answer: 2 },
        },
        step(t('Bàn giao'), t('Gửi bản cuối cho người nhận và kiểm tra họ có mở được không.'), [
          end,
        ]),
      ],
    },
    subtasks: [...first, choice, change, end],
  }
}

// A review preset is just an edit to the current draft. The editor replaces
// tracking arrays immutably, so undo is safe only until the next tracking edit.
export function reviewDraft(task: PlanTask, t: Translator) {
  const { workflow, subtasks } = withReview(task, t)
  const after = { ...task, workflow, subtasks, status: rollup(subtasks, workflow) }
  const first = new Set(workflow.nodes[0].partIds)
  const weight = (sum: number, part: Subtask) => sum + weightOf(part)
  return {
    before: task,
    after,
    firstShare: subtasks.filter(p => first.has(p.id)).reduce(weight, 0) / subtasks.reduce(weight, 0),
    from: metrics(task.subtasks ?? []).percent,
    to: metrics(subtasks, workflow).percent,
  }
}
export type ReviewDraft = ReturnType<typeof reviewDraft>
export function undoReview(task: PlanTask, edit: ReviewDraft) {
  if (
    task.id !== edit.before.id ||
    task.subtasks !== edit.after.subtasks ||
    task.workflow !== edit.after.workflow ||
    task.status !== edit.after.status
  )
    return
  const restored = { ...task, status: edit.before.status }
  if (edit.before.subtasks) restored.subtasks = edit.before.subtasks
  else delete restored.subtasks
  delete restored.workflow
  return restored
}
