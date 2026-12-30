import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { examplePlan } from '../lib/example-language.ts'
import { LANGUAGES } from '../lib/languages.ts'
import { parseProjectPlanJson } from '../lib/plan-validation.ts'
import { permissionExample, progressExample, LAUNCH_PLAN, SAMPLE_PLAN } from '../lib/sample-plan.ts'
import { completion, targetPeriod } from '../brand/purrgress/sample.mjs'
import { metrics } from '../lib/subtasks.ts'
import { copy, priorities, roadmapPlan } from '../web/tour/data.ts'

function roundTrip(plan) {
  const result = parseProjectPlanJson(JSON.stringify(plan))
  assert.deepEqual(result.issues, [])
  assert.ok(result.plan)
  return result.plan
}

test('the launch board leaves one unblocked checkbox for the visitor and resets independently', () => {
  const board = roundTrip(LAUNCH_PLAN)
  const unfinished = board.tasks.filter((t) => t.status !== 'done')
  assert.equal(board.tasks.length, 11)
  assert.equal(unfinished.length, 1)
  const [last] = unfinished
  assert.equal(last.title, 'Make the cat smile')
  assert.equal(last.periodId, targetPeriod(board, 'project'))
  assert.equal(last.dueDate, board.project.endDate)
  assert.deepEqual(last.assigneeIds, [board.people.find((p) => p.name === 'You').id])
  assert.ok(last.dependsOn.every((id) => board.tasks.find((t) => t.id === id)?.status === 'done'))
  const finished = structuredClone(board)
  finished.tasks.find((t) => t.id === last.id).status = 'done'
  assert.equal(completion(board, roundTrip(finished), last.id), 'project')
  assert.equal(roundTrip(LAUNCH_PLAN).tasks.filter((t) => t.status === 'done').length, 10)
  assert.notEqual(board.project.name, SAMPLE_PLAN.project.name)
})

test('the paper test carries every slider and checkbox combination into the sample without changing the original', () => {
  const original = structuredClone(SAMPLE_PLAN)
  const { plan, taskId } = progressExample()
  const paper = (source) => source.tasks.find((task) => task.id === taskId)
  assert.equal(metrics(paper(plan).subtasks).percent, 38)
  let count = 0
  for (let a = 0; a <= 2; a++) {
    for (let b = 0; b <= 2; b++) {
      for (const c of [0, 1]) {
        for (const d of [0, 1]) {
          const steps = [a, b, c, d]
          const sample = progressExample(steps.join(','))
          const task = paper(roundTrip(sample.plan))
          assert.deepEqual(
            task.subtasks.map((part) => part.value),
            steps,
          )
          assert.equal(metrics(task.subtasks).percent, Math.round((a / 2 + b / 2 + c + d) * 25))
          assert.equal(
            task.status,
            steps.every((n, i) => n === task.subtasks[i].steps)
              ? 'done'
              : steps.some(Boolean)
                ? 'in_progress'
                : 'todo',
          )
          count++
        }
      }
    }
  }
  assert.equal(count, 36)
  let translated = progressExample('1,1,1,0').plan
  for (const lang of LANGUAGES) {
    translated = roundTrip(examplePlan(SAMPLE_PLAN, lang, translated))
    assert.equal(translated.project.language, lang)
    assert.equal(metrics(paper(translated).subtasks).percent, 50)
  }
  assert.deepEqual(SAMPLE_PLAN, original)
})

test('the paper test and permission trial stay independent when reopened in another language', () => {
  const done = (p) => p.tasks.filter((t) => t.status === 'done').length
  for (const lang of LANGUAGES) {
    const paper = progressExample('2,2,1,1')
    const item = (p) => p.tasks.find((t) => t.id === paper.taskId)
    const permission = (p) => p.tasks.find((t) => t.id === 'xac-nhan')
    const sample = (approved) =>
      examplePlan(SAMPLE_PLAN, lang, permissionExample(paper.plan, approved))
    const both = roundTrip(sample(true))
    assert.equal(done(both), 3)
    assert.equal(item(both).status, 'done')
    assert.equal(permission(both).status, 'done')
    const reopened = roundTrip(sample(false))
    assert.equal(done(reopened), 2)
    assert.equal(item(reopened).status, 'done')
    assert.notEqual(permission(reopened).status, 'done')
    const resetPaper = permissionExample(progressExample().plan, true)
    assert.equal(done(resetPaper), 2)
    assert.equal(permission(resetPaper).status, 'done')
    assert.equal(metrics(item(resetPaper).subtasks).percent, 38)
    assert.ok(copy[lang].historyText.includes('An') && copy[lang].historyText.includes('Linh'))
    assert.ok(copy[lang].intro.trim().length > 0)
    assert.ok(copy[lang].approved.trim().length > 0)
    assert.notEqual(copy[lang].approved, copy[lang].intro)
    assert.equal('themesText' in copy[lang], false)
    assert.match(copy[lang].mobile[0], /iOS/i)
    assert.match(copy[lang].mobile[0], /Android/i)
  }
  assert.equal(copy.en.themes, 'Try a cat')
  assert.match(copy.en.mobile[0], /widget/i)
  assert.match(copy.vi.mobile[0], /Widget/)
  assert.equal(done(SAMPLE_PLAN), 1)
})

