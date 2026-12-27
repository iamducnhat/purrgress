import type { Procedure, ProjectPlan } from '@/lib/types'
import { attachmentTargets } from '@/lib/batch'
import { metrics } from '@/lib/subtasks'
import type { reviewChanges } from '@/lib/changes'
import { useLanguage } from '../Language'
import { FlowPicker } from '../workflow/TaskProcedure'
import { Steps } from '../workflow/Steps'
import { ArrowRight } from 'lucide-react'

export function Batch({
  plan,
  scope,
  stage,
}: {
  plan: ProjectPlan
  scope: string[]
  stage: (ids: string[], workflow: Procedure, template: string) => void
}) {
  const t = useLanguage()
  const { ready, manual, finished } = attachmentTargets(plan, scope)
  return (
    <div className="pa-stack pa-batch">
      <p>
        {t(
          'Mỗi việc có một bản quy trình riêng. Các bước mới bắt đầu từ 0, phần đã làm vẫn giữ nguyên.',
        )}
      </p>
      {manual.length > 0 && (
        <div className="pa-excluded">
          <p>
            {t(
              'Các việc sau đang làm nhưng chưa đo tiến độ. Muốn gắn quy trình, hãy mở từng việc và chọn “Sửa công việc”.',
            )}
          </p>
          <ul>
            {manual.map((task) => (
              <li key={task.id}>{task.title}</li>
            ))}
          </ul>
        </div>
      )}
      {finished.length > 0 && <small>{t('Việc đã xong sẽ giữ nguyên.')}</small>}
      {ready.length > 0 ? (
        <FlowPicker
          applyText={t('Xem thay đổi') + ' · ' + t('{0} việc', ready.length)}
          attach={(workflow, template) =>
            stage(
              ready.map((task) => task.id),
              workflow,
              template,
            )
          }
        />
      ) : (
        <p role="status">{t('Chọn ít nhất một việc chưa bắt đầu hoặc đã có mục theo dõi.')}</p>
      )}
    </div>
  )
}

type Preview = ReturnType<typeof reviewChanges>
export function BatchImpact({ procedure, preview }: { procedure: Procedure; preview: Preview }) {
  const t = useLanguage()
  return (
    <div className="pa-stack pa-batch-impact">
      <p>
        {t(
          'Các bước dưới đây được thêm vào từng việc. Tỷ lệ có thể giảm vì mỗi việc có thêm mục cần làm.',
        )}
      </p>
      <Steps {...procedure} compact />
      <ul className="pa-targets">
        {preview.changes.map(({ before, after }) => {
          const current = metrics(before?.subtasks ?? [], before?.workflow)
          const next = metrics(after.subtasks ?? [], after.workflow)
          return (
            <li key={after.id}>
              <div>
                <strong>{after.title}</strong>
                <small>{preview.plan.periods.find((p) => p.id === after.periodId)?.label}</small>
              </div>
              <div className="pa-numbers">
                <span>
                  {current.total
                    ? current.done + '/' + current.total + ' · ' + current.percent + '%'
                    : t('Chưa làm')}
                </span>
                <ArrowRight size={14} aria-hidden="true" />
                <strong>
                  {next.done}/{next.total} · {next.percent}%
                </strong>
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
