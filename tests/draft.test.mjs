import test from 'node:test'
import assert from 'node:assert/strict'
import { restoreDraft, encodeDraft } from '../lib/draft.ts'
import { newBrief } from '../lib/intake.ts'
import studio from '../contracts/examples/studio.json' with { type: 'json' }

function entry() {
  return {
    mode: 'brief',
    origin: 'brief',
    brief: {
      ...newBrief(),
      name: 'Đang viết',
      objective: 'Đề cương',
      documents: 'PRIVATE-EXCERPT',
      people: [{ id: 'p', name: 'An', role: 'Biên tập', capacityMinutesPerWeek: null }],
    },
    step: 2,
    source: 'superseded',
    notes: [],
    coverage: [],
    plan: null,
  }
}
test('opt-in temporary save drops documents, old raw source and ambient fields', () => {
  const value = entry()
  const raw = encodeDraft({
    ...value,
    ticket: 'SECRET-LINK',
    customPrompt: 'PRIVATE-EXCERPT',
    account: 'ACCOUNT',
  })
  assert.doesNotMatch(raw, /PRIVATE-EXCERPT|SECRET-LINK|ACCOUNT|superseded/)
  const restored = restoreDraft(raw)
  assert.equal(restored.mode, 'brief')
  assert.equal(restored.step, 2)
  assert.equal(restored.brief.documents, '')
  assert.equal(restored.brief.people[0].name, 'An')
})
test('continued imports retain unfinished source and reviewed plans retain all IDs', () => {
  const source = '{"schemaVer'
  const raw = encodeDraft({ ...entry(), source, mode: 'import', origin: 'import' })
  assert.equal(restoreDraft(raw).source, source)
  assert.deepEqual(restoreDraft(encodeDraft({ ...entry(), mode: 'review', plan: studio })).plan, studio)
})
test('a named checklist survives an opt-in reload only while importing', () => {
  const input = {
    ...entry(), mode: 'import', origin: 'import', listName: 'Ôn tập cuối kỳ',
    source: '- [x] Ôn bài\n- [ ] Làm đề thử',
  }
  const restored = restoreDraft(encodeDraft(input))
  assert.equal(restored.listName, input.listName)
  assert.equal(restored.source, input.source)
  assert.equal(restoreDraft(encodeDraft({ ...input, listName: '' })).listName, '')
  assert.doesNotMatch(encodeDraft({ ...input, mode: 'review', plan: studio }), /Ôn tập cuối kỳ|Làm đề thử/)
  for (const listName of ['x'.repeat(161), {}, 123]) {
    assert.throws(() => restoreDraft(encodeDraft({ ...input, listName })), /draft/)
  }
})
test('ignore absent state and fail closed on invalid session snapshots', () => {
  assert.equal(restoreDraft(null), null)
  for (const patch of [
    { step: 5 },
    { mode: 'review' },
    { mode: 'cloud' },
    { brief: {} },
    { notes: [{}] },
    { plan: { tasks: [] } },
    { brief: { ...entry().brief, documents: '', people: [{ role: 3 }] } },
  ]) {
    const raw = JSON.stringify({ ...JSON.parse(encodeDraft(entry())), ...patch })
    assert.throws(() => restoreDraft(raw), /draft/)
  }
})
