import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { createMeasure } from '../../lib/hosted/events.ts'
import { allowed, followup, onBoardSave, onCreated, setUsage } from '../../lib/hosted/usage.ts'
const file = new URL('../../contracts/examples/solo.json', import.meta.url)
const sample = JSON.parse(readFileSync(file, 'utf8'))
const original = structuredClone(sample)
original.tasks[0].id = 'do-not-share-this-id'
const saved = structuredClone(original)
saved.tasks[0].title = 'do-not-share-this-text'
const day = 86400000
const base = Date.parse('2026-12-22T00:00:00Z')
const previous = { revision: 1, updated: base - 1, savedAt: base }

test('the first edit is separate from later-day edits and no event can contain a date or board ID', () => {
  const reports = []
  const send = createMeasure(
    () => true,
    (...pair) => reports.push(pair),
  )
  onBoardSave(send, sample, original, undefined, previous)
  onBoardSave(send, original, original, undefined, previous)
  onCreated(send, sample, 'import', 'https://x.com/secret')
  assert.deepEqual(reports, [])
  onBoardSave(send, original, saved, undefined, previous)
  onCreated(send, original, 'brief', 'https://github.com/path?q=private')
  assert.deepEqual(reports, [
    ['board_edited', 'first_edit'],
    ['board_resumed', 'next_day'],
    ['board_action', 'edit'],
    ['project_source', 'github'],
    ['project_created', 'manual'],
  ])
  const json = JSON.stringify(reports)
  for (const raw of [previous.updated, 'private', 'do-not-share', 'path', 'github.com'])
    assert.ok(!json.includes(String(raw)))
})

test('only changes on a different UTC date send a bucket, including year boundaries', () => {
  const reports = []
  const send = createMeasure(
    () => true,
    (...pair) => reports.push(pair),
  )
  for (const days of [-3, 0, 1, 2, 6, 7, 29, 30, 350])
    followup(send, { revision: 2, updated: base, savedAt: base + days * day + 1000 })
  for (const updated of [0, Number.NaN, -10, Number.POSITIVE_INFINITY])
    followup(send, { revision: 2, updated, savedAt: base })
  followup(send, { ...previous, revision: 0 })
  assert.deepEqual(
    reports.map(([, label]) => label),
    ['next_day', 'days_2_6', 'days_2_6', 'days_7_29', 'days_7_29', 'days_30_plus', 'days_30_plus'],
  )
})

test('a previous opt-in never enables the new scopes and opting out disables old tabs', () => {
  const existing = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const store = new Map([['purrgress:usage:v2', 'yes'], ['purrgress:usage:v3', 'yes']])
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (k) => store.get(k) ?? null,
      setItem: (k, v) => store.set(k, v),
      removeItem: (k) => store.delete(k),
    },
  })
  try {
    const reports = []
    const send = createMeasure(allowed, (...pair) => reports.push(pair))
    assert.equal(allowed(), false)
    followup(send, previous)
    assert.equal(reports.length, 0)
    assert.equal(setUsage(true), true)
    assert.equal(allowed(), true)
    followup(send, previous)
    assert.equal(setUsage(false), true)
    assert.equal(allowed(), false)
    onCreated(send, original, 'import', 'https://x.com')
    followup(send, previous)
    assert.equal(reports.length, 2)
    assert.equal(store.size, 0)
  } finally {
    if (existing) Object.defineProperty(globalThis, 'localStorage', existing)
    else delete globalThis.localStorage
  }
})
