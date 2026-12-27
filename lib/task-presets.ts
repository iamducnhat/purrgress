import type { Translator } from './i18n.ts'
import type { Subtask, PlanTask, Procedure, WorkflowNode } from './types.ts'
import { flowId } from './workflow.ts'

// Only suggest a counter when a short title contains one unambiguous count.
// We never send titles away, parse untrusted formulas, or change a task until
// the author asks us to. Dates, prices, durations and ambiguous ranges are out.
const units = [
  'trang',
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
  'từ',
  'phần',
  'tập',
  'tranh',
  'clip',
  'màn hình',
  'lần',
  'pages?',
  'chapters?',
  'exercises?',
  'questions?',
  'shots?',
  'scenes?',
  'slides?',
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
  'palabras?',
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
  /([1-9][0-9]{0,4})\s*(ページ|シーン|カット|枚|問|章|本|話|回|个视频|張照片|张照片|页|頁|題|题|集|项|장면|페이지|문제|단어|장|개|편|회)/u
export type CountHint = { steps: number; unit: string }
export function countHint(title: string): CountHint | undefined {
  const name = title.normalize('NFKC').trim()
  if (
    name.length > 240 ||
    name.match(/[0-9]+/g)?.length !== 1 ||
    /(?:[0-9][.,:/-]|−\s*[0-9])/.test(name)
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
export function canAddReview(task: PlanTask) {
  const items = task.subtasks ?? []
  return (
    task.status !== 'done' &&
    !task.workflow &&
    items.length <= 97 &&
    items.every((p) => p.title.trim() && p.kind !== 'choice')
  )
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
  const first: Subtask[] = old.length ? old.map((p) => ({ ...p })) : [{ ...part, weight: 6 }]
  const key = first.some((p) => p.minutes !== undefined) ? 'minutes' : 'weight'
  const explicit = first.some((p) => p.weight !== undefined || p.minutes !== undefined)
  const base = Math.max(
    1,
    Math.round(first.reduce((n, p) => n + (p.minutes ?? p.weight ?? 1), 0) / 6),
  )
  const size = (n: number) => (explicit ? { [key]: Math.min(10000, n * base) } : {})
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
