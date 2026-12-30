import { type PlanTask, type PlanPerson, type ProjectPlan } from './types.ts'
import { newBrief, basicPlan } from './intake.ts'
import { newTask, taskDefaults, quickPlan, taskCandidate, looksLikePlanJson } from './quick-plan.ts'
import {
  fromAnswer,
  parseProjectPlanJson,
  validateProjectPlan,
  validDate,
} from './plan-validation.ts'
import { dayNumber, dayStamp } from './timeline.ts'
import { translator } from './i18n.ts'
import { applyDates, previewDates } from './ripple.ts'
import { saveEntry, ACTIVE_KEY, overrideKey } from './library.ts'
import { saveLocalOverride } from './preferences.ts'
import type { View } from './display.ts'

export type ToolLang = 'en' | 'vi'
export const toolIds = [
  'markdown-to-project',
  'gantt-chart-maker',
  'workload-calculator',
  'eisenhower-matrix',
  'deadline-simulator',
  'group-contribution-tracker',
  'ai-project-planner',
  'final-exam-study-plan',
  'group-assignment',
  'software-development',
] as const
export type ToolId = (typeof toolIds)[number]

export const dayAfter = (date: string, days: number) => dayStamp(dayNumber(date) + days)
export const toolName = (id: ToolId, lang: ToolLang) => {
  const i = toolIds.indexOf(id)
  return (
    lang === 'vi'
      ? [
          'Bài thuyết trình',
          'Triển lãm ảnh',
          'Tuần làm báo nhóm',
          'Việc tuần này',
          'Triển lãm ảnh',
          'Bài nghiên cứu nhóm',
          'Dự án của tôi',
          'Ôn thi cuối kỳ',
          'Bài thuyết trình nhóm',
          'Bản phát hành tiếp theo',
        ]
      : [
          'Class presentation',
          'Photo exhibition',
          'Student paper',
          'This week',
          'Photo exhibition',
          'Research project',
          'My project',
          'Final exam revision',
          'Group presentation',
          'Next release',
        ]
  )[i]
}
export function teamMember(name: string, lang: ToolLang, id: string): PlanPerson {
  return { id, name, role: lang === 'vi' ? 'Thành viên' : 'Teammate', capacityMinutesPerWeek: 240 }
}
export function namedTask(title: string, periodId: string, goalId: string, id: string): PlanTask {
  return taskDefaults({ ...newTask({ periodId, goalId }), title, id })
}

