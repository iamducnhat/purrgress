import type { PlanTask, ProjectPlan } from './types.ts'
import type { Role } from './cloud/client.ts'
import { stable } from './changes.ts'

export type Evidence = { note: string; url?: string }
export type Policy = { required: boolean; revision: number }
export type Persona = {
  key: string
  name: string | null
  person: string | null
  label: string | null
  role: Role
}
export type WorkKind =
  'created' | 'removed' | 'completed' | 'reopened' | 'started' | 'assigned' | 'progress' | 'edited'
export type RecordedChange = {
  task: string
  title: string
  assignees: string[]
  kind: WorkKind
  before: number | null
  after: number | null
  from?: PlanTask['status'] | null
  to?: PlanTask['status'] | null
  fields?: string[]
}
export type PeerCheck = {
  actor: Persona
  decision: 'confirm' | 'question'
  reason?: string | null
  at: string
  mine?: boolean
}
export type Receipt = {
  revision: number
  at: string
  actor: Persona
  changes: RecordedChange[]
  required: boolean
  version: number
  submittedAt: string | null
  note?: string | null
  url?: string | null
  mine?: boolean
  checks: PeerCheck[]
  earlierQuestions: number
}
export type WorkLog = Policy & {
  hasMore: boolean
  planRevision: number
  me: Persona
  receipts: Receipt[]
}
export function evidenceURL(value: string | undefined | null) {
  if (
    !value ||
    value.length > 1000 ||
    /[\s\p{Cc}\\\u202a-\u202e\u2066-\u2069]/u.test(value) ||
    !/^https:\/\/[A-Za-z0-9]([A-Za-z0-9.-]{0,251}[A-Za-z0-9])?\.[a-zA-Z]{2,63}([/?#].*)?$/.test(
      value,
    )
  )
    return
  try {
    const url = new URL(value)
    if (
      url.protocol === 'https:' &&
      !url.username &&
      !url.password &&
      url.hostname
        .split('.')
        .every((x) => x && x.length <= 63 && !x.startsWith('-') && !x.endsWith('-'))
    )
      return url.href
  } catch {
    return
  }
}
export function validNote(text: string) {
  const n = Array.from(text.trim()).length
  return (
    n >= 8 &&
    n <= 640 &&
    text.replace(/\s/g, '').length >= 4 &&
    !/[\u202a-\u202e\u2066-\u2069]/.test(text)
  )
}
export function changedTasks(before: ProjectPlan, after: ProjectPlan) {
  const previous = new Map(before.tasks.map((t) => [t.id, t]))
  const items: PlanTask[] = []
  for (const task of after.tasks) {
    const old = previous.get(task.id)
    if (!old || (old !== task && stable(old) !== stable(task))) items.push(task)
    previous.delete(task.id)
  }
  return items.concat([...previous.values()])
}
export type Strength = 'unsubmitted' | 'waiting' | 'confirmed' | 'disputed'
export function strength(receipt: Pick<Receipt, 'version' | 'checks'>) {
  const confirmations = new Set(
    receipt.checks.filter((c) => c.decision === 'confirm').map((c) => c.actor.key),
  ).size
  const questions = receipt.checks.filter((c) => c.decision === 'question').length
  const state: Strength =
    receipt.version === 0
      ? 'unsubmitted'
      : questions
        ? 'disputed'
        : confirmations
          ? 'confirmed'
          : 'waiting'
  return { state, confirmations, questions }
}
export function eligible(me: Persona, receipt: Receipt) {
  return !!(
    receipt.version &&
    !receipt.mine &&
    me.key !== receipt.actor.key &&
    me.role !== 'viewer' &&
    me.person &&
    me.person !== receipt.actor.person
  )
}

// Count revisions and distinct tasks separately. One bulk save is one
// attestation. A colleague checking many edits is still a single reviewer.
export function corroboration(entries: Receipt[]) {
  const people = new Set<string>(),
    tasks = new Set<string>(),
    work = new Set<string>()
  let submitted = 0,
    confirmed = 0,
    disputed = 0
  for (const row of entries) {
    const { state } = strength(row)
    for (const c of row.changes) work.add(c.task)
    if (row.version) submitted++
    if (state === 'disputed') disputed++
    if (state !== 'confirmed') continue
    confirmed++
    for (const c of row.changes) tasks.add(c.task)
    for (const check of row.checks) if (check.decision === 'confirm') people.add(check.actor.key)
  }
  return {
    entries: entries.length,
    submitted,
    confirmed,
    disputed,
    peers: people.size,
    tasks: work.size,
    verifiedTasks: tasks.size,
  }
}
