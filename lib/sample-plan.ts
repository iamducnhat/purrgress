import photoPlan from '../contracts/examples/tracking.json' with { type: 'json' }
import launchPlan from '../contracts/examples/product-hunt.json' with { type: 'json' }
import { advance, replaceTask } from './subtasks.ts'
import type { ProjectPlan } from './types.ts'

export const SAMPLE_PLAN = photoPlan as ProjectPlan
export const LAUNCH_PLAN = launchPlan as ProjectPlan

// Only the built-in permission task can change through the tour URL.
export function permissionExample(plan: ProjectPlan, approved: boolean): ProjectPlan {
  const task = plan.tasks.find((t) => t.id === 'xac-nhan')
  if (!task || !approved) return plan
  return replaceTask(plan, { ...task, status: 'done' })
}

// Only the steps of the built-in paper test can travel from the tour to the
// sample. Ignore an invalid set as a whole, and never accept project text.
export function progressExample(paper: string | null = null) {
  const target = SAMPLE_PLAN.tasks.find(
    (t) =>
      !t.dependsOn.length &&
      t.subtasks?.some((p) => p.kind === 'slider') &&
      t.subtasks.some((p) => p.kind === 'check'),
  )
  const scale = target?.subtasks?.find((p) => p.kind === 'slider')
  const checkbox = target?.subtasks?.find((p) => p.kind === 'check')
  if (!target?.subtasks || !scale || !checkbox) return null
  if (paper !== null) {
    const items = target.subtasks
    if (paper.length > items.length * 7 - 1) return null
    const values = paper.split(',', items.length + 1)
    if (
      values.length !== items.length ||
      values.some((n, i) => !/^(0|[1-9]\d{0,5})$/.test(n) || Number(n) > items[i].steps)
    )
      return null
    const task = items.reduce(
      (current, part, i) => advance(current, part.id, Number(values[i])),
      target,
    )
    return { plan: replaceTask(SAMPLE_PLAN, task), taskId: target.id }
  }
  const partial = advance(target, scale.id, Math.floor(scale.steps / 2))
  return { plan: replaceTask(SAMPLE_PLAN, advance(partial, checkbox.id, 1)), taskId: target.id }
}

// The Gantt tour uses a scheduled copy of the same photo-book example.
export function scheduleExample(): ProjectPlan {
  const starts: Record<string, string> = {
    'tuyen-anh': '01',
    'xac-nhan': '03',
    giay: '02',
    'chot-anh': '06',
    chuthich: '08',
    'mau-trang': '08',
    pdf: '12',
    'in-thu': '15',
    duyet: '18',
    nhan: '22',
    tang: '27',
  }
  return {
    ...SAMPLE_PLAN,
    schemaVersion: '1.2',
    tasks: SAMPLE_PLAN.tasks.map((t) =>
      starts[t.id] && t.dueDate ? { ...t, startDate: t.dueDate.slice(0, 8) + starts[t.id] } : t,
    ),
  }
}
