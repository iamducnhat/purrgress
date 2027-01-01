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
// Use the event identity. A timestamp, a current assignment, or the same
// label in two different runs cannot prove who submitted a particular step.
export function cleanReceipts(receipts: Receipt[]) {
  // Repeated pages are idempotent. Conflicting accounts for one revision
  // are ambiguous even if one of them would otherwise be a valid match.
  const unique = new Map<number, Receipt | null>()
  for (const item of receipts) {
    if (!Number.isSafeInteger(item.revision) || item.revision <= 0) continue
    const seen = unique.get(item.revision)
    if (seen === undefined) unique.set(item.revision, item)
    else if (seen && stable(seen) !== stable(item)) unique.set(item.revision, null)
  }
  return receipts.flatMap((r) => {
    // Older imports have no revision. Never collapse independent saves
    // into a single undefined version key.
    if (Number.isSafeInteger(r.revision) && r.revision > 0) {
      if (unique.get(r.revision) !== r) return []
      unique.delete(r.revision)
    }
    // Keep historical aliases on unversioned imports. Neither the tally nor
    // the receipt view treats a legacy comment as a verified vote.
    if (r.version === undefined) return [r]
    const checks = independentChecks(r)
    return [checks.length === r.checks.length ? r : { ...r, checks }]
  })
}

// The server rejects self-reviews at submission. Older files, partial
// snapshots and offline previews must not grant them credit either.
type ReviewSource = Pick<Receipt, 'version' | 'checks'> & Partial<Pick<Receipt, 'actor'>>
export function independentChecks(r: ReviewSource) {
  if (!Number.isSafeInteger(r.version) || r.version < 1) return []
  if (!r.actor) return r.checks
  const editor = r.actor
  return r.checks.filter(
    (c) =>
      c.actor.key !== editor.key &&
      !!c.actor.person &&
      c.actor.person !== editor.person &&
      c.actor.role !== 'viewer',
  )
}
export function strength(receipt: ReviewSource) {
  const checks = independentChecks(receipt)
  const confirmations = new Set(
    checks.filter((c) => c.decision === 'confirm').map((c) => c.actor.key),
  ).size
  const questions = new Set(checks.filter((c) => c.decision === 'question').map((c) => c.actor.key))
    .size
  const state: Strength =
    !Number.isSafeInteger(receipt.version) || receipt.version < 1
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
    Number.isSafeInteger(receipt.version) &&
    receipt.version > 0 &&
    !receipt.mine &&
    me.key !== receipt.actor.key &&
    me.role !== 'viewer' &&
    me.person &&
    me.person !== receipt.actor.person
  )
}

// Count revisions and distinct tasks separately. One bulk save is one
// attestation. A colleague checking many edits is still a single reviewer.
export function corroboration(rows: Receipt[]) {
  const entries = cleanReceipts(rows)
  const people = new Set<string>(),
    tasks = new Set<string>(),
    work = new Set<string>()
  let submitted = 0,
    confirmed = 0,
    disputed = 0
  for (const row of entries) {
    const { state } = strength(row)
    for (const c of row.changes) work.add(c.task)
    if (state !== 'unsubmitted') submitted++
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

// work_actor pins this key to the project/account pair at the time
// of the action. A short label is for recognition only. Permissions,
// history grouping and review always compare the complete key.
// Shared reports supply separate labels, and never receive these keys.
export function memberCode(key: string) {
  return /^[a-f0-9]{64}$/.test(key) ? key.slice(0, 6).toUpperCase() : ''
}
export async function boardMemberCode(project: string, account: string) {
  const bytes = new TextEncoder().encode(project + '/' + account)
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  return memberCode(Array.from(digest, (n) => n.toString(16).padStart(2, '0')).join(''))
}
