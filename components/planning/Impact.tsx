import { ArrowRight, TriangleAlert } from 'lucide-react'
import { useLanguage } from '../Language'
import { workloadShift, type reviewChanges } from '@/lib/changes'
import { duration } from '@/lib/duration'
import type { ProjectPlan, PlanTask } from '@/lib/types'
import { Steps } from '../workflow/Steps'
import { score } from '@/lib/priority'
import { timeline } from '@/lib/timeline'

const fields: Record<keyof PlanTask, string> = {
  id: 'ID',
  title: 'Tiêu đề',
  description: 'Mô tả',
  definitionOfDone: 'Tiêu chí hoàn thành',
  assigneeIds: 'Phụ trách',
  startDate: 'Ngày bắt đầu',
  dueDate: 'Hạn',
  goalId: 'Mục tiêu',
  priority: 'Ưu tiên',
  urgency: 'Độ gấp',
  periodId: 'Kỳ',
  effortMinutes: 'Thời lượng',
  dependsOn: 'Cần xong trước',
  inputs: 'Đầu vào',
  outputs: 'Đầu ra',
  subtasks: 'Việc con',
  status: 'Trạng thái',
  workflow: 'Quy trình',
  repeat: 'Lặp lại',
}
type Reviewed = ReturnType<typeof reviewChanges>
export function Impact({ plan, preview }: { plan: ProjectPlan; preview: Reviewed }) {
  const t = useLanguage()
  const next = preview.plan
  const delta = workloadShift(plan, next)
  const tasks = new Map(next.tasks.map((task) => [task.id, task.title]))
  const person = (id: string) => plan.people.find((p) => p.id === id)?.name ?? id
  const period = (id: string) => plan.periods.find((p) => p.id === id)?.label ?? id
  const clock = (n: number) => duration(n, t.language)
  function describeLoad(tasks: number, minutes: number, missing: number) {
    if (!tasks) return t('Không có việc')
    return [tasks > missing && clock(minutes), missing > 0 && t('{0} việc chưa ước lượng', missing)]
      .filter(Boolean)
      .join(' · ')
  }
  const risk = timeline(next, next.tasks, { ...next.project, id: '' }).rows.filter(
    (r) =>
      r.late &&
      preview.changes.some(
        (c) => r.task.id === c.after.id || r.task.dependsOn.includes(c.after.id),
      ),
  )
  function describe(task: PlanTask | undefined, k: keyof PlanTask) {
    if (task && k === 'priority') return score(task.priority) + '/100'
    if (task && k === 'urgency')
      return task.urgency === 'urgent'
        ? t('Gấp')
        : task.urgency === 'later'
          ? t('Chưa gấp')
          : t('Theo hạn')
    if (!task || task[k] === undefined || task[k] === null) return '—'
    if ((k === 'startDate' || k === 'dueDate') && task[k])
      return new Intl.DateTimeFormat(t.language, { dateStyle: 'medium', timeZone: 'UTC' }).format(
        new Date(task[k]),
      )
    if (k === 'status')
      return t.message({ todo: 'Chưa làm', in_progress: 'Đang làm', done: 'Đã xong' }[task.status])
    if (k === 'periodId') return period(task.periodId)
    if (k === 'goalId') return plan.goals.find((g) => g.id === task.goalId)?.name ?? task.goalId
    if (k === 'effortMinutes') return clock(task.effortMinutes!)
    if (k === 'assigneeIds') return task.assigneeIds.map(person).join(', ') || t('Chưa phân công')
    if (k === 'dependsOn') return task.dependsOn.map((id) => tasks.get(id)).join(', ') || '—'
    if (k === 'inputs' || k === 'outputs')
      return task[k].map((item) => item.title + ' · ' + item.details).join('\n') || '—'
    if (k === 'subtasks')
      return (
        task.subtasks
          ?.map((p) => p.title + ' · ' + p.value + '/' + p.steps + (p.unit ? ' ' + p.unit : ''))
          .join('\n') || '—'
      )
    if (k === 'workflow') return task.workflow?.title ?? '—'
    return String(task[k])
  }
  return (
    <div className="pa-stack">
      {delta.length > 0 && (
        <section className="pa-shift">
          <h3>{t('Phân công trong kỳ')}</h3>
          <p>
            {t(
              'Tính cả việc đã xong. Nếu cùng làm một việc, mỗi người được tính một phần thời gian bằng nhau.',
            )}
          </p>
          {delta.map((a) => (
            <div data-overload={a.excessAfter > 0} key={a.person + '|' + a.period}>
              <strong>
                {person(a.person)} · {period(a.period)}
              </strong>
              <span>
                {a.tasksBefore === 0 && a.unknownAfter > 0 && a.unknownAfter === a.tasksAfter ? (
                  t('Nhận thêm {0} việc chưa ước lượng', a.unknownAfter)
                ) : (
                  <>
                    {describeLoad(a.tasksBefore, a.minutesBefore, a.unknownBefore)}{' '}
                    <ArrowRight size={13} />
                    {describeLoad(a.tasksAfter, a.minutesAfter, a.unknownAfter)}
                  </>
                )}
              </span>
              {(a.excessAfter > 0 || a.excessBefore > 0) && (
                <small>
                  {t('Vượt thời gian có thể dành')} · {clock(a.excessBefore)} →{' '}
                  {clock(a.excessAfter)}
                </small>
              )}
              {a.capacity !== null && <small>{t('Có thể dành {0}', clock(a.capacity))}</small>}
            </div>
          ))}
        </section>
      )}
      {risk.map((r) => (
        <div className="pa-callout" key={r.task.id}>
          <TriangleAlert size={16} />
          {r.task.title} · {t('Trùng lịch với việc cần xong trước')}
        </div>
      ))}
      {preview.issues.slice(0, 5).map((issue, i) => (
        <div className="pa-callout" key={i}>
          {t.issue(issue.message)}
        </div>
      ))}
      {preview.changes.map(({ before, after, keys }) => (
        <section className="pa-diff" key={after.id}>
          <h3>{before ? before.title : t('Công việc mới') + ' · ' + after.title}</h3>
          <dl>
            {keys
              .filter((k) => k !== 'id')
              .map((k) => (
                <div key={k}>
                  <dt>{t.message(fields[k])}</dt>
                  <dd>
                    {before && (
                      <>
                        <s>{describe(before, k)}</s>
                        <ArrowRight size={14} />
                      </>
                    )}
                    <span>{describe(after, k)}</span>
                  </dd>
                </div>
              ))}
          </dl>
          {keys.includes('workflow') && after.workflow && after.subtasks && (
            <Steps workflow={after.workflow} subtasks={after.subtasks} />
          )}
          {after.repeat && after.status === 'done' && (
            <p>{t('Việc lặp lại sẽ tạo lượt kế tiếp nếu còn trong lịch dự án.')}</p>
          )}
        </section>
      ))}
    </div>
  )
}
