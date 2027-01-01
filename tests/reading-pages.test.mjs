import test from 'node:test'
import assert from 'node:assert/strict'
import { atAnchor, readingPages } from '../lib/reading-pages.ts'

test('a new page repeats the category once, even when a run straddles the boundary', () => {
  const rows = ['A', 'A', 'A', 'A', 'B', 'B', 'B', 'C']
  const price = (key, prev) => (key === prev ? 2 : 5)
  const pages = readingPages(rows, 9, price)
  assert.deepEqual(
    pages.map((p) => p.first),
    [0, 3, 4, 7],
  )
  assert.deepEqual(
    pages.flatMap((p) => p.rows),
    rows,
  )
  assert.equal(atAnchor(pages, 6), 2)
  for (const { rows } of pages)
    assert.ok(rows.reduce((n, v, i) => n + price(v, rows[i - 1]), 0) <= 9)
})

test('an oversized title stands alone without losing the following results', () => {
  const rows = ['new', 'very long public method', 'more']
  assert.deepEqual(
    readingPages(rows, 9, (s) => s.length).map((p) => p.first),
    [0, 1, 2],
  )
})
