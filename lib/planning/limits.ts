import type { ProjectPlan } from '../types'

// Limits for integrated draft generation only. Manual work and agent imports have their own contract.
const caps = { people: 12, periods: 24, goals: 6, milestones: 6 } as const

export function plannerLimits(base: ProjectPlan | null, constraints: string, excerpts: string) {
  const textLimit = 5000
  const textExcess = Math.max(0, constraints.length + excerpts.length - textLimit)
  const groups = (Object.keys(caps) as (keyof typeof caps)[])
    .filter((key) => base && base[key].length > caps[key])
    .map((key) => ({ key, max: caps[key] }))
  return { textLimit, textExcess, groups, exceeds: textExcess > 0 || groups.length > 0 }
}