type Row = [string, number, number, number[], number?, number?]
export function starter(id: ToolId, lang: ToolLang, start?: string): ProjectPlan {
  const t = (a: string, b: string) => (lang === 'vi' ? b : a)
  const seed = newBrief(lang)
  const first = start ?? seed.startDate
  const last = dayAfter(first, id === 'workload-calculator' ? 6 : 13)
  const name = toolName(id, lang)
  const plan = basicPlan({
    ...seed,
    name,
    objective: name,
    criteria: t('Finish the listed tasks.', 'Hoàn thành các việc trên bảng.'),
    cadence: 'phase',
    count: 1,
    startDate: first,
    endDate: last,
  })
  plan.schemaVersion = '1.4'
  const group = [
    'group-assignment',
    'software-development',
    'group-contribution-tracker',
    'workload-calculator',
  ].includes(id)
  const assignments = id === 'workload-calculator' || id === 'group-contribution-tracker'
  if (group)
    plan.people = ['An', 'Linh', 'Nam'].map((n, i) => teamMember(n, lang, 'member-' + (i + 1)))
  const list: Row[] =
    id === 'final-exam-study-plan'
      ? [
          [t('Take a short diagnostic test', 'Làm thử một đề ngắn'), 0, 0, [], 0, 45],
          [t('Review the two weakest topics', 'Ôn hai chủ đề yếu nhất'), 1, 4, [0], 0, 180],
          [t('Work through practice questions', 'Luyện câu hỏi'), 4, 8, [1], 0, 180],
          [t('Take a timed mock exam', 'Thi thử có bấm giờ'), 9, 9, [2], 0, 90],
          [t('Redo the questions you missed', 'Làm lại các câu sai'), 10, 12, [3], 0, 90],
          [
            t('Recap key ideas and pack supplies', 'Ôn ý chính và chuẩn bị dụng cụ'),
            13,
            13,
            [4],
            0,
            30,
          ],
        ]
      : id === 'group-assignment'
        ? [
            [t('Agree on the research question', 'Chốt câu hỏi nghiên cứu'), 0, 1, [], 0, 60],
            [t('Check three sources', 'Kiểm tra ba nguồn'), 1, 4, [0], 1, 150],
            [t('Outline the argument', 'Lập dàn ý'), 2, 4, [0], 0, 90],
            [t('Draft the slides', 'Viết nội dung từng slide'), 5, 8, [1, 2], 2, 180],
            [
              t('Check citations and rehearse', 'Soát trích dẫn và tập thuyết trình'),
              9,
              11,
              [3],
              1,
              90,
            ],
            [t('Submit the final deck', 'Nộp bản trình chiếu'), 12, 13, [4], 0, 30],
          ]
        : id === 'software-development'
          ? [
              [t('Agree on an acceptance test', 'Thống nhất tiêu chí nghiệm thu'), 0, 1, [], 0, 60],
              [
                t('Build the smallest working version', 'Làm bản chạy được đầu tiên'),
                1,
                6,
                [0],
                1,
                300,
              ],
              [
                t('Test the release candidate', 'Kiểm thử bản dự kiến phát hành'),
                7,
                10,
                [1],
                2,
                180,
              ],
              [t('Write release notes', 'Viết ghi chú phát hành'), 7, 10, [1], 0, 90],
              [
                t('Deploy and check the live build', 'Triển khai và kiểm tra bản thật'),
                11,
                13,
                [2, 3],
                1,
                90,
              ],
            ]
          : id === 'workload-calculator'
            ? [
                [t('Interview the editor', 'Phỏng vấn biên tập viên'), 0, 0, [], 0, 180],
                [t('Transcribe interviews', 'Gỡ băng phỏng vấn'), 1, 2, [], 0, 120],
                [t('Lay out the front page', 'Dàn trang nhất'), 2, 4, [], 1, 150],
                [t('Check the proofs', 'Soát bản in'), 5, 6, [], 2, 60],
              ]
            : id === 'group-contribution-tracker'
              ? [
                  [t('Find primary sources', 'Tìm nguồn gốc'), 0, 1, [], 0],
                  [t('Check the figures', 'Đối chiếu số liệu'), 2, 4, [], 1],
                  [t('Prepare the charts', 'Vẽ biểu đồ'), 5, 8, [], 2],
                  [t('Review citations', 'Soát trích dẫn'), 9, 11, [], 0],
                ]
              : id === 'eisenhower-matrix'
                ? [
                    [t('Submit the application', 'Nộp hồ sơ'), 0, 0, []],
                    [t('Prepare for the interview', 'Chuẩn bị phỏng vấn'), 1, 5, []],
                    [t('Book the meeting room', 'Đặt phòng họp'), 0, 1, []],
                    [t('Reorganize bookmarks', 'Sắp xếp dấu trang'), 3, 5, []],
                  ]
                : [
                    [t('Get permission to print', 'Xin phép in ảnh'), 0, 2, []],
                    [t('Select 12 photos', 'Chọn 12 ảnh'), 3, 4, [0]],
                    [t('Write captions', 'Viết chú thích'), 5, 7, [1]],
                    [t('Send files to print', 'Gửi tệp đi in'), 8, 9, [1, 2]],
                    [t('Hang the prints', 'Treo ảnh'), 10, 12, [3]],
                  ]
  const periodId = plan.periods[0].id
  plan.tasks = list.map(([title, from, to, parents, owner, minutes], i) => {
    const task = namedTask(title, periodId, plan.goals[0].id, 'work-' + (i + 1))
    if (id === 'eisenhower-matrix') {
      task.priority = [90, 75, 35, 15][i]
      task.urgency = i % 2 ? 'later' : 'urgent'
    } else {
      task.startDate = dayAfter(first, from)
      task.dueDate = dayAfter(first, to)
    }
    if (owner !== undefined && group) task.assigneeIds = [plan.people[owner].id]
    if (minutes !== undefined) task.effortMinutes = minutes
    task.dependsOn = parents.map((n) => 'work-' + (n + 1))
    if (id === 'final-exam-study-plan' && i === 2)
      task.subtasks = [
        {
          id: 'practice',
          kind: 'slider',
          title: t('Practice questions', 'Câu luyện tập'),
          steps: 40,
          value: 0,
          unit: t('questions', 'câu'),
        },
        {
          id: 'review',
          kind: 'check',
          title: t('Check the mistakes', 'Soát lỗi sai'),
          steps: 1,
          value: 0,
        },
      ]
    return task
  })
  if (!assignments && id !== 'eisenhower-matrix') {
    const exhibition = id === 'deadline-simulator' || id === 'gantt-chart-maker'
    const item = exhibition ? plan.tasks[3] : plan.tasks.at(-1)!
    plan.milestones = [
      {
        id: 'delivery',
        periodId,
        taskIds: [item.id],
        name: item.title,
        criteria: item.title,
        dueDate: item.dueDate,
      },
    ]
  }
  return plan
}

