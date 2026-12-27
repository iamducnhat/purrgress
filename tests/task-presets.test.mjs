import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  countHint,
  counter,
  canAddReview,
  withReview,
  reviewDraft,
  undoReview,
} from '../lib/task-presets.ts'
import { metrics, progressUnits, advance, replaceTask } from '../lib/subtasks.ts'
import { quickPlan } from '../lib/quick-plan.ts'
import { translator } from '../lib/i18n.ts'
import { LANGUAGES } from '../lib/languages.ts'
import { validateProjectPlan } from '../lib/plan-validation.ts'
import { flowIssue, inspectFlow } from '../lib/workflow.ts'

test('conservative multilingual task quantities are suggestions, not dates or ranges', () => {
  for (const [title, n] of [
    ['Quay 6 cảnh', 6],
    ['Đọc 23 TRANG', 23],
    ['Make 21 clips', 21],
    ['Prendre 12 photos', 12],
    ['Escribir 42 páginas', 42],
    ['Escrever 4 capítulos', 4],
    ['１０ページ読む', 10],
    ['翻訳１２ページ', 12],
    ['12장면 촬영', 12],
    ['3장면 촬영', 3],
    ['录制5个视频', 5],
    ['Inspect 10000 items', 10000],
  ]) {
    assert.equal(countHint(title)?.steps, n, title)
  }
  for (const s of [
    'email me',
    '2026/12/31',
    'Quay -5 cảnh',
    '0 photos',
    '1 page',
    '12:40',
    'Từ 5 đến 30 trang',
    'Read 12.5 pages',
    '30,000 pages',
    '2 photos on 4 May',
    '2-3 clips',
    '2h',
    '10001 items',
    '1000123ページ',
    'A23ページ',
    '-3장면',
    '−12장면',
    '第12章',
    '- 4 trang',
    '+8页',
    '0023ページ',
    'Tập lúc 7 giờ',
    '30/12 pages',
    'read 4 chapters9',
  ])
    assert.equal(countHint(s), undefined, s)
})
test('adding a review keeps entered values, locks the handoff and never pre-approves a step', () => {
  const name = 'Quay 6 cảnh',
    plan = quickPlan('vi', 'Video về trường mình', name + '\nDựng phim\nChiếu cho cả lớp').plan
  const part = counter(name, countHint(name))
  const drawing = advance({ ...plan.tasks[0], subtasks: [part] }, part.id, 2)
  assert.equal(progressUnits([drawing, ...plan.tasks.slice(1)]), 1 / 3)
  const p = withReview(drawing, translator('vi')),
    working = { ...drawing, ...p }
  assert.deepEqual(p.subtasks[0], drawing.subtasks[0])
  assert.equal(p.subtasks[0].value, 2)
  assert.equal(flowIssue(p.workflow, p.subtasks), null)
  assert.equal(canAddReview(working), false)
  assert.throws(() => advance(working, p.subtasks[1].id, 1))
  const ready = advance(working, part.id, 6)
  const approved = advance(ready, p.subtasks[1].id, 1)
  assert.equal(metrics(approved.subtasks, approved.workflow).total, 3)
  const sent = advance(approved, p.subtasks[3].id, 1)
  assert.equal(sent.status, 'done')
  const check = validateProjectPlan(replaceTask(plan, sent))
  assert.ok(check.plan, JSON.stringify(check.issues))
  assert.equal(check.plan.schemaVersion, '1.4')
  assert.throws(() => withReview({ ...plan.tasks[0], status: 'done' }, translator('en')))
})
test('the same localized preset can branch for a revision or skip it', () => {
  for (const lang of LANGUAGES) {
    const t = translator(lang)
    const plan = quickPlan(lang, 'Film', 'Shoot 8 scenes').plan
    const task = plan.tasks[0]
    const kit = withReview(task, t)
    assert.ok(validateProjectPlan(replaceTask(plan, { ...task, ...kit })).plan, lang)
    const [work, review, fix, send] = kit.subtasks
    const made = advance({ ...task, ...kit }, work.id, work.steps)
    const edit = advance(made, review.id, 2)
    assert.throws(() => advance(edit, send.id, 1))
    const revised = advance(edit, fix.id, 1)
    assert.equal(metrics(revised.subtasks, revised.workflow).percent, 90)
    assert.equal(advance(revised, send.id, 1).status, 'done')
    const approved = advance(made, review.id, 1)
    assert.equal(metrics(approved.subtasks, approved.workflow).percent, 88)
    assert.equal(made.title, task.title)
  }
})

import { printChoices, printSizes } from '../lib/print-trial.ts'
import { libraryOriginals } from '../lib/originals.ts'
import { instantiate } from '../lib/templates.ts'
test('the print lesson carries only its two preset counts into a fresh workflow', () => {
  for (const pages of printChoices.pages)
    for (const languages of printChoices.languages) {
      const values = printSizes(pages + 'x' + languages)
      const example = instantiate(libraryOriginals('en')['print-run'], {
        start: '2027-03-01',
        today: '2027-03-01',
        values,
      })
      assert.equal(example.subtasks[0].steps, pages * languages)
      assert.ok(example.subtasks.every((p) => p.value === 0))
    }
  for (const value of ['2x0', '2x4a', '0x5', '16x7', '02x5', '2x9', '2x5&title=changed', null])
    assert.equal(printSizes(value), undefined)
})

test('undoing a suggested review in place preserves progress and other unsaved edits', () => {
  const t = translator('vi')
  const task = quickPlan('vi', 'Đố vui cuối năm', 'Soạn 10 câu hỏi\nIn phiếu trả lời').plan.tasks[0]
  const item = counter(task.title, countHint(task.title))
  const started = advance({ ...task, subtasks: [item] }, item.id, 3)
  const edit = reviewDraft(started, t)
  assert.equal(edit.after.subtasks[0].value, 3)
  assert.equal(edit.from, 30)
  assert.equal(edit.to, 8)
  const { workflow, subtasks } = edit.after
  const graph = inspectFlow(workflow, subtasks)
  const when = graph.condition(workflow.nodes[2])
  assert.equal(when.rule.title, 'Duyệt kết quả')
  assert.equal(when.answer, 'Cần sửa')
  assert.deepEqual(graph.condition(workflow.nodes[3]), { rule: undefined, answer: undefined })
  const changed = { ...edit.after, title: 'Đố vui', description: 'Bản sửa', effortMinutes: 30 }
  assert.deepEqual(undoReview(changed, edit), {
    ...started,
    title: 'Đố vui',
    description: 'Bản sửa',
    effortMinutes: 30,
  })
  assert.equal(undoReview({ ...changed, id: 'other' }, edit), undefined)
  assert.equal(
    undoReview({ ...changed, workflow: { ...changed.workflow, title: 'New' } }, edit),
    undefined,
  )
  assert.equal(undoReview(advance(changed, item.id, 4), edit), undefined)
  assert.equal(undoReview({ ...changed, status: 'done' }, edit), undefined)
  assert.equal(canAddReview({ ...started, subtasks: [{ ...item, steps: 0 }] }), false)
  assert.equal(canAddReview({ ...started, subtasks: [{ ...item, steps: 2, value: 3 }] }), false)
  const empty = reviewDraft(task, t)
  assert.deepEqual(undoReview(empty.after, empty), task)
  assert.equal(JSON.stringify(undoReview(edit.after, edit)), JSON.stringify(started))
})
