import { test } from 'node:test'
import assert from 'node:assert/strict'
import { translator } from '../lib/i18n.ts'
import { reviewExample } from '../lib/report-trial.ts'
import { reviewHistory } from '../lib/review-history.ts'
import { corroboration } from '../lib/evidence.ts'
import { calendarWindow } from '../components/board/activity-data.ts'

const { receipts } = reviewExample(translator('vi'), 'yq', 'masked')
const days = new Map(receipts.map((r) => [r.revision, r.at.slice(0, 10)]))
const current = receipts[0]
const selected = { id: current.actor.key, day: days.get(current.revision) }
const list = (focus, filter = 'all', rows = receipts) => reviewHistory(rows, days, focus, filter)

test('summary and two-reviewer filter follow the selected editor, day and status', () => {
  assert.equal(list().multiple, 1)
  assert.equal(list().confirmed, 4)
  assert.equal(list().entries.length, 5)
  assert.equal(list({ id: selected.id }).entries.length, 3)
  assert.equal(list({ id: selected.id }).confirmed, 2)
  assert.equal(list({ id: selected.id }).multiple, 0)
  const day = list(selected)
  assert.deepEqual(
    day.entries.map((e) => e.item),
    [current],
  )
  assert.equal(day.multiple, 0)
  assert.equal(day.confirmed, 0)
  assert.equal(list(selected, 'disputed').entries.length, 1)
  for (const filter of ['waiting', 'unsubmitted', 'confirmed', 'multiple']) {
    assert.deepEqual(list(selected, filter), { entries: [], multiple: 0, confirmed: 0 })
  }
  const multiple = list(undefined, 'multiple')
  assert.equal(multiple.multiple, 1)
  assert.equal(multiple.confirmed, 1)
  assert.equal(multiple.entries.length, 1)
  assert.equal(multiple.entries[0].item.revision, 4)
  assert.equal(
    list({ id: multiple.entries[0].item.actor.key, day: selected.day }).entries.length,
    0,
  )
})

test('a bulk save uses one entry, showing all the work without marking mixed edits as completed', () => {
  const mixed = {
    ...current,
    changes: [
      ...current.changes,
      ...receipts[1].changes.map((c) => ({ ...c, task: 't9' })),
      ...receipts[3].changes,
    ],
  }
  const before = structuredClone(mixed)
  const { entries } = list(selected, 'all', [mixed])
  assert.equal(entries.length, 1)
  assert.equal(entries[0].title, current.changes[0].title)
  assert.equal(entries[0].kind, 'edited')
  assert.equal(entries[0].extra, 2)
  assert(!mixed.changes.some((c) => c.task === entries[0].id))
  assert.deepEqual(entries[0].item, before)
  assert.equal(corroboration([mixed]).tasks, 3)
  const batch = { ...mixed, changes: mixed.changes.map((c) => ({ ...c, kind: 'completed' })) }
  assert.equal(list(selected, 'all', [batch]).entries[0].kind, 'completed')
  assert.deepEqual(mixed, before)
})

test('two confirmations must be independent, current and uncontested', () => {
  const receipt = receipts.find(
    (r) => r.checks.length === 2 && r.checks.every((c) => c.decision === 'confirm'),
  )
  const duplicate = { ...receipt, checks: [receipt.checks[0], receipt.checks[0]] }
  const contested = {
    ...receipt,
    checks: [...receipt.checks, current.checks.find((c) => c.decision === 'question')],
  }
  assert.equal(list(undefined, 'multiple', [duplicate]).entries.length, 0)
  assert.equal(list(undefined, 'confirmed', [duplicate]).entries.length, 1)
  assert.equal(list(undefined, 'multiple', [contested]).entries.length, 0)
  assert.equal(list(undefined, 'disputed', [contested]).entries.length, 1)
  assert.equal(list(undefined, 'unsubmitted', [{ ...receipt, version: 0 }]).entries.length, 1)
  assert.equal(list(undefined, 'waiting', [{ ...receipt, checks: [] }]).entries.length, 1)
})

test('a snapshot always opens on the latest editor update, even on a phone or across years', () => {
  const grid = new Map()
  for (const r of receipts) {
    if (!grid.has(r.actor.key)) grid.set(r.actor.key, new Map())
    grid.get(r.actor.key).set(days.get(r.revision), [r])
  }
  const range = (now, size, from, anchor) =>
    calendarWindow(now, size, undefined, grid, from, anchor, 'last-update')
  for (const day of ['2026-12-27', '2027-03-11', '2027-12-28'])
    for (const size of [7, 14, 28, 56, 112]) {
      const view = range(day, size)
      assert.equal(view.last, '2027-03-11')
      assert.equal(view.next, undefined)
      if (size === 7) {
        assert.equal(view.first, '2027-03-05')
        const prior = range(day, 7, view.previous)
        assert.equal(prior.last, '2027-03-04')
        assert.equal(range(day, 7, prior.next).last, view.last)
        const selected = range(day, 7, view.first, '2027-03-04')
        assert.ok(selected.first <= '2027-03-04' && selected.last >= '2027-03-04')
      }
    }
  assert.equal(calendarWindow('2026-12-27', 7, undefined, grid).first, '2027-03-04')
})
