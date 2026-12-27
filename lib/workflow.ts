import type { PlanTask, Procedure, Subtask, Workflow, WorkflowNode } from './types.ts'

// Choice values are answers, never fractions. Zero always means unanswered.
export function complete(p: Subtask) {
  return p.kind === 'choice' ? p.value > 0 : p.value === p.steps
}
export function invalidControl(p: Subtask) {
  if (p.minutes !== undefined && p.weight !== undefined) return true
  if (p.kind !== 'choice') return p.options !== undefined
  return (
    p.steps !== 2 ||
    !p.options ||
    p.options.length !== 2 ||
    !p.options.every((s) => s.trim()) ||
    p.options[0].trim() === p.options[1].trim() ||
    !!p.unit
  )
}

// The order within each chain supplies the ordinary "next step" edges.
// Explicit prerequisites can join any number of chains. Never infer edges
// between adjacent rows that happen to belong to different chains.
export function nodeParents(flow: Workflow) {
  const tail = new Map<string, string>()
  const parents = new Map<string, string[]>()
  for (const node of flow.nodes) {
    const last = tail.get(node.chainId)
    const edges = new Set(last ? [last, ...node.dependsOn] : node.dependsOn)
    if (node.when) edges.add(node.when.step)
    parents.set(node.id, [...edges])
    tail.set(node.chainId, node.id)
  }
  return parents
}

export function inspectFlow(flow: Workflow, items: Subtask[]) {
  const parts = new Map(items.map((item) => [item.id, item]))
  const parents = nodeParents(flow)
  const nodes = new Map(flow.nodes.map((node) => [node.id, node]))
  const owners = new Set(flow.nodes.flatMap((node) => node.partIds))
  const done = new Set<string>()
  const started = new Set<string>()
  for (const node of flow.nodes) {
    if (node.partIds.some((id) => (parts.get(id)?.value ?? 0) > 0)) started.add(node.id)
    if (node.partIds.every((id) => parts.has(id) && complete(parts.get(id)!))) done.add(node.id)
  }
  // A skipped step contributes no progress. A common step after two
  // branches still waits for all work on the chosen path, through skips.
  const skipped = new Set<string>()
  const conditional = flow.nodes.filter((n) => n.when)
  for (let i = 0; i < conditional.length; i++) {
    const count = skipped.size
    for (const n of conditional) {
      const { step, answer } = n.when!
      const input = nodes.get(step)
      const choice = input && parts.get(input.partIds[0])
      if (skipped.has(step) || (choice?.value && choice.value !== answer)) skipped.add(n.id)
    }
    if (skipped.size === count) break
  }
  const needed = new Map<string, Set<string>>()
  function required(id: string) {
    const cached = needed.get(id)
    if (cached) return cached
    const visit = new Set(parents.get(id))
    const result = new Set<string>()
    for (const parent of visit) {
      if (skipped.has(parent)) {
        for (const ancestor of parents.get(parent) ?? []) visit.add(ancestor)
      } else result.add(parent)
    }
    needed.set(id, result)
    return result
  }
  return {
    done,
    skipped,
    started,
    parents,
    nodes,
    independent: items.filter((p) => !owners.has(p.id)),
    condition(node: WorkflowNode) {
      const rule = node.when && nodes.get(node.when.step)
      const answer = node.when && rule && parts.get(rule.partIds[0])?.options?.[node.when.answer - 1]
      return { rule, answer }
    },
    parts: (node: WorkflowNode) => node.partIds.map((id) => parts.get(id)!).filter(Boolean),
    waiting: (id: string) =>
      [...required(id)]
        .filter((key) => !done.has(key))
        .map((key) => nodes.get(key)!)
        .filter(Boolean),
    holding: (id: string) => flow.nodes.filter((n) => started.has(n.id) && required(n.id).has(id)),
  }
}

export function activeItems(items: Subtask[], flow?: Workflow) {
  if (!flow?.nodes.some((n) => n.when)) return items
  const { skipped } = inspectFlow(flow, items)
  const excluded = new Set(flow.nodes.flatMap((n) => (skipped.has(n.id) ? n.partIds : [])))
  return items.filter((p) => !excluded.has(p.id))
}

