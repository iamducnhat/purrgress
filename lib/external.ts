import type { PlanIssue, ProjectPlan } from './types'
import { basicPlan, type Brief } from './intake.ts'

// Diagnose the reply in the same chat without copying project content into
// a fresh message. A malformed JSON key can itself contain private text.
const keys = new Set((
  'schemaVersion project name objective successCriteria language timeZone startDate endDate cadence ' +
  'people id role capacityMinutesPerWeek goals periods label milestones periodId criteria dueDate ' +
  'taskIds tasks title description goalId priority status assigneeIds dependsOn inputs outputs details ' +
  'definitionOfDone effortMinutes subtasks kind unit group steps value'
).split(' '))

export function repairText(issues: PlanIssue[]) {
  const lines = issues.filter((i) => i.severity === 'error').slice(0, 20).map((issue) => {
    const path = issue.path.split('/').slice(1).map((key) =>
      keys.has(key) || /^\d{1,5}$/.test(key) ? key : '?',
    )
    // Messages are fixed validator strings. Only the field path can contain a user key.
    return '- /' + path.join('/') + '  ' + issue.message
  })
  return [
    'Hãy sửa tệp Project Plan bạn vừa tạo cho Purrgress. Giữ nguyên nội dung, ID và lịch đã chốt ở những phần không liên quan.',
    'Các chỉ số trong mảng bắt đầu từ 0. Dấu ? thay cho tên trường lạ. Nếu có subtasks, dùng schemaVersion "1.1".',
    ...lines,
    'Kiểm tra lại toàn bộ tệp rồi trả về đúng một đối tượng JSON hoàn chỉnh, không kèm Markdown hay lời giải thích.',
  ].join('\n')
}

function canonical(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']'
  if (typeof value !== 'object' || value === null) return JSON.stringify(value)
  const source = value as Record<string, unknown>
  return '{' + Object.keys(source).sort().map((k) => JSON.stringify(k) + ':' + canonical(source[k])).join(',') + '}'
}

// A valid JSON response can still change an agreed date or invent a teammate.
// Surface differences as review notes. The person decides whether to accept them.
export function briefChanges(brief: Brief | null, plan: ProjectPlan): string[] {
  if (!brief) return []
  let expected: ProjectPlan
  try {
    expected = basicPlan(brief)
  } catch {
    return ['Chưa đối chiếu được lịch. Kiểm tra ngày và các kỳ trước khi lưu.']
  }
  const notes: string[] = []
  const a = expected.project
  const b = plan.project
  if (a.startDate !== b.startDate || a.endDate !== b.endDate)
    notes.push('Lịch đã chọn là ' + a.startDate + ' – ' + a.endDate + '. Tệp ghi ' + b.startDate + ' – ' + b.endDate + '.')
  if (a.timeZone !== b.timeZone) notes.push('Múi giờ đã đổi từ ' + a.timeZone + ' sang ' + b.timeZone + '.')
  if (a.language !== b.language) notes.push('Ngôn ngữ khác với lựa chọn ban đầu.')
  if (a.name !== b.name || a.objective !== b.objective || canonical(a.successCriteria) !== canonical(b.successCriteria))
    notes.push('Tên, mô tả hoặc tiêu chí hoàn thành đã thay đổi.')
  if (a.cadence !== b.cadence || canonical(expected.periods) !== canonical(plan.periods))
    notes.push('Các kỳ trong tệp khác với lịch bạn đã chia.')
  if (canonical(expected.people) !== canonical(plan.people))
    notes.push('Kiểm tra lại thành viên, vai trò và thời gian mỗi người có thể dành cho dự án.')
  if (canonical(expected.goals) !== canonical(plan.goals)) notes.push('Danh sách mục tiêu có thay đổi.')
  const fixed = (p: ProjectPlan) => p.milestones.map((m) => ({ ...m, taskIds: [] }))
  if (canonical(fixed(expected)) !== canonical(fixed(plan))) notes.push('Mốc bàn giao khác với những gì bạn đã chọn.')
  return notes
}
