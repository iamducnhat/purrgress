import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  countHint,
  counter,
  canAddReview,
  suggestReview,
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
    ['Vẽ 4 poster', 4],
    ['Design 4 posters', 4],
    ['Soạn 10 câu hỏi trước 15/5', 10],
    ['Soạn 10 câu hỏi, hạn nộp 15/5/2027', 10],
    ['Design 4 posters by Jan 18, 2027', 4],
    ['Read 30 pages before 2026-06-03.', 30],
    ['Vẽ 12 áp phích trước ngày 1-5', 12],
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
    'Viết 1,500 từ',
    'Write 1.500 words',
    'Viết 1.50 từ',
    'Viết 01.500 từ',
    'Viết -1.500 từ',
    'Viết 10.001 từ',
    'Viết 1.500 từ và 3 chú thích',
    'Write 1,500 words on 15/5',
    '12 captions and 3 short videos',
    'Edit 4 to 7 short videos by Friday',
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
    'Vẽ 4 poster và 3 ảnh trước 15/5',
    'Work on 2-4 posters by 3/19',
    'Read 2 pages by 12:35',
    'read 4 chapters9',
  ])
    assert.equal(countHint(s), undefined, s)
})
test('counter suggestions preserve compound units and local thousands separators', () => {
  for (const [title, steps, unit] of [
    ['Viết 12 chú thích', 12, 'chú thích'],
    ['Write 12 captions', 12, 'captions'],
    ['Edit 4 short videos by Friday', 4, 'short videos'],
    ['Viết 1.500 từ', 1500, 'từ'],
    ['Viết 1.500 từ trước ngày 15/5', 1500, 'từ'],
    ['Viết 10.000 từ', 10000, 'từ'],
    ['Prepare 1,500 words by May 5', 1500, 'words'],
    ['Viết chú thích cho 12 ảnh', 12, 'ảnh'],
    ['Dựng 4 video ngắn trước 15/5', 4, 'video ngắn'],
    ['Làm 12 trang chiếu', 12, 'trang chiếu'],
    ['Write 6 photo captions', 6, 'photo captions'],
    ['Écrire 12 légendes', 12, 'légendes'],
    ['Editar 4 videos cortos', 4, 'videos cortos'],
    ['Escrever 12 legendas', 12, 'legendas'],
    ['12キャプション', 12, 'キャプション'],
    ['编辑4个短视频', 4, '个短视频'],
    ['12개의 캡션 작성', 12, '개의 캡션'],
  ]) {
    const hint = countHint(title)
    assert.deepEqual(hint, { steps, unit }, title)
    const task = quickPlan('en', 'Workshop', title).plan.tasks[0]
    const [part] = withReview(task, translator('en')).subtasks
    assert.equal(part.steps, steps, title)
    assert.equal(part.unit, unit, title)
    assert.equal(part.value, 0, title)
  }
})
test('adding a review keeps entered values, locks the handoff and never pre-approves a step', () => {
  const name = 'Quay 6 cảnh',
    plan = quickPlan('vi', 'Video về trường mình', name + '\nDựng phim\nChiếu cho cả lớp').plan
  const part = counter(name, countHint(name))
  const drawing = advance({ ...plan.tasks[0], subtasks: [part] }, part.id, 2)
  assert.equal(progressUnits([drawing, ...plan.tasks.slice(1)]), 1 / 3)
  const p = withReview(drawing, translator('vi')),
    working = { ...drawing, ...p }
  assert.deepEqual(p.subtasks[0], { ...drawing.subtasks[0], weight: 6 })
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
  assert.equal(edit.to, 18)
  assert.equal(edit.firstShare, 0.6)
  const timed = reviewDraft({ ...started, subtasks: [{ ...started.subtasks[0], minutes: 10 }] }, t)
  assert.equal(timed.firstShare, 10 / 18)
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

test('adding a review after starting keeps the same progress and branches as starting with one', () => {
  const t = translator('vi')
  const base = quickPlan('vi','Báo tường','Soạn 10 câu hỏi trước 15/5').plan.tasks[0]
  const progress = task => metrics(task.subtasks,task.workflow).percent
  const fill = (task,index,value) => advance(task,task.subtasks[index].id,value)
  const original = {...base,subtasks:[counter(base.title,countHint(base.title))]}
  const upfront = fill({...base,...withReview(base,t)},0,3)
  const later = reviewDraft(fill(original,0,3),t).after
  for (const task of [upfront,later]) {
    assert.equal(progress(task),18)
    const ready=fill(task,0,10)
    assert.equal(progress(ready),60)
    const accepted=fill(ready,1,1)
    assert.equal(progress(accepted),88)
    assert.equal(progress(fill(accepted,3,1)),100)
    assert.equal(progress(fill(fill(ready,1,2),2,1)),90)
  }
  const parts=[original.subtasks[0],{id:'sketch',kind:'check',steps:1,value:1,title:'Sketch'}]
  const weighted=parts.map((p,i)=>({...p,weight:i?20:10}))
  const explicit=withReview({...base,subtasks:weighted},t)
  assert.deepEqual(explicit.subtasks.slice(0,2),weighted)
  assert.deepEqual(explicit.subtasks.map(p=>p.weight),[10,20,5,10,5])
  const implicit=withReview({...base,subtasks:parts},t)
  assert.deepEqual(implicit.subtasks.map(p=>p.weight),[6,6,2,4,2])
  assert.deepEqual(parts.map(p=>p.weight),[undefined,undefined])
})

test('reading stays quiet while drafts can suggest review, with the command available to either',()=>{
  const task = quickPlan('vi','Sách','Đọc 20 trang').plan.tasks[0]
  const first=counter(task.title,countHint(task.title))
  const active={...task,status:'in_progress',subtasks:[{...first,value:7}]}
  assert.equal(suggestReview(active),false)
  assert.equal(canAddReview(active),true)
  assert.ok(suggestReview({...active,outputs:[{title:'Bài thu hoạch',details:'Nộp cho lớp'}]}))
  assert.ok(suggestReview({...active,assigneeIds:['a','b']}))
  for (const title of ['Soạn 10 câu hỏi','Vẽ 4 poster','Write 10 questions','Diseñar 4 pósters','ポスターを制作','초안 작성','设计海报','Écrire un rapport','Traduzir um artigo']) {
    assert.ok(suggestReview({...active,title}),title)
    assert.ok(!suggestReview({...active,title,status:'done'}))
    assert.ok(!suggestReview({...active,title,subtasks:[first]}))
  }
})
