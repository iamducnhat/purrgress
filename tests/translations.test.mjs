import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  phrases,
  translateTemplate,
  moveInputs,
  preservesWords,
  reuseWords,
  editionDifferences,
} from '../lib/template-locales.ts'
import { instantiate, projectTemplate } from '../lib/templates.ts'
import { libraryOriginals } from '../lib/originals.ts'
import { LANGUAGES } from '../lib/languages.ts'
import { updateChoices, applyUpdate } from '../lib/template-updates.ts'
import { replaceTask, advance } from '../lib/subtasks.ts'
import { copyProcedure, extractProcedure } from '../lib/workflow.ts'
import { validateProjectPlan } from '../lib/plan-validation.ts'
import { translator } from '../lib/i18n.ts'
import { readableReport } from '../components/evidence/labels.ts'
import { makeReport } from '../lib/reports.ts'
import source from '../contracts/examples/decisions.json' with { type: 'json' }

test('translated controls keep the same target and reserve the same tokens', () => {
  const book = structuredClone(libraryOriginals('vi')['study-plan'])
  const id = '/tasks/0/subtasks/0/title'
  const engl = translateTemplate(book, 'en', {
    name: 'Our reading list',
    [id]: 'Read {{ pages }} pages',
    'field/book/label': 'Book title',
    '/tasks/0/status': 'done',
    '/tasks/0/subtasks/0/steps': '9',
    'field/pages/targets': 'other',
  })
  assert.deepEqual(
    engl.fields.map((f) => f.targets),
    book.fields.map((f) => f.targets),
  )
  assert.equal(engl.plan.project.language, 'en')
  const plan = instantiate(engl, {
    start: '2027-01-01',
    today: '2027-01-01',
    values: { pages: '31', book: 'My book' },
  })
  assert.equal(plan.tasks[0].subtasks[0].steps, 31)
  assert.equal(plan.tasks[0].subtasks[0].title, 'Read 31 pages')
  assert.equal(plan.tasks[0].status, 'todo')
  assert.equal(plan.project.name, 'My book')
  assert.throws(() => translateTemplate(book, 'en', { [id]: 'Skipped' }), /invalid_translation/)
  assert.throws(
    () => translateTemplate(book, 'en', { [id]: 'Read {{book}}' }),
    /invalid_translation/,
  )
  assert.throws(() => translateTemplate(book, 'en', { name: 'Title\u202e' }), /invalid_translation/)
  assert(!preservesWords('{{a}}{{a}}', '{{a}}'))
  assert(!preservesWords('{{a}}', '{{a}}{{abc'))
  assert(preservesWords('{{x}} {{y}}', '{{ y }} — {{x}}'))
  const changed = structuredClone(book)
  changed.name = 'Đọc chung'
  const retained = reuseWords(changed, book, engl)
  assert.equal(retained.name, undefined)
  assert.equal(retained[id], 'Read {{ pages }} pages')
  assert.deepEqual(moveInputs(book, engl, { pages: '31', book: 'A' }), { pages: '31', book: 'A' })
  assert.equal(editionDifferences(book, engl).length, 3)
})
test('the picker and translated default preserve option position', () => {
  const first = structuredClone(libraryOriginals('en')['study-plan'])
  first.fields[0] = {
    ...first.fields[0],
    type: 'choice',
    options: ['Morning', 'Night'],
    default: 'Morning',
  }
  const vi = translateTemplate(first, 'vi', {
    'field/book/options/0': 'Sáng',
    'field/book/options/1': 'Tối',
  })
  assert.equal(vi.fields[0].default, 'Sáng')
  assert.equal(moveInputs(first, vi, { book: 'Night' }).book, 'Tối')
  assert.throws(() => translateTemplate(first, 'vi', { 'field/book/options/0': 'Night' }))
})
test('original template and procedure language coverage for each picker', () => {
  for (const locale of LANGUAGES)
    for (const original of Object.values(libraryOriginals(locale))) {
      assert.equal(original.language, locale)
      const next = translateTemplate(original, locale === 'en' ? 'vi' : 'en', { name: 'Updated' })
      assert.equal(next.kind, original.kind)
      assert.equal(phrases(next).length, phrases(original).length)
    }
})
test('a version update adds a step without replacing active decisions or assignments', () => {
  const old = replaceTask(source, advance(source.tasks[1], 'draw', 2))
  const doc = projectTemplate(old, 'Team exercise')
  const task = doc.plan.tasks[1]
  doc.plan.tasks[0].description = 'This completed task is left alone'
  task.description = 'Check contrast'
  task.assigneeIds = []
  task.effortMinutes = 999
  task.workflow.nodes[0].instructions = 'Sketch in pairs.'
  task.workflow.nodes.push({
    id: 'verify',
    title: 'Verify',
    chainId: 'review',
    instructions: 'Test in print',
    dependsOn: ['sign'],
    partIds: ['verify'],
  })
  task.subtasks.push({ id: 'verify', kind: 'check', steps: 1, value: 0, title: 'Check proof' })
  const { changes } = updateChoices(old, doc.plan)
  assert.deepEqual(
    changes.map((x) => x.kind),
    ['text', 'step', 'addSteps'],
  )
  const next = applyUpdate(
    old,
    changes,
    changes.map((x) => x.id),
  )
  assert.deepEqual(next.tasks[0], old.tasks[0])
  assert.equal(next.tasks[1].description, 'Check contrast')
  assert.deepEqual(next.tasks[1].assigneeIds, old.tasks[1].assigneeIds)
  assert.equal(next.tasks[1].effortMinutes, old.tasks[1].effortMinutes)
  assert.deepEqual(next.tasks[1].subtasks.slice(0, -1), old.tasks[1].subtasks)
  assert.equal(next.tasks[1].subtasks.at(-1).value, 0)
  assert.equal(next.tasks[1].workflow.nodes[0].instructions, 'Sketch in pairs.')
  assert.deepEqual(validateProjectPlan(next).issues, [])
  assert.throws(() => applyUpdate(old, changes, ['0', '0']))
  assert.throws(() => applyUpdate(old, changes, ['no']))
  assert.deepEqual(applyUpdate(old, changes, ['0']).tasks[1].workflow, old.tasks[1].workflow)
  const copy = copyProcedure(extractProcedure(old.tasks[1]))
  const cloned = replaceTask(source, { ...source.tasks[1], ...copy })
  const linked = updateChoices(cloned, extractProcedure(task), task.id)
  assert.deepEqual(
    linked.changes.map((x) => x.kind),
    ['step', 'addSteps'],
  )
  const patched = applyUpdate(
    cloned,
    linked.changes,
    linked.changes.map((x) => x.id),
  )
  assert.equal(patched.tasks[1].workflow.nodes[4].dependsOn[0], copy.workflow.nodes[3].id)
})
test('a masked report labels tasks separately from the account and keeps its signed snapshot intact', () => {
  const r = makeReport(
    { plan: source, receipts: [], receiptCount: 0, revision: 1, evidence: 1 },
    { scope: 'masked', names: false, proof: false, visible: [0] },
  )
  const snap = JSON.stringify(r)
  const e = readableReport(r, translator('en'))
  assert.equal(e.plan.tasks[0].title, source.tasks[0].title)
  assert.equal(e.plan.tasks[1].title, 'Task #02')
  assert.equal(e.plan.people[0].name, 'Member #01')
  assert.equal(JSON.stringify(r), snap)
})
