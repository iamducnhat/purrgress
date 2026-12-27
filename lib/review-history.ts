import { strength, type Receipt, type Strength } from './evidence.ts'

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
