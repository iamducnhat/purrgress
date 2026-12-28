import type { PlanTask } from '@/lib/types'
import { useLanguage } from '../Language'

// Use only the assignments in the visible project (or report snapshot).
// Activity and proof describe who acted, not how many tasks were assigned.
export function SharedCount({ tasks }: { tasks: Pick<PlanTask, 'status' | 'assigneeIds'>[] }) {
  const t = useLanguage()
  const finished = tasks.filter(task => task.status === 'done')
  const shared = finished.filter(task => task.assigneeIds.length > 1).length
  if (!shared) return null
  return (
    <span>
      {t('Đã xong {0} việc, trong đó có {1} việc chung. Mỗi người phụ trách đều được tính việc chung.',
        finished.length, shared)}{' '}
    </span>
  )
}
