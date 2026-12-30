import test from 'node:test'
import assert from 'node:assert/strict'
import {
  checkPlan,
  dayAfter,
  keepToolPlan,
  parseInput,
  removeRow,
  shiftPlan,
  starter,
  suggestDate,
  toolIds,
  changeTitle,
} from '../lib/tool-plans.ts'
import { parseProjectPlanJson } from '../lib/plan-validation.ts'
import { ACTIVE_KEY, overrideKey, readLibrary } from '../lib/library.ts'
import { readLocalOverride } from '../lib/preferences.ts'
import { volatileStorage } from '../lib/browser-storage.ts'
import { assessWorkload } from '../lib/workload.ts'
import { arrange, quadrants, placeIn, score } from '../lib/priority.ts'
import { pageMeta, structuredPage } from '../lib/page-meta.ts'
import { LANGUAGES } from '../lib/languages.ts'

test('starter boards and every tool round-trip through real Purrgress storage and JSON', () => {
  const storage = volatileStorage()
  for (const language of ['en', 'vi'] as const)
    for (const id of toolIds) {
      const plan = starter(id, language, '2028-02-25')
      assert.equal(checkPlan(plan, language), '', id)
      assert.equal(plan.project.startDate, '2028-02-25')
      const parsed = parseProjectPlanJson(JSON.stringify(plan))
      assert.ok(parsed.plan, id)
      const view =
        id === 'eisenhower-matrix' ? 'eisenhower' : id === 'gantt-chart-maker' ? 'gantt' : 'list'
      const { saved, screen } = keepToolPlan(storage, parsed.plan, view)
      assert.equal(screen, 'board')
      assert.equal(saved.id, storage.getItem(ACTIVE_KEY))
      assert.equal(saved.sample, false)
      if (view !== 'list')
        assert.equal(readLocalOverride(storage.getItem(overrideKey(saved.id))).layout?.start, view)
    }
  assert.equal(readLibrary(storage).entries.length, toolIds.length * 2)
  assert.equal(readLibrary(storage).skipped, 0)
})

test('a quota failure cannot open an unrelated project or destroy a previous copy', () => {
  const storage = volatileStorage()
  const first = keepToolPlan(storage, starter('group-assignment', 'en'), 'list')
  const write = storage.setItem
  storage.setItem = (key, value) => {
    if (key === ACTIVE_KEY) throw Error('quota')
    write(key, value)
  }
  const second = keepToolPlan(storage, starter('software-development', 'vi'), 'gantt')
  assert.equal(second.screen, 'projects')
  assert.notEqual(first.saved.id, second.saved.id)
  assert.equal(storage.getItem(ACTIVE_KEY), first.saved.id)
  assert.equal(readLibrary(storage).entries.length, 2)
  storage.setItem = () => {
    throw Error('quota')
  }
  assert.throws(() => keepToolPlan(storage, starter('software-development', 'vi'), 'list'))
  assert.equal(storage.getItem(ACTIVE_KEY), first.saved.id)
  assert.equal(readLibrary(storage).entries.length, 2)
})

test('checklists keep explicit completion, headings and language in either editor', () => {
  const fence = String.fromCharCode(96).repeat(3)
  for (const lang of ['vi', 'en'] as const)
    for (const strict of [true, false]) {
      const raw = [
        fence + 'md',
        '## Sắp thi',
        '- [x] Ôn tập',
        '- [ ] Đọc',
        '* [X] Nghỉ',
        '1. Làm thử',
        fence,
      ].join('\r\n')
      const result = parseInput(raw, lang, '', strict)
      assert.equal(result.plan?.project.name, 'Sắp thi')
      assert.deepEqual(
        result.plan?.tasks.map((t) => t.status),
        ['done', 'todo', 'done', 'todo'],
      )
      assert.equal(result.plan?.tasks[0].title, 'Ôn tập')
      assert.equal(parseInput('# Test\n- Read', lang, '', strict).plan?.tasks.length, 1)
      assert.equal(parseInput('- [x] Read', lang, 'My title', strict).plan?.project.name, 'My title')
      for (const invalid of [
        '{"project":',
        '[{"schemaVersion":"1.0"}]',
        'AI response\n{"tasks":2}',
        fence + 'json\n{"no":\n' + fence,
      ]) {
        assert.ok(parseInput(invalid, lang, '', strict).error, invalid)
        assert.equal(parseInput(invalid, lang, '', strict).plan, undefined)
      }
      const json = JSON.stringify(starter('final-exam-study-plan', lang))
      const imported = parseInput(fence + 'json\n' + json + '\n' + fence, lang, 'Ignore', strict)
      assert.equal(imported.json, true)
      assert.equal(imported.plan?.tasks[2].subtasks?.[0].steps, 40)
    }
  assert.ok(parseInput('This is just a paragraph', 'en', '', true).error)
  assert.equal(parseInput('Read\nWrite', 'en', '', false).plan?.tasks.length, 2)
})

