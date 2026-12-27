import type { Workflow, WorkflowNode, ProjectPlan, Procedure, PlanTask, Subtask } from './types.ts'
import { fromTemplate } from './planner-tools.ts'
import { validateProjectPlan } from './plan-validation.ts'
import { stable } from './changes.ts'
import { replaceTask } from './subtasks.ts'

type Change = {
  id: string
  kind: 'text' | 'addTask' | 'step' | 'addSteps'
  task: string
  label: string
  before: string
  after: string
  apply: (plan: ProjectPlan) => ProjectPlan
}
const content = (...v: (string | undefined)[]) => v.filter(Boolean).join('\n')
const instruction = (n: WorkflowNode) =>
  content(n.title, n.instructions, n.input, n.output, n.criteria)
function updateStep(previous: WorkflowNode, from: WorkflowNode) {
  const next = { ...previous, title: from.title, instructions: from.instructions }
  for (const key of ['input', 'output', 'criteria'] as const) {
    if (from[key] === undefined) delete next[key]
    else next[key] = from[key]
  }
  return next
}
const brief = (t: PlanTask) => content(t.title, t.description, t.definitionOfDone)
const unique = <T>(a: T[]) => (a.length === 1 ? a[0] : undefined)

// A comparison is always against a board the reader selected explicitly.
// Existing tasks keep their deadlines, people, dependencies and progress.
// A new condition must never silently change the meaning of an old answer.
export function updateChoices(
  plan: ProjectPlan,
  incoming: ProjectPlan | Procedure,
  target?: string,
) {
  const changes: Change[] = []
  let skipped = 0
  const byId = new Map(plan.tasks.map((x) => [x.id, x]))
  const add = (change: Omit<Change, 'id'>) =>
    changes.push({ ...change, id: String(changes.length) })
  function patch(t: PlanTask, edit: (current: PlanTask) => PlanTask) {
    return (p: ProjectPlan) => replaceTask(p, edit(p.tasks.find((a) => a.id === t.id)!))
  }
  // A procedure is copied with fresh IDs. Pair older copies only where
  // a branch and a step can both be identified unambiguously.
  function procedure(task: PlanTask, flow: Workflow, parts: Subtask[], direct: boolean) {
    const old = task.workflow
    const chains = old?.chains ?? []
    const nodes = old?.nodes ?? []
    const ids = new Set([...chains, ...nodes, ...(task.subtasks ?? [])].map((x) => x.id))
    let next = 0
    const fresh = () => {
      let id = ''
      do {
        id = 'update-' + ++next
      } while (ids.has(id))
      ids.add(id)
      return id
    }
    const allocateId = (id: string) => {
      if (!direct || ids.has(id)) return fresh()
      ids.add(id)
      return id
    }
    const matched = new Map<string, WorkflowNode>()
    const names = new Map<string, string>()
    const newChains: Workflow['chains'] = []
    for (const c of flow.chains) {
      const match = direct
        ? chains.find((x) => x.id === c.id)
        : unique(chains.filter((x) => x.title === c.title))
      if (!match && chains.some((x) => x.title === c.title)) {
        skipped++
        return
      }
      if (!match) newChains.push({ ...c, id: allocateId(c.id) })
      names.set(c.id, match?.id ?? newChains.at(-1)!.id)
    }
    const known = new Set<string>()
    for (const step of flow.nodes) {
      const match = direct
        ? nodes.find((x) => x.id === step.id)
        : unique(
            nodes.filter((x) => x.chainId === names.get(step.chainId) && x.title === step.title),
          )
      if (match) {
        if (known.has(match.id)) {
          skipped++
          return
        }
        known.add(match.id)
        matched.set(step.id, match)
      }
    }
    if (!direct && !matched.size) {
      skipped++
      return
    }
    const added = flow.nodes.filter((n) => !matched.has(n.id))
    const seen = new Set<string>()
    let canExtend = true
    for (const s of flow.nodes) {
      const prev = matched.get(s.id)
      if (!prev) {
        seen.add(s.chainId)
        continue
      }
      if (seen.has(s.chainId)) canExtend = false
      if (instruction(prev) === instruction(s)) continue
      add({
        kind: 'step',
        task: task.id,
        label: task.title,
        before: instruction(prev),
        after: instruction(s),
        apply: patch(task, (current) => ({
          ...current,
          workflow: {
            ...current.workflow!,
            nodes: current.workflow!.nodes.map((n) => (n.id === prev.id ? updateStep(n, s) : n)),
          },
        })),
      })
    }
    if (!added.length) return
    if (!canExtend) {
      skipped += added.length
      return
    }
    const idMap = new Map(flow.nodes.map((n) => [n.id, matched.get(n.id)?.id ?? allocateId(n.id)]))
    const addParts: Subtask[] = []
    const additions = added.map((n) => {
      const remap = (key: string) => idMap.get(key)!
      return {
        ...n,
        id: remap(n.id),
        chainId: names.get(n.chainId)!,
        dependsOn: n.dependsOn.map(remap),
        ...(n.when && { when: { step: remap(n.when.step), answer: n.when.answer } }),
        partIds: n.partIds.map((id) => {
          const source = parts.find((p) => p.id === id)!
          const clone = { ...source, id: allocateId(id), value: 0 }
          addParts.push(clone)
          return clone.id
        }),
      }
    })
    // Every new step is one unit so cross-chain dependencies stay together.
    add({
      kind: 'addSteps',
      task: task.id,
      label: task.title,
      before: '',
      after: additions.map(instruction).join('\n\n'),
      apply: patch(task, (current) => ({
        ...current,
        workflow: {
          title: current.workflow?.title ?? flow.title,
          chains: [...(current.workflow?.chains ?? []), ...newChains],
          nodes: [...(current.workflow?.nodes ?? []), ...additions],
        },
        subtasks: [...(current.subtasks ?? []), ...addParts],
      })),
    })
  }
  if ('project' in incoming) {
    const aligned = fromTemplate(incoming, incoming.project.name, plan.project.startDate)
    if (!aligned.tasks.some((x) => byId.has(x.id))) return { changes, skipped: 0, matched: false }
    for (const task of aligned.tasks) {
      const prev = byId.get(task.id)
      if (!prev) {
        if (
          !plan.periods.some((p) => p.id === task.periodId) ||
          !plan.goals.some((g) => g.id === task.goalId) ||
          task.assigneeIds.some((id) => !plan.people.some((p) => p.id === id))
        ) {
          skipped++
          continue
        }
        // The person using the template chooses assignees on their own board.
        const item = { ...task, assigneeIds: [] }
        add({
          kind: 'addTask',
          task: item.id,
          label: item.title,
          before: '',
          after: brief(item),
          apply: (p) => replaceTask(p, item),
        })
        continue
      }
      if (prev.status === 'done') {
        skipped++
        continue
      }
      if (brief(task) !== brief(prev)) {
        add({
          kind: 'text',
          task: prev.id,
          label: prev.title,
          before: brief(prev),
          after: brief(task),
          apply: patch(prev, (p) => ({
            ...p,
            title: task.title,
            description: task.description,
            definitionOfDone: task.definitionOfDone,
          })),
        })
      }
      if (task.workflow) procedure(prev, task.workflow, task.subtasks ?? [], true)
    }
  } else {
    const task = target && byId.get(target)
    if (!task || !task.workflow || task.status === 'done')
      return { changes, skipped: 0, matched: false }
    procedure(task, incoming.workflow, incoming.subtasks, false)
  }
  return { changes, skipped, matched: true }
}

export function applyUpdate(plan: ProjectPlan, options: Change[], keys: string[]) {
  if (!keys.length || keys.length !== new Set(keys).size) throw Error('empty')
  const allowed = new Set(keys)
  const list = options.filter((c) => allowed.has(c.id))
  if (list.length !== allowed.size) throw Error('stale')
  const after = list.reduce((p, c) => c.apply(p), plan)
  const valid = validateProjectPlan(after)
  if (!valid.plan) throw Error('invalid_template_update')
  for (const task of plan.tasks) {
    const updated = valid.plan.tasks.find((a) => a.id === task.id)
    if (
      !updated ||
      updated.status !== task.status ||
      (task.subtasks ?? []).some(
        (x) => stable(updated.subtasks?.find((y) => y.id === x.id)) !== stable(x),
      )
    ) {
      throw Error('unsafe_update')
    }
  }
  return valid.plan
}