// Dates move together. The exam itself is the first day after revision.
export function shiftPlan(plan: ProjectPlan, start: string): ProjectPlan {
  if (!validDate(start)) throw Error('invalid_date')
  const n = dayNumber(start) - dayNumber(plan.project.startDate)
  const span = <T extends { startDate: string; endDate: string }>(p: T) => ({
    ...p,
    startDate: dayAfter(p.startDate, n),
    endDate: dayAfter(p.endDate, n),
  })
  return {
    ...plan,
    project: span(plan.project),
    periods: plan.periods.map(span),
    tasks: plan.tasks.map((task) => ({
      ...task,
      ...(task.startDate ? { startDate: dayAfter(task.startDate, n) } : {}),
      dueDate: task.dueDate && dayAfter(task.dueDate, n),
    })),
    milestones: plan.milestones.map((m) => ({
      ...m,
      dueDate: m.dueDate && dayAfter(m.dueDate, n),
    })),
  }
}
export function parseInput(text: string, lang: ToolLang, title: string, strict = false) {
  const t = translator(lang)
  const answer = fromAnswer(text)
  const input = text.trim()
  if (!input) return { error: '' }
  // A mixed list is just as usable in the AI planner as in Quick Start.
  // Keep a single, unmarked line in the reply editor rather than quietly
  // turning unstructured AI prose into a project.
  const candidate = taskCandidate(text, true)
  const list =
    candidate &&
    (!strict ||
      candidate.text.includes('\n') ||
      /^(?:(?:[-*+•]|\d+[.)]|\[[ xX]\])\s+|[☑✅✔✓☐])/u.test(candidate.text))
      ? candidate
      : null
  if (
    answer ||
    looksLikePlanJson(text) ||
    (!list && /^(?:\{|\[(?![ xX]\]\s)|\x60{3}json)/.test(input))
  ) {
    const parsed = parseProjectPlanJson(answer ?? input)
    if (parsed.plan)
      return {
        plan: parsed.plan,
        json: true,
        warnings: parsed.issues.filter((i) => i.severity === 'warning').length,
      }
    const issue = parsed.issues.find((i) => i.severity === 'error')
    return {
      error: issue
        ? (issue.path ? issue.path + ' · ' : '') + t.issue(issue.message)
        : t('Nội dung không phải JSON hợp lệ.'),
    }
  }
  if (
    !list &&
    (/\x60{3}json\b/i.test(input) || /"(?:schemaVersion|periods|tasks)"\s*:/.test(input))
  )
    return { error: t('Nội dung không phải JSON hợp lệ.') }
  if (!list)
    return {
      error:
        lang === 'vi'
          ? 'Mỗi dòng một việc. Nếu chỉ có một việc, thêm dấu gạch đầu dòng.'
          : 'Paste one task per line. For a single task, start with a bullet.',
    }
  const result = quickPlan(
    lang,
    title.trim() || list.heading || toolName('markdown-to-project', lang),
    list.text,
  )
  return 'message' in result
    ? { error: result.message }
    : { plan: result.plan, json: false, warnings: 0 }
}
export function changeTitle(item: PlanTask, title: string): PlanTask {
  return {
    ...item,
    title,
    description: item.description === item.title ? title : item.description,
    definitionOfDone: item.definitionOfDone === item.title ? title : item.definitionOfDone,
  }
}
export function removeRow(plan: ProjectPlan, id: string) {
  return {
    ...plan,
    tasks: plan.tasks
      .filter((task) => task.id !== id)
      .map((task) => ({
        ...task,
        dependsOn: task.dependsOn.filter((key) => key !== id),
      })),
    milestones: plan.milestones
      .map((m) => ({ ...m, taskIds: m.taskIds.filter((key) => key !== id) }))
      .filter((m) => m.taskIds.length > 0),
  }
}
export function suggestDate(plan: ProjectPlan, id: string, date: string, cascade: boolean) {
  const original = plan.tasks.find((t) => t.id === id)
  if (!original || !validDate(date) || (original.startDate && date < original.startDate)) return
  const task = { ...original, dueDate: date }
  const preview = previewDates(plan, task, cascade)
  if (!preview.option) return
  const result = applyDates(plan, task, cascade)
  return { plan: result, preview }
}

export function checkPlan(plan: ProjectPlan, lang: ToolLang) {
  const result = validateProjectPlan(plan)
  const issue = result.issues.find((i) => i.severity === 'error')
  return issue ? translator(lang).issue(issue.message) : ''
}

// Only an explicit save can create a local project. A quota error while
// remembering its view must never send the user to a different active board.
export function keepToolPlan(storage: Storage, plan: ProjectPlan, view: View) {
  const id = crypto.randomUUID()
  const saved = saveEntry(storage, { id, revision: 0, updated: 0, sample: false, plan })
  try {
    if (view !== 'list')
      saveLocalOverride(storage, overrideKey(id), null, { layout: { start: view, [view]: true } })
    storage.setItem(ACTIVE_KEY, id)
    if (storage.getItem(ACTIVE_KEY) === id) return { saved, screen: 'board' }
  } catch {
    /* The new copy remains in Projects. */
  }
  return { saved, screen: 'projects' }
}
