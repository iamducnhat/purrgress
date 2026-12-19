import type { ProjectPlan } from '../types'
import type { Coverage } from './proposal'

// Review links are suggestions for the reader. They never affect the graph,
// project progress or the completion state of a task. Match whole quantities
// and units, so "24 pages" does not select "124 pages" or "24 copies".
function units(text: string) {
  const entries = text
    .normalize('NFC')
    .toLowerCase()
    .match(/(?<![\p{L}\p{N}]|\d[.,])\d+(?:[.,]\d+)?[ \t\u00a0]+[\p{L}\p{M}]+(?![\p{L}\p{N}])/gu)
  return new Set((entries ?? []).map((el) => el.replace(/\s+/gu, ' ')))
}

export function suggestedEvidence(plan: ProjectPlan, suggestions: unknown): Coverage[] {
  const requirements = plan.project.successCriteria
  const matches =
    Array.isArray(suggestions) && suggestions.length === requirements.length ? suggestions : []
  const facts = plan.tasks.map((task) =>
    units(
      [task.title, task.definitionOfDone, ...task.outputs.flatMap((o) => [o.title, o.details])].join(
        '\n',
      ),
    ),
  )
  return requirements.map((criterion, i) => {
    const selected = new Set<string>()
    const refs: unknown = matches[i]
    if (Array.isArray(refs) && refs.length <= 3) {
      for (const n of refs) {
        if (Number.isSafeInteger(n) && n >= 1 && n <= plan.tasks.length)
          selected.add(plan.tasks[n - 1].id)
      }
    }
    // Missing or truncated model evidence must not manufacture task IDs.
    for (const key of units(criterion)) {
      const relevant = plan.tasks.filter((_, j) => facts[j].has(key))
      // Ambiguous mentions get no automatic link. The reader sees the model's
      // own suggestions and the original criterion instead.
      if (relevant.length === 1 && selected.size < 6) selected.add(relevant[0].id)
    }
    return { criterion, tasks: [...selected] }
  })
}