test('incomplete, malformed or out-of-range steps never partially update the paper test', () => {
  const before = progressExample()
  for (const raw of [
    '',
    '1,1,1',
    '1,1,1,0,1',
    '1,1,1,',
    '3,1,1,1',
    '1,1,0,2',
    '-1,0,1,0',
    '1e0,1,1,0',
    '1.0,1,1,0',
    '01,1,1,0',
    ' 1,1,1,0',
    '1,1,1,0\n',
    'NaN,1,1,0',
    '0,'.repeat(4096),
    '{"tasks":[]}',
    '1,1,1,__proto__',
  ])
    assert.equal(progressExample(raw), null, raw.slice(0, 32))
  assert.deepEqual(progressExample(), before)
})

test('every tour has the same priorities and an editable, undated copy that reopens as a project', () => {
  assert.deepEqual(Object.keys(copy).sort(), [...LANGUAGES].sort())
  const day = new Date('2028-02-15T23:58:00Z')
  for (const lang of LANGUAGES) {
    const t = copy[lang]
    assert.deepEqual(Object.keys(t).sort(), Object.keys(copy.en).sort())
    for (const [key, value] of Object.entries(t)) {
      for (const field of [value].flat())
        assert.ok(field.trim() && field === field.trim(), lang + ' ' + key)
    }
    const board = roundTrip(roadmapPlan(lang, day))
    assert.equal(board.project.language, lang)
    assert.deepEqual(board.project.successCriteria, [t.roadmapIntro])
    assert.equal(board.project.startDate, '2028-02-15')
    assert.equal(board.project.endDate, '2028-03-13')
    assert.equal(board.milestones.length, 0)
    assert.deepEqual(
      board.tasks.map((task) => task.id),
      [
        'workflow-forecast', 'recovery-options', 'routine-templates', 'handoff', 'mobile',
        'stalled-work', 'cross-project-load', 'daily-targets', 'action-search',
        'linked-evidence', 'scheduled-reports', 'live-calendar', 'github', 'chat', 'documents',
      ],
    )
    for (const shipped of [
      'undo',
      'today',
      'templates',
      'repeat',
      'accounts',
      'calendar',
      'comments',
      'replan',
      'sources',
      'capacity',
    ]) {
      assert.ok(t[shipped][1].length > 10)
      assert.ok(!board.tasks.some((task) => task.id === shipped))
    }
    assert.deepEqual(
      board.goals.map((g) => g.name),
      priorities.map((group) => t[group.id]),
    )
    assert.deepEqual(
      board.tasks.map((task) => task.id),
      priorities.flatMap((group) => group.items),
    )
    for (const group of priorities) {
      for (const id of group.items) {
        const task = board.tasks.find((item) => item.id === id)
        assert.equal(task.status, 'todo')
        assert.equal(task.dueDate, null)
        assert.equal(task.goalId, group.id)
        assert.equal(task.priority, group.priority)
        assert.deepEqual([task.title, task.description, task.definitionOfDone], t[id])
        assert.notEqual(task.definitionOfDone, task.description)
        if (lang !== 'en') {
          assert.notEqual(task.description, copy.en[id][1], lang + ' ' + id)
          assert.notEqual(task.definitionOfDone, copy.en[id][2], lang + ' ' + id)
        }
      }
    }
    board.tasks[0].status = 'done'
    assert.equal(roundTrip(board).tasks[0].status, 'done')
    assert.equal(roadmapPlan(lang, day).tasks[0].status, 'todo')
  }
})

test('both READMEs link to hands-on examples on home, the library, pricing and the editable roadmap', () => {
  for (const [lang, file] of [
    ['en', 'README.md'],
    ['vi', 'README.vi.md'],
  ]) {
    const t = copy[lang]
    const readme = readFileSync(file, 'utf8')
    const tour = 'https://www.purrgress.app/tour?lang=' + lang
    const home='https://www.purrgress.app/?lang='+lang
    for (const suffix of ['#tour','#roadmap','&lesson=captions#practice','&lesson=dates&shift=08#practice'])
      assert.ok(readme.includes('](' + home + suffix + ')'),file+' '+suffix)
    assert.ok(readme.includes(']('+tour+'&view=roadmap)'))
    for (const page of ['projects','pricing'])
      assert.ok(readme.includes('](https://www.purrgress.app/'+page+'?lang='+lang+')'))
    assert.doesNotMatch(readme,/purrgress\.app\/tour\?lang=\w+&lesson=/)
    assert.ok(readme.includes(t.roadmapIntro), file + ' roadmap intro')
    const rows = readme
      .split('## ' + t.roadmap + '\n')[1]
      .split('\n')
      .filter((line) => line.startsWith('|'))
      .slice(2)
    assert.equal(rows.length, priorities.length)
    priorities.forEach(({ id, items }, i) => {
      assert.ok(rows[i].startsWith('| ' + t[id] + ' |'))
      const first = rows[i].indexOf(t[items[0]][0])
      assert.ok(first > 0)
      for (const key of items)
        assert.ok(rows[i].includes('[' + t[key][0] + '](' + tour + '&view=roadmap&idea=' + key + ')'), key)
      for (let j = 1; j < items.length; j++) {
        assert.ok(rows[i].indexOf(t[items[j - 1]][0]) < rows[i].indexOf(t[items[j]][0]))
      }
    })
  }
})
