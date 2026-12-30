import test from 'node:test'
import assert from 'node:assert/strict'
import {
  defaults,
  displayLink,
  displayText,
  mergeDisplay,
  readDisplay,
  savedDisplay,
  matchingPreset,
  visibleColumns,
  presets,
  changedFields,
} from '../lib/display.ts'
import { extraCall } from '../scripts/mcp-tools.mjs'

const call = async (name, args, options) => {
  const reply = await extraCall(name, args, options)
  return JSON.parse(reply.content[0].text)
}
test('hiding a default view falls back safely and choosing a hidden one unhides it', () => {
  const set = mergeDisplay(presets.simple, { start: 'gantt' })
  assert.equal(set.gantt, true)
  assert.equal(mergeDisplay(set, { gantt: false }).start, 'auto')
  assert.deepEqual(changedFields(presets.simple, set), ['start', 'gantt'])
  assert.equal(matchingPreset(set), undefined)
  for (const [name, config] of Object.entries(presets)) {
    assert.equal(matchingPreset(savedDisplay(displayText(config))), name)
    assert.deepEqual(readDisplay(displayLink(config)), config)
  }
})
test('smart columns look at real data, including explicit zeroes', () => {
  const task = { priority: 'P1', dueDate: null, assigneeIds: [], effortMinutes: null }
  const none = { owner: false, priority: false, due: false, estimate: false }
  assert.deepEqual(visibleColumns(defaults, [task]), none)
  assert.deepEqual(
    visibleColumns(defaults, [{ ...task, priority: 0, urgency: 'urgent', effortMinutes: 0 }]),
    { ...none, priority: true, estimate: true },
  )
  assert.deepEqual(
    visibleColumns({ ...defaults, owner: 'show', due: 'hide' }, [
      { ...task, dueDate: '2027-01-02' },
    ]),
    { ...none, owner: true },
  )
})
test('links and clipboard data carry only a reviewed display change, never an action', () => {
  for (const bad of [
    {},
    { event: 'delete' },
    { start: 'gantt', gantt: false },
    { density: 'xx' },
    { io: 'false' },
    { owner: 'true' },
    { password: 'test' },
    { callback: 'https://example.org' },
  ]) {
    assert.throws(() => displayText(bad))
  }
  const raw = displayText({ owner: 'show' })
  for (const malformed of [
    raw.replace('"owner"', '"owner":"hide","owner"'),
    raw.replace('"owner"', '"__proto__"'),
    'https://unknown.example/#display=' + encodeURIComponent(raw),
    '#display=%zz',
    JSON.stringify({ ...JSON.parse(raw), admin: true }),
    'x'.repeat(4097),
  ])
    assert.throws(() => readDisplay(malformed))
  assert.equal(savedDisplay('broken'), defaults)
  assert.deepEqual(readDisplay(raw), { owner: 'show' })
  assert.deepEqual(readDisplay('http://127.0.0.1:49159/' + displayLink({ owner: 'show' })), {
    owner: 'show',
  })
  assert.throws(() => readDisplay('http://localhost.invalid/' + displayLink({ owner: 'show' })))
  assert.throws(() =>
    readDisplay('https://purrgress.app@unknown.example/' + displayLink({ owner: 'show' })),
  )
})
test('MCP suggests partial patches on all three sites without access or persistence', async () => {
  const options = await call('get_display_options', {})
  assert.equal(options.currentSettings, 'unavailable')
  for (const [target, prefix] of [
    ['web', 'https://www.purrgress.app/'],
    ['pages', 'https://iamducnhat.github.io/purrgress/'],
    ['local', 'http://127.0.0.1:4783/'],
  ]) {
    const result = await call('suggest_display_settings', {
      start: 'eisenhower',
      owner: 'hide',
      target,
    })
    assert.equal(result.saved, false)
    assert.equal(result.status, 'pending_review')
    assert.ok(result.reviewUrl.startsWith(prefix + '#display='))
    assert.deepEqual(readDisplay(result.reviewUrl), { start: 'eisenhower', owner: 'hide' })
    assert.deepEqual(readDisplay(result.settingsJSON), readDisplay(result.reviewUrl))
  }
  const preset = await call('suggest_display_settings', { preset: 'simple', map: true })
  assert.deepEqual(readDisplay(preset.settingsJSON), { ...presets.simple, map: true })
  for (const bad of [
    {},
    { planJSON: 'secret' },
    { target: 'external' },
    { start: 'io', io: false },
    { preset: 'my project' },
    { map: 1 },
  ]) {
    const result = await call('suggest_display_settings', bad)
    assert.equal(result.valid, false)
    assert.equal('reviewUrl' in result, false)
    assert.ok(!JSON.stringify(result).includes('secret'))
  }
})