// Called after structural validation, and by the editor before it commits a change.
export function flowIssue(flow: Workflow, items: Subtask[]) {
  const chains = new Set(flow.chains.map((c) => c.id))
  const used = new Set(flow.nodes.map((n) => n.chainId))
  const parts = new Set(items.map((p) => p.id))
  const owned = new Set<string>()
  const state = inspectFlow(flow, items)
  if (
    chains.size !== flow.chains.length ||
    state.nodes.size !== flow.nodes.length ||
    parts.size !== items.length
  )
    return 'workflow_duplicate'
  if (
    chains.size !== used.size ||
    !chains.size ||
    !flow.nodes.length ||
    [...used].some((key) => !chains.has(key))
  )
    return 'workflow_chain'
  if (items.some(invalidControl)) return 'workflow_choice'
  for (const node of flow.nodes) {
    if (node.when) {
      const trigger = state.nodes.get(node.when.step)
      if (
        !trigger ||
        trigger.partIds.length !== 1 ||
        state.parts(trigger)[0]?.kind !== 'choice' ||
        ![1, 2].includes(node.when.answer)
      )
        return 'workflow_choice'
    }
    if (!node.partIds.length) return 'workflow_part'
    for (const id of node.partIds) {
      if (!parts.has(id) || owned.has(id)) return 'workflow_part'
      owned.add(id)
    }
    if (
      node.dependsOn.some((id) => !state.nodes.has(id)) ||
      new Set(node.dependsOn).size !== node.dependsOn.length
    )
      return 'workflow_reference'
  }
  const visiting = new Set<string>(),
    visited = new Set<string>()
  function cycles(id: string): boolean {
    if (visiting.has(id)) return true
    if (visited.has(id)) return false
    visiting.add(id)
    if (state.parents.get(id)?.some(cycles)) return true
    visiting.delete(id)
    visited.add(id)
    return false
  }
  if (flow.nodes.some((n) => cycles(n.id))) return 'workflow_cycle'
  if ([...state.started].some((id) => state.skipped.has(id) || state.waiting(id).length))
    return 'workflow_blocked'
  return null
}
export const flowErrors = {
  workflow_choice: 'Chọn một bước có hai câu trả lời khác nhau.',
  workflow_duplicate: 'Hai bước, nhánh hoặc mục kiểm tra trùng mã.',
  workflow_chain: 'Mỗi nhánh cần có ít nhất một bước.',
  workflow_part: 'Mỗi bước cần ít nhất một mục kiểm tra riêng.',
  workflow_reference: 'Không tìm thấy bước cần làm trước.',
  workflow_cycle: 'Các bước đang chờ lẫn nhau. Hãy bỏ một điều kiện hoặc đổi thứ tự.',
  workflow_blocked: 'Hãy hoàn tất bước trước hoặc đặt lại tiến độ của các bước sau.',
} as const

export const flowId = () => 'w-' + crypto.randomUUID()
export function copyProcedure(
  { workflow, subtasks }: Procedure,
  id: () => string = flowId,
): Procedure {
  const chains = new Map(workflow.chains.map((c) => [c.id, id()]))
  const nodes = new Map(workflow.nodes.map((n) => [n.id, id()]))
  const parts = new Map(subtasks.map((p) => [p.id, id()]))
  return {
    workflow: {
      title: workflow.title,
      chains: workflow.chains.map((c) => ({ ...c, id: chains.get(c.id)! })),
      nodes: workflow.nodes.map((node) => ({
        ...node,
        id: nodes.get(node.id)!,
        chainId: chains.get(node.chainId)!,
        partIds: node.partIds.map((p) => parts.get(p)!),
        dependsOn: node.dependsOn.map((p) => nodes.get(p)!),
        ...(node.when && { when: { ...node.when, step: nodes.get(node.when.step)! } }),
      })),
    },
    subtasks: subtasks.map((p) => ({ ...p, id: parts.get(p.id)!, value: 0 })),
  }
}

// Keep the branch name in dependency labels unambiguous when the same
// library item is reused on a task or inside a bundle. Preserve placeholders
// and whole Unicode code points when making room for the suffix.
export function distinctBranches(current: Workflow['chains'], added: Workflow['chains']) {
  const names = new Set(current.map((c) => c.title))
  return added.map((branch) => {
    let title = branch.title
    for (let n = 2; names.has(title); n++) {
      const suffix = ' (' + n + ')'
      const start = branch.title.slice(0, 160 - suffix.length).replace(/[\uD800-\uDBFF]$/u, '')
      const cut = start.lastIndexOf('{{')
      const safe = cut > start.lastIndexOf('}}') ? start.slice(0, cut) : start
      title = safe.trimEnd() + suffix
    }
    names.add(title)
    return title === branch.title ? branch : { ...branch, title }
  })
}
// Appending is lossless. Progress on an attached copy never edits its template.
export function attachProcedure(
  task: PlanTask,
  procedure: Procedure,
  id: () => string = flowId,
): PlanTask {
  if (task.status === 'done') throw new Error('finished')
  const extra = copyProcedure(procedure, id)
  const existing = task.workflow
  extra.workflow.chains = distinctBranches(existing?.chains ?? [], extra.workflow.chains)
  const workflow = existing
    ? {
        title: existing.title,
        chains: [...existing.chains, ...extra.workflow.chains],
        nodes: [...existing.nodes, ...extra.workflow.nodes],
      }
    : extra.workflow
  const subtasks = [...(task.subtasks ?? []), ...extra.subtasks]
  if (subtasks.length > 100 || workflow.chains.length > 16 || flowIssue(workflow, subtasks))
    throw new Error('workflow_invalid')
  return {
    ...task,
    workflow,
    subtasks,
    status: subtasks.some((p) => p.value > 0) ? 'in_progress' : 'todo',
  }
}

export function extractProcedure(task: PlanTask): Procedure {
  if (!task.workflow) throw new Error('missing_workflow')
  const partIds = new Set(task.workflow.nodes.flatMap((node) => node.partIds))
  return {
    workflow: structuredClone(task.workflow),
    subtasks: (task.subtasks ?? [])
      .filter((p) => partIds.has(p.id))
      .map((p) => ({ ...p, value: 0 })),
  }
}
