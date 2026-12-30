import assert from 'node:assert/strict'
import { test } from 'node:test'
import { quickPlan } from '../lib/quick-plan.ts'
import { linkList, suggestedPredecessor, suggestLinks } from '../lib/list-links.ts'
import { validateProjectPlan } from '../lib/plan-validation.ts'
import { parseInput } from '../lib/tool-plans.ts'

const sample = '[x] Chọn công ty\nĐọc 20 trang báo cáo\nLàm slide sau khi đọc xong báo cáo'
const input = (text = sample) => quickPlan('vi', 'Bài thuyết trình', text).plan
test('the suggested order is opt-in and uses the original checklist identities in every entry point', () => {
  for (const original of [
    input(),
    parseInput(sample, 'vi', 'Bài thuyết trình', false).plan,
    parseInput(sample, 'vi', 'Bài thuyết trình', true).plan,
  ]) {
    const lines = original.tasks
    assert.deepEqual(
      lines.map((t) => t.status),
      ['done', 'todo', 'todo'],
    )
    assert.equal(linkList(original, []), original)
    const hints = suggestLinks(lines)
    assert.deepEqual(hints, [{ after: 2, before: 1, first: lines[1].title, then: lines[2].title }])
    const next = linkList(original, hints)
    assert.deepEqual(next.tasks[2].dependsOn, [lines[1].id])
    assert.deepEqual(
      next.tasks.map((t) => t.status),
      ['done', 'todo', 'todo'],
    )
    assert.deepEqual(
      lines.map((t) => t.dependsOn),
      [[], [], []],
    )
    assert.equal(suggestedPredecessor(original, lines[2]), lines[1])
    assert.equal(suggestedPredecessor(next, next.tasks[2]), undefined)
    assert.ok(validateProjectPlan(next).plan)
  }
})
test('a prerequisite must be explicit, unique and still current', () => {
  const first = 'Đọc 20 trang báo cáo',
    after = 'Làm slide sau khi đọc xong báo cáo'
  for (const text of [
    first + '\nChọn công ty\nLàm slide',
    after + '\n' + first,
    first + '\n' + first + '\n' + after,
    first + '\nĐọc 18 trang báo cáo\n' + after,
    first + '\n' + after + '\n' + after,
    first + '\n' + after + '?',
    first + '\nKhông làm slide sau khi đọc xong báo cáo',
    first + '\nLàm slide sau khi đọc xong 15 trang báo cáo',
    first + '\nLàm slide sau khi đọc xong báo cáo hoặc đi học',
    first + '\n[x] ' + after,
    '[x] ' + first + '\n' + after,
    'Read the report\nMake slides after reading a different report',
    'Read 15 pages of the report\nMake slides after reading 20 pages of the report',
  ])
    assert.deepEqual(suggestLinks(input(text).tasks), [], text)
  const original = input()
  const hints = suggestLinks(original.tasks)
  const stale = input(sample.replace('20 trang', '10 trang'))
  assert.equal(linkList(stale, hints), stale)
  assert.equal(linkList(original, [{ ...hints[0], before: 0 }]), original)
  const existing = structuredClone(original)
  existing.tasks[0].dependsOn = [existing.tasks[2].id]
  existing.tasks[1].dependsOn = [existing.tasks[0].id]
  assert.equal(suggestedPredecessor(existing, existing.tasks[2]), undefined)
  assert.equal(linkList(existing, hints), existing)
  original.periods.push({ ...original.periods[0], id: 'later' })
  original.tasks[1].periodId = 'later'
  assert.equal(suggestedPredecessor(original, original.tasks[2]), undefined)
})
test('explicit references work across writing systems, with no implicit link from a similar noun', () => {
  for (const s of [
    'Đọc 20 trang báo cáo\nLàm slide sau khi đọc xong báo cáo'.normalize('NFD'),
    'Read 20 pages of its report\nMake slides after reading the report',
    'Review design\nBuild after reviewing the design',
    'Leer el informe\nHacer diapositivas después de leer el informe',
    'Validation finale\nImprimer après validation finale',
    'Revisar contrato\nAssinar depois de revisar contrato',
    '原稿確認\n原稿確認の後に印刷',
    '보고서 검토\n보고서 검토한 후에 발표',
    '审核文稿\n审核文稿后印刷',
  ])
    assert.equal(suggestLinks(input(s).tasks).length, 1, s)
  assert.equal(suggestLinks(input('Đọc số liệu\nGửi số liệu').tasks).length, 0)
})

test('the AI response editor accepts ordinary lines, keeps malformed projects out and respects explicit task markers', () => {
  const parse = (text) => parseInput(text, 'en', 'Presentation', true)
  const mixed = parse(
    '[x] Pick a company\r\nRead the report\r\nMake slides after reading the report',
  )
  assert.deepEqual(
    mixed.plan.tasks.map((row) => row.status),
    ['done', 'todo', 'todo'],
  )
  assert.equal(suggestLinks(mixed.plan.tasks).length, 1)
  assert.equal(parse('Read the report\nMake slides').plan.tasks.length, 2)
  assert.equal(parse('- [x] Make slides').plan.tasks[0].status, 'done')
  for (const text of [
    '{"tasks":[\n[ ] Review',
    '[{"title":"bad"}]',
    'A single unmarked reply',
    '```json\n[ ] Review\n```',
  ]) {
    assert.ok(parse(text).error, text)
    assert.equal(parse(text).plan, undefined)
  }
  const full = parse(JSON.stringify(mixed.plan))
  assert.ok(full.json)
  assert.deepEqual(full.plan.tasks, mixed.plan.tasks)
})

import { encodeDraft, restoreDraft } from '../lib/draft.ts'
test('an opt-in tab draft preserves choices through Back and reload, without another copy of the source in review', () => {
  const plan = input()
  const linked = linkList(plan, suggestLinks(plan.tasks))
  const initial = {
    mode: 'import',
    brief: null,
    step: 0,
    notes: [],
    coverage: [],
    origin: 'import',
    listName: plan.project.name,
    source: sample,
    listOrder: [2],
    plan: null,
  }
  assert.deepEqual(restoreDraft(encodeDraft(initial)).listOrder, [2])
  for (const listOrder of [[0], [-1], [0.2], ['2'], {}, [2, 2], new Array(2000).fill(2)]) {
    assert.throws(() => restoreDraft(encodeDraft({ ...initial, listOrder })), /draft/)
  }
  for (const original of [plan, linked]) {
    const raw = encodeDraft({
      ...initial,
      mode: 'review',
      plan: original,
      source: '# PRIVATE HEADING\n' + sample,
    })
    assert.equal(raw.includes('PRIVATE HEADING'), false)
    assert.equal(JSON.parse(raw).source, '')
    assert.equal(JSON.parse(raw).listOrder, undefined)
    const saved = restoreDraft(raw)
    assert.deepEqual(saved.plan, original)
    assert.deepEqual(saved.listOrder, original === plan ? [] : [2])
    const fresh = input(saved.source)
    assert.deepEqual(
      linkList(
        fresh,
        suggestLinks(fresh.tasks).filter((o) => saved.listOrder.includes(o.after)),
      ),
      original,
    )
  }
  const richer = structuredClone(linked)
  richer.tasks[1].definitionOfDone = 'Đính kèm ghi chú'
  const preserved = restoreDraft(encodeDraft({ ...initial, mode: 'review', plan: richer }))
  assert.deepEqual(preserved.plan, richer)
  assert.equal(preserved.source, '')
  assert.equal(preserved.listName, undefined)
})
