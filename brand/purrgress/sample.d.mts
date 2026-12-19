import type { ProjectPlan } from '../../lib/types'
export type Finish = 'period' | 'project'
export function completion(before: ProjectPlan, after: ProjectPlan, taskId?: string): Finish | null
export function sample(plan: ProjectPlan, mode: Finish): ProjectPlan
export function targetPeriod(plan: ProjectPlan, mode: Finish): string | undefined