test('relative dates survive leap years, edits, removed dependencies and a new exam date', () => {
  const plan = starter('final-exam-study-plan', 'vi', '2027-02-23')
  const changed = shiftPlan(plan, '2028-02-23')
  assert.equal(changed.project.endDate, '2028-03-07')
  assert.equal(dayAfter(changed.project.endDate, 1), '2028-03-08')
  assert.equal(changed.milestones[0].dueDate, changed.tasks.at(-1)?.dueDate)
  assert.equal(changed.periods[0].startDate, changed.project.startDate)
  assert.equal(changed.periods[0].endDate, changed.project.endDate)
  assert.equal(changed.tasks[2].subtasks?.[0].steps, 40)
  assert.notEqual(plan.project.startDate, changed.project.startDate)
  assert.throws(() => shiftPlan(plan, '2027-02-29'))
  const edited = removeRow(changed, 'work-2')
  assert.equal(edited.tasks[1].dependsOn.length, 0)
  assert.equal(checkPlan(edited, 'vi'), '')
  assert.equal(removeRow(edited, 'work-6').milestones.length, 0)
  assert.equal(changeTitle(plan.tasks[0], 'Read').definitionOfDone, 'Read')
})

test('rescheduling only one task and rescheduling all dependents cannot be mistaken for each other', () => {
  const plan = starter('deadline-simulator', 'en', '2027-03-03')
  const before = JSON.stringify(plan)
  const task = plan.tasks[0].id
  const first = suggestDate(plan, task, '2027-03-08', true)!
  const next = suggestDate(plan, task, '2027-03-09', true)!
  const single = suggestDate(plan, task, '2027-03-09', false)!
  assert.ok(next.preview.option!.count > first.preview.option!.count)
  assert.equal(first.preview.option!.late, 0)
  assert.equal(next.preview.option!.late, 1)
  assert.equal(single.preview.option!.moveDependents, false)
  assert.equal(single.preview.option!.count, 1)
  assert.equal(next.preview.option!.moveDependents, true)
  assert.equal(next.plan.milestones[0].dueDate, plan.milestones[0].dueDate)
  assert.equal(checkPlan(next.plan, 'en'), '')
  assert.equal(suggestDate(plan, task, '2027-03-02', true), undefined)
  assert.equal(suggestDate(plan, task, '9999-12-31', true), undefined)
  assert.equal(JSON.stringify(plan), before)
})
test('workload distinguishes free capacity, unknown estimates, and unassigned work', () => {
  const plan = starter('workload-calculator', 'vi', '2027-03-03')
  const a = assessWorkload(plan)
  assert.equal(a.overloads.length, 1)
  assert.equal(a.rows[0].assignments[0].excess, 60)
  plan.tasks[0].assigneeIds.push(plan.people[2].id)
  plan.tasks[1].effortMinutes = null
  plan.tasks[2].assigneeIds = []
  const b = assessWorkload(plan)
  assert.equal(b.unassigned, 1)
  assert.equal(b.rows[0].assignments[0].missing, 1)
  assert.equal(b.rows[0].assignments[0].minutes, 90)
  assert.equal(b.rows[2].assignments[0].minutes, 150)
  assert.equal(b.overloads.length, 0)
})
test('matrix samples cover each quadrant and keep exact priority across urgency changes', () => {
  const day = '2027-02-03'
  const plan = starter('eisenhower-matrix', 'en', day)
  const { groups } = arrange(plan.tasks, day)
  assert.ok(quadrants.every((q) => groups[q].length === 1))
  const next = placeIn(groups.now[0], 'plan', day)
  assert.equal(score(next.priority), 90)
  assert.equal(next.urgency, 'later')
})
test('page metadata distinguishes public screens in all languages and never invents reviews', () => {
  for (const lang of LANGUAGES) {
    const metas = (['home', 'templates', 'pricing'] as const).map((section) => pageMeta(section, lang))
    assert.equal(new Set(metas.map((m) => m.title)).size, 3)
    assert.equal(new Set(metas.map((m) => m.description)).size, 3)
    const markup = structuredPage({ ...metas[0], language: lang, kind: 'home' })
    assert.doesNotMatch(markup, /aggregateRating|ratingValue|"review"/)
    assert.match(markup, /SoftwareApplication/)
    const graph = JSON.parse(markup)['@graph']
    assert.ok(graph.some((r: { url: string }) => r.url === 'https://www.purrgress.app/'))
  }
  const safe = structuredPage({
    title: '</script>',
    description: '<draft>',
    url: 'https://www.purrgress.app/',
    language: 'en',
    kind: 'page',
  })
  assert.doesNotMatch(safe, /</)
  assert.ok(JSON.parse(safe))
})
