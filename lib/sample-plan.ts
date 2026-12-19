import photoPlan from '../contracts/examples/tracking.json'
import { advance, replaceTask } from './subtasks'
import type { ProjectPlan } from './types'

export const SAMPLE_PLAN = photoPlan as ProjectPlan

// A direct link into a partially complete example, separate from the blank
// starting values in the normal demo and the downloadable JSON.
export function progressExample() {
  const target = SAMPLE_PLAN.tasks.find(
    (t) =>
      !t.dependsOn.length &&
      t.subtasks?.some((p) => p.kind === 'slider') &&
      t.subtasks.some((p) => p.kind === 'check'),
  )
  const scale = target?.subtasks?.find((p) => p.kind === 'slider')
  const checkbox = target?.subtasks?.find((p) => p.kind === 'check')
  if (!target || !scale || !checkbox) return null
  const partial = advance(target, scale.id, Math.floor(scale.steps / 2))
  return { plan: replaceTask(SAMPLE_PLAN, advance(partial, checkbox.id, 1)), taskId: target.id }
}
