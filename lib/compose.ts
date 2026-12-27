import { expression } from './formula.ts'
import { needsV14 } from './subtasks.ts'
import type { Subtask } from './types.ts'
import { attachProcedure, copyProcedure, distinctBranches } from './workflow.ts'
import {
  templateBody,
  templateLimit,
  inferFields,
  mapWords,
  readTemplate,
  type Template,
  type Field,
} from './templates.ts'

// Compare the definitions, not just the labels. Two inputs called "count"
// may drive different slider ranges, and a default belongs to the author.
function compatible(a: Field, b: Field) {
  return (
    a.type === b.type &&
    a.formula===undefined && b.formula===undefined &&
    a.label === b.label &&
    a.default === b.default &&
    JSON.stringify(a.options ?? []) === JSON.stringify(b.options ?? []) &&
    !!a.targets?.length === !!b.targets?.length
  )
}

// Bind logical variables once, before copying any workflow parts. Each copy
// then registers its own slider IDs with the same field in the outer template.
function parameters(draft: Template, incoming: Template) {
  if (incoming.kind === 'project') throw Error('procedure')
  readTemplate(incoming)
  const fields = inferFields(templateBody(draft), structuredClone(draft.fields))
  const shared: string[] = []
  const renamed = new Map<string, string>()
  const keys = new Set([...fields, ...incoming.fields].map((f) => f.key))
  const sliders = new Map<string, Field>()
  const added:Field[]=[]
  for (const field of incoming.fields) {
    const prior = fields.find((f) => f.key === field.key)
    let destination: Field
    if (prior && compatible(prior, field)) {
      shared.push(field.key)
      destination = prior
    } else {
      let key = field.key
      if (prior) {
        for (let i = 2; keys.has(key); i++) {
          const suffix = '_' + i
          key = field.key.slice(0, 48 - suffix.length) + suffix
        }
        renamed.set(field.key, key)
        keys.add(key)
      }
      destination = structuredClone(field)
      destination.key = key
      if (destination.targets) destination.targets = []
      fields.push(destination)
      added.push(destination)
    }
    for (const old of field.targets ?? []) sliders.set(old, destination)
  }
  if (fields.length > 40) throw Error('size_limit')
  for(const f of added)if(f.formula)f.formula=expression(f.formula).rename(renamed)
  const procedure = mapWords(incoming.procedure, (text) =>
    text.replace(/\{\{\s*([A-Za-z][\w.-]{0,47})\s*\}\}/g, (token, key: string) =>
      renamed.has(key) ? '{{' + renamed.get(key) + '}}' : token,
    ),
  )
  function bind(parts: Subtask[], prefix = '') {
    for (const [i, part] of procedure.subtasks.entries()) {
      const target = sliders.get(part.id)
      if (!target) continue
      if (!target.targets || target.targets.length >= 100) throw Error('size_limit')
      target.targets.push(prefix + parts[i].id)
    }
  }
  return { fields, shared, renamed, procedure, bind }
}

export function appendTemplate(draft: Template, incoming: Template) {
  if (draft.kind === 'project' || incoming.kind === 'project') throw Error('procedure')
  const first = draft.procedure
  const { fields, shared, renamed, procedure: second, bind } = parameters(draft, incoming)
  if (
    first.workflow.chains.length + second.workflow.chains.length > 16 ||
    first.subtasks.length + second.subtasks.length > 100
  )
    throw Error('size_limit')
  const resolved = copyProcedure(second)
  resolved.workflow.chains = distinctBranches(first.workflow.chains, resolved.workflow.chains)
  bind(resolved.subtasks)
  const procedure = {
    workflow: {
      title: first.workflow.title,
      chains: [...first.workflow.chains, ...resolved.workflow.chains],
      nodes: [...first.workflow.nodes, ...resolved.workflow.nodes],
    },
    subtasks: [...first.subtasks, ...resolved.subtasks],
  }
  const template: Template = {
    ...draft,
    kind: 'bundle',
    procedure,
    fields: inferFields(procedure, fields),
  }
  return { template, shared, renamed, appended: resolved.workflow.nodes.map((n) => n.id) }
}

// Unlike a board attachment, composing a project template must preserve
// unresolved fields. Workflows in different tasks share answers, not progress.
export function appendToProject(draft: Template, incoming: Template, taskIds: string[]) {
  if (draft.kind !== 'project' || incoming.kind === 'project') throw Error('procedure')
  if (!Array.isArray(taskIds) || !taskIds.length || taskIds.length > 100) throw Error('size_limit')
  const selected = new Set(taskIds)
  const tasks = draft.plan.tasks
  if (
    selected.size !== taskIds.length ||
    tasks.filter((task) => selected.has(task.id)).length !== selected.size
  )
    throw Error('outside_scope')
  const { fields, shared, renamed, procedure, bind } = parameters(draft, incoming)
  const encoder = new TextEncoder()
  if (encoder.encode(JSON.stringify(procedure)).length * selected.size > templateLimit)
    throw Error('size_limit')
  const plan = {
    ...draft.plan,
    tasks: tasks.map((task) => {
      if (!selected.has(task.id)) return task
      if (task.status !== 'todo') throw Error('finished')
      const result = attachProcedure(task, procedure)
      bind(result.subtasks!.slice(task.subtasks?.length ?? 0), task.id + '.')
      return result
    }),
  }
  if(plan.tasks.some(needsV14)) plan.schemaVersion='1.4'
  const template = { ...draft, plan, fields: inferFields(plan, fields) }
  if (encoder.encode(JSON.stringify(template)).length > templateLimit) throw Error('size_limit')
  return { template, shared, renamed }
}

export type Join = { from: [number, string]; to: [number, string] }
// MCP callers pass source node IDs. Resolve them within each part before
// copying. Reusing the same source twice therefore remains unambiguous.
export function composeBundle(parts: Template[], joins: Join[], name: string, description: string) {
  if (parts.length < 2 || parts.length > 16 || joins.length > 100) throw Error('procedure')
  const maps: Map<string, string>[] = []
  const root = readTemplate(structuredClone(parts[0]))
  if (root.kind === 'project') throw Error('procedure')
  maps.push(new Map(root.procedure.workflow.nodes.map((n) => [n.id, n.id])))
  let current: Template = root
  for (const part of parts.slice(1)) {
    if (part.kind === 'project') throw Error('procedure')
    const { template, appended } = appendTemplate(current, part)
    current = template
    maps.push(new Map(part.procedure.workflow.nodes.map((n, i) => [n.id, appended[i]])))
  }
  if (current.kind !== 'bundle') throw Error('procedure')
  function key(c: [number, string]) {
    if (
      !Array.isArray(c) ||
      c.length !== 2 ||
      !Number.isSafeInteger(c[0]) ||
      typeof c[1] !== 'string'
    )
      throw Error('procedure')
    const id = maps[c[0]]?.get(c[1])
    if (!id) throw Error('procedure')
    return id
  }
  for (const join of joins) {
    if (!join || Object.keys(join).length !== 2) throw Error('procedure')
    const from = key(join.from),
      to = key(join.to)
    const step = current.procedure.workflow.nodes.find((n) => n.id === to)!
    if (!step.dependsOn.includes(from)) step.dependsOn.push(from)
  }
  current.name = name
  current.description = description
  current.procedure.workflow.title = name
  return readTemplate(current)
}
