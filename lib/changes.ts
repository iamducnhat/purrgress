import schema from '../contracts/changes.v1.schema.json' with { type: 'json' }
import type { PlanTask, ProjectPlan, TaskStatus, Procedure } from './types.ts'
import { conforms, parseData, validateProjectPlan } from './plan-validation.ts'
import { advance, replaceTask } from './subtasks.ts'
import { attachProcedure } from './workflow.ts'
import { validProcedure } from './templates.ts'
import { assessWorkload } from './workload.ts'

export type TaskUpdate = Partial<
  Omit<PlanTask, 'id' | 'workflow' | 'status' | 'repeat' | 'subtasks' | 'startDate' | 'urgency'>
> & { startDate?: string | null; urgency?: PlanTask['urgency'] | null }
export type Edit =
  | { taskId: string; set: TaskUpdate }
  | { taskId: string; attach: Procedure }
  | { taskId: string; progress: { status: TaskStatus } | { partId: string; value: number } }
  | { add: PlanTask }
export type Proposal = {
  format: 'purrgress.changes/1'
  base: string
  scope: string[]
  edits: Edit[]
  reason: string
}
export type Selection = {
  format: 'purrgress.selection/1'
  base: string
  scope: string[]
  snapshot: ProjectPlan
}
export const proposalLimit = 512 * 1024
export const changeSchema = schema
export function stable(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(stable).join(',') + ']'
  if (value !== null && typeof value === 'object')
    return (
      '{' +
      Object.entries(value)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([k, v]) => JSON.stringify(k) + ':' + stable(v))
        .join(',') +
      '}'
    )
  return JSON.stringify(value)
}
export async function fingerprint(plan: ProjectPlan) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(stable(plan)))
  return [...new Uint8Array(hash)].map((n) => n.toString(16).padStart(2, '0')).join('')
}
export function selection(
  plan: ProjectPlan,
  base: string,
  scope: string[],
  names = false,
): Selection {
  const selected = new Set(scope)
  const safe: ProjectPlan = {
    ...plan,
    project: { ...plan.project, name: 'Project', objective: '—', successCriteria: ['—'] },
    goals: plan.goals.map((g) => ({ ...g, successCriteria: '—' })),
    people: plan.people.map((p, i) => (names ? p : { ...p, name: 'Member ' + (i + 1), role: '—' })),
    milestones: [],
    tasks: plan.tasks.map((task, i) => {
      if (selected.has(task.id)) return task
      const masked = {
        ...task,
        title: 'Task ' + (i + 1),
        description: '—',
        definitionOfDone: '—',
        inputs: [],
        outputs: [],
      }
      delete masked.workflow
      delete masked.subtasks
      return masked
    }),
  }
  return readSelection({ format: 'purrgress.selection/1', base, scope, snapshot: safe })
}
export function readSelection(value: unknown): Selection {
  const c = value as Selection
  if (
    !c ||
    c.format !== 'purrgress.selection/1' ||
    Object.keys(c).length !== 4 ||
    !conforms(c.base, schema.properties.base) ||
    !conforms(c.scope, schema.properties.scope) ||
    !validateProjectPlan(c.snapshot).plan ||
    c.scope.some((id) => !c.snapshot.tasks.some((task) => task.id === id)) ||
    new TextEncoder().encode(JSON.stringify(c)).length > 2 * 1024 * 1024
  )
    throw Error('invalid_selection')
  return c
}
export function readProposal(value: unknown): Proposal {
  if (
    !conforms(value, schema) ||
    new TextEncoder().encode(JSON.stringify(value)).length > proposalLimit
  )
    throw Error('invalid_patch')
  return value as Proposal
}
export function parseChanges(text: string) {
  const input = text.trim().replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/i, '$1')
  return readProposal(parseData(input, proposalLimit))
}
export function changedId(op: Edit) {
  return 'add' in op ? op.add.id : op.taskId
}
// Scope and revision come from the open board, never from the suggested edits.
export function reviewChanges(plan: ProjectPlan, edit: Proposal, base: string, allowed: string[]) {
  readProposal(edit)
  if (!base || base !== edit.base) throw Error('stale_board')
  if (edit.scope.some((id) => !allowed.includes(id) || !plan.tasks.some((t) => t.id === id)))
    throw Error('outside_scope')
  const additions = new Set<string>()
  const editable = new Set(edit.scope)
  let next = plan
  const progressed = edit.edits.some((e) => 'progress' in e)
  if (progressed && edit.edits.some((e) => !('progress' in e))) throw Error('mixed_progress')
  for (const op of edit.edits) {
    const id = changedId(op)
    const task = next.tasks.find((item) => item.id === id)
    if ('add' in op) {
      if (task || op.add.status !== 'todo' || op.add.subtasks?.some((p) => p.value))
        throw Error('invalid_task')
      if (
        !op.add.dependsOn.some((parent) => editable.has(parent) || additions.has(parent)) &&
        !next.tasks.some(
          (t) => editable.has(t.id) && t.goalId === op.add.goalId && t.periodId === op.add.periodId,
        )
      )
        throw Error('outside_scope')
      additions.add(id)
      next = replaceTask(next, op.add)
      continue
    }
    if (!task || !editable.has(id)) throw Error('outside_scope')
    if (task.status === 'done') throw Error('finished')
    let updated: PlanTask
    if ('set' in op) {
      if (!Object.keys(op.set).length) throw Error('invalid_patch')
      const { startDate, urgency, ...update } = op.set
      updated = { ...task, ...update }
      if (urgency === null) delete updated.urgency
      else if (urgency) updated.urgency = urgency
      if (startDate === null) delete updated.startDate
      else if (startDate) updated.startDate = startDate
    } else if ('attach' in op) {
      if (!validProcedure(op.attach)) throw Error('workflow_invalid')
      updated = attachProcedure(task, op.attach)
      if (updated.status !== task.status) throw Error('mixed_progress')
    } else {
      if (task.dependsOn.some((id) => next.tasks.find((t) => t.id === id)?.status !== 'done'))
        throw Error('blocked')
      if ('partId' in op.progress) updated = advance(task, op.progress.partId, op.progress.value)
      else {
        if (task.subtasks?.length) throw Error('workflow_invalid')
        updated = { ...task, status: op.progress.status }
      }
    }
    next = replaceTask(next, updated)
  }
  const result = validateProjectPlan(next)
  if (!result.plan)
    throw Error(result.issues.find((i) => i.severity === 'error')?.message ?? 'invalid_patch')
  if (new TextEncoder().encode(JSON.stringify(next)).length > 2 * 1024 * 1024)
    throw Error('size_limit')
  const changes = [...new Set(edit.edits.map(changedId))].flatMap((id) => {
    const before = plan.tasks.find((t) => t.id === id)
    const after = next.tasks.find((t) => t.id === id)!
    const keys = (Object.keys({ ...before, ...after }) as (keyof PlanTask)[]).filter(
      (k) => stable(before?.[k]) !== stable(after[k]),
    )
    return keys.length ? [{ before, after, keys }] : []
  })
  if (!changes.length) throw Error('no_changes')
  return { plan: next, changes, progressed, issues: result.issues }
}
export function workloadShift(before: ProjectPlan, after: ProjectPlan) {
  const loads = [before, after].map((plan) => assessWorkload(plan).rows)
  return before.people.flatMap((person, i) => {
    const [old, next] = loads.map(
      (rows) => new Map(rows[i].assignments.map((a) => [a.period.id, a])),
    )
    return [...new Set([...old.keys(), ...next.keys()])].flatMap((id) => {
      const from = old.get(id),
        to = next.get(id)
      if (
        from?.minutes === to?.minutes &&
        from?.tasks === to?.tasks &&
        from?.missing === to?.missing
      )
        return []
      const slot = (to ?? from)!
      return [
        {
          person: person.id,
          period: id,
          tasksBefore: from?.tasks ?? 0,
          tasksAfter: to?.tasks ?? 0,
          minutesBefore: from?.minutes ?? 0,
          minutesAfter: to?.minutes ?? 0,
          excessBefore: from?.excess ?? 0,
          excessAfter: to?.excess ?? 0,
          unknownBefore: from?.missing ?? 0,
          unknownAfter: to?.missing ?? 0,
          capacity: slot.available,
        },
      ]
    })
  })
}
export function assignmentEdits(ids: string[], assigneeIds: string[]): Edit[] {
  return ids.map((taskId) => ({ taskId, set: { assigneeIds } }))
}
