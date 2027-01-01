import { cleanReceipts, strength, type Receipt, type Strength } from './evidence.ts'

export type HistoryScope = { id: string; day?: string }
export type HistoryFilter = 'all' | 'multiple' | Strength

// A receipt belongs to a single save by an editor. The list, the count and the
// strength summary must describe exactly the same saves, including batch edits.
// Keep project totals and the day grid independent of the current drill-down.
export function reviewHistory(
  receipts: Receipt[],
  days: ReadonlyMap<number, string>,
  focus: HistoryScope | undefined,
  filter: HistoryFilter,
) {
  const entries = []
  let multiple = 0
  let confirmed = 0
  for (const item of receipts) {
    const day = days.get(item.revision)
    if (focus && (focus.id !== item.actor.key || (focus.day && focus.day !== day))) continue
    const { state, confirmations } = strength(item)
    const second = state === 'confirmed' && confirmations >= 2
    if (filter !== 'all' && state !== filter && !(filter === 'multiple' && second)) continue
    const first = item.changes[0]
    if (!first || !day) continue
    if (second) multiple++
    if (state === 'confirmed') confirmed++
    const batch = item.changes.length > 1
    // Batches can contain unrelated work or both reopenings and completions.
    // A batch marker must not join the first task's thread or imply it is done.
    entries.push({
      item,
      day,
      id: batch ? 'save-' + item.revision : first.task,
      title: first.title,
      extra: item.changes.length - 1,
      kind: item.changes.every((change) => change.kind === first.kind)
        ? first.kind
        : ('edited' as const),
    })
  }
  return { entries, multiple, confirmed }
}

// One team save may touch several tasks. A task page counts that save once,
// even when one operation changed multiple steps. These sets overlap, so
// global summaries must continue to use the ungrouped receipt list.
export function byTask(receipts: Receipt[]) {
  const groups = new Map<string, Receipt[]>()
  for (const row of cleanReceipts(receipts)) {
    for (const task of new Set(row.changes.map((c) => c.task))) {
      const rows = groups.get(task) ?? []
      rows.push(row)
      groups.set(task, rows)
    }
  }
  return groups
}

// Rebuild responsibility from the changes that are actually available. A
// role is not an account, and assigning a task doesn't mean the person sent
// a command to an external agent. Never consult today's task.assigneeIds.
// The same algorithm sees only pseudonyms on the public reader.
export function assignmentHistory(
  rows: Receipt[],
  people: readonly { id: string; name: string }[],
) {
  type Line = Receipt['changes'][number]
  const roster = new Map(people.map((p) => [p.id, p.name]))
  const ordered = [...rows].sort((a, b) => a.revision - b.revision)
  const sources = new Map<string, { at: Pick<Receipt, 'actor' | 'revision'>; ids: string }>()
  const byLine = new Map<Line, Pick<Receipt, 'actor' | 'revision'>>()
  for (const [i, at] of ordered.entries()) {
    if (
      !Number.isSafeInteger(at.revision) ||
      at.revision <= 0 ||
      at.revision === ordered[i - 1]?.revision ||
      at.revision === ordered[i + 1]?.revision
    ) {
      // Conflicting pages cannot establish who assigned an item.
      for (const line of at.changes) sources.delete(line.task)
      continue
    }
    for (const line of at.changes) {
      if (line.kind === 'removed' || line.kind === 'created' || !line.assignees?.length) {
        sources.delete(line.task)
        continue
      }
      const ids = JSON.stringify([...line.assignees].sort())
      const prior = sources.get(line.task)
      if (line.kind === 'assigned' || line.fields?.includes('assigneeIds')) {
        sources.set(line.task, { at, ids })
      } else if (prior && prior.ids === ids) {
        byLine.set(line, prior.at)
      } else sources.delete(line.task)
    }
  }
  return (line: Line) => {
    const roles = line.assignees?.map((id) => roster.get(id))
    if (!roles?.length || !roles.every(Boolean)) return
    return { roles: roles.join(', '), by: byLine.get(line) }
  }
}
