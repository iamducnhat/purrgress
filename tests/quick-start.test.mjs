import { test } from 'node:test'
import assert from 'node:assert/strict'
import { LANGUAGES } from '../lib/languages.ts'
import { validateProjectPlan, parseProjectPlanJson } from '../lib/plan-validation.ts'
import { readPlanFile } from '../lib/plan-file.ts'
import { quickPlan, taskDefaults, appendTasks, newTask, taskCandidate, detectTaskList, readTasks, looksLikePlanJson } from '../lib/quick-plan.ts'
import { newBrief } from '../lib/intake.ts'
import { permissionExample, progressExample, SAMPLE_PLAN } from '../lib/sample-plan.ts'
import { saveEntry, readLibrary } from '../lib/library.ts'
import { indexPlan } from '../components/board/board-logic.ts'
import { taskState } from '../components/board/view.ts'

test('the quick form routes recognizable plans to review, including plans with JSON errors', () => {
  assert.equal(looksLikePlanJson(JSON.stringify(SAMPLE_PLAN)), true)
  assert.equal(looksLikePlanJson('Here is the plan\n\x60\x60\x60json\n{"project":{}}\n\x60\x60\x60'), true)
  assert.equal(looksLikePlanJson('{"schemaVersion":1,'), true)
  assert.equal(looksLikePlanJson('- [x] Edit "project": change the title'), false)
  assert.equal(looksLikePlanJson('Plan exam dates'), false)
})

test('an AI checklist uses exactly the same tasks and checkmarks as the home form', () => {
  const text = '- [x] Ôn chương 1\r\n- [ ] Làm đề thử\r\n- [X] Vẽ sơ đồ\r\n- [ ] Soát lại bài'
  const md = '\uFEFF```markdown\r\n# Ôn thi\r\n\r\n' + text + '\n```'
  const found = detectTaskList(md)
  assert.equal(found.heading, 'Ôn thi')
  assert.equal(detectTaskList(text).text, found.text)
  for (const lang of LANGUAGES) {
    const home = quickPlan(lang, 'Ôn thi', text).plan
    const imported = quickPlan(lang, found.heading, found.text).plan
    assert.deepEqual(imported.tasks, home.tasks)
    assert.deepEqual(quickPlan(lang, found.heading, md).plan.tasks, home.tasks)
    assert.deepEqual(imported.tasks.map(t => t.status), ['done', 'todo', 'done', 'todo'])
    assert.deepEqual(parseProjectPlanJson(JSON.stringify(imported)).plan, imported)
  }
})

test('the checklist route accepts marked lists but never harvests fragments of an AI reply', () => {
  for (const text of ['[ ] Send', '- [X] Done', '  1) One\n2. Two', '• One\n* Two', '+ One\n- Two'])
    assert.ok(detectTaskList(text))
  for (const text of [
    '', 'Just notes\nMore notes', '[]', '- just a dash', 'no list\n- [ ] item', '- [x] ok\n- [ ]',
    '- [ ] item\nDo not discard me', '{"project": \n- [ ] Broken\n}', JSON.stringify(SAMPLE_PLAN),
    '```json\n- [ ] item\n```', '```md\n- [ ] item', '```\n{"project": {}}\n```',
    '- [ ] notes\n```json\n{"project":{}}\n```',
  ]) assert.equal(detectTaskList(text), null)
  for (const bad of ['- [ ] ' + 'a'.repeat(201), '- [ ] work\n'.repeat(2001)]) {
    const { text } = detectTaskList(bad)
    const message = readTasks('en', text).message
    assert.ok(message)
    assert.equal(quickPlan('en', 'Study', text).message, message)
  }
})

test('file selection and drop accept a single UTF-8 checklist or JSON and keep the validation limits', async () => {
  const text = '# Ôn thi\r\n- [X] Soạn đề\r\n- [ ] Giải đề'
  for (const file of ['plan.md', 'Plan.MARKDOWN', 'ôn tập.txt']) {
    const source = await readPlanFile([new File(['\uFEFF', text], file)])
    assert.equal(source.filename, file)
    assert.equal(source.text, text)
    const list = detectTaskList(source.text)
    const plan = quickPlan('vi', list.heading, list.text).plan
    assert.equal(plan.project.name, 'Ôn thi')
    assert.deepEqual(plan.tasks.map(t => t.status), ['done', 'todo'])
  }
  const data = JSON.stringify(SAMPLE_PLAN)
  const json = new File([data], 'sample.JSON')
  const source = await readPlanFile([json])
  assert.equal(detectTaskList(source.text), null)
  assert.equal(parseProjectPlanJson(source.text).plan.project.name, SAMPLE_PLAN.project.name)
  await assert.rejects(readPlanFile([json, json]), /một tệp/)
  await assert.rejects(readPlanFile([new File([text], 'p.pdf')]), /Markdown/)
  await assert.rejects(readPlanFile([new File(['  '], 'p.md')]), /trống/)
  await assert.rejects(readPlanFile([new File([new Uint8Array([0xff])], 'p.txt')]), /UTF-8/)
  await assert.rejects(readPlanFile([new File(['x'.repeat(2097153)], 'p.txt')]), /2 MiB/)
})

test('a checklist after the planning questions keeps team, periods and objectives', () => {
  const brief = { ...newBrief('en'), name:'Finals', objective:'Study together', criteria:'Review every topic',
    people:[{ id:'sam',name:'Sam',role:'Editor',capacityMinutesPerWeek:120 }] }
  const plan = quickPlan('en', brief.name, '- [x] Notes\n- [ ] Read', brief).plan
  assert.equal(plan.project.objective, brief.objective)
  assert.equal(plan.project.startDate, brief.startDate)
  assert.deepEqual(plan.people, brief.people)
  assert.ok(plan.tasks.every(t => t.periodId === plan.periods[0].id && t.goalId === plan.goals[0].id))
  assert.equal(plan.tasks[0].status, 'done')
})

test('a pasted list becomes a real board that can be reopened and exported in every language', () => {
  for (const lang of LANGUAGES) {
    const { plan } = quickPlan(
      lang,
      '  Birthday picnic ',
      '- Pick a date\r\n\r\n• Invite friends\n3. Buy juice',
    )
    assert.equal(plan.project.language, lang)
    assert.equal(plan.project.name, 'Birthday picnic')
    assert.equal(plan.periods.length, 1)
    assert.equal(
      Date.parse(plan.project.endDate) - Date.parse(plan.project.startDate),
      27 * 86400_000,
    )
    assert.deepEqual(
      plan.tasks.map((t) => t.title),
      ['Pick a date', 'Invite friends', 'Buy juice'],
    )
    assert.ok(plan.tasks.every((t) => t.status === 'todo' && !t.dueDate && !t.assigneeIds.length))
    plan.tasks[1].status = 'done'
    const disk = new Map()
    const storage = {
      getItem: (key) => disk.get(key) ?? null,
      setItem: (key, v) => disk.set(key, v),
      removeItem: (key) => disk.delete(key),
      get length() {
        return disk.size
      },
      key: (i) => [...disk.keys()][i] ?? null,
    }
    saveEntry(storage, { id: crypto.randomUUID(), plan, updated: 0, revision: 0, sample: false })
    const saved = readLibrary(storage).entries[0]
    assert.deepEqual(parseProjectPlanJson(JSON.stringify(saved.plan)).plan, plan)
  }
})

test('a project name is enough, and each batch is atomic in every language', () => {
  for (const language of LANGUAGES) {
    const { plan } = quickPlan(language, 'Radio', ' \n ')
    assert.deepEqual(plan.tasks, [])
    assert.deepEqual(parseProjectPlanJson(JSON.stringify(plan)).plan, plan)
    const placement = { periodId: plan.periods[0].id, goalId: plan.goals[0].id }
    const input = '- [x] Tune\r- [ ] Check the mix\n1. [X] Record\n[ ] Publish\nConfirm'
    const a = appendTasks(plan, language, input, placement, true)
    assert.deepEqual(
      a.added.map((t) => t.status),
      ['done', 'todo', 'done', 'todo', 'done'],
    )
    assert.deepEqual(
      a.added.map((t) => t.title),
      ['Tune', 'Check the mix', 'Record', 'Publish', 'Confirm'],
    )
    assert.deepEqual(plan.tasks, [])
    assert.ok(appendTasks(plan, language, 'ok\n' + 'x'.repeat(201), placement, false).message)
    assert.ok(appendTasks(plan, language, '  ', placement, false).message)
    assert.ok(appendTasks(a.plan, language, 'x\n'.repeat(1996), placement, false).message)
    assert.ok(appendTasks(plan, language, 'ok', { ...placement, goalId: 'missing' }, false).message)
    assert.equal(quickPlan(language, 'Radio', input).plan.tasks[0].status, 'done')
    const b = appendTasks(a.plan, language, 'Confirm', placement, false)
    assert.notEqual(b.added[0].id, a.added[4].id)
    assert.equal(a.plan.tasks.length, 5)
    assert.equal(b.plan.tasks.length, 6)
    assert.ok(validateProjectPlan(b.plan).plan)
  }
})

test('quick capture keeps the active assignment, a follow-up only inherits placement and its link', () => {
  const original = structuredClone(SAMPLE_PLAN)
  const t = original.tasks[0]
  const placement = {
    periodId: original.periods[1].id,
    goalId: original.goals[1].id,
    memberId: original.people[1].id,
  }
  const { plan, added } = appendTasks(original, 'en', 'Proof\nPrint', placement, false)
  assert.ok(
    added.every(
      (task) =>
        task.periodId === placement.periodId &&
        task.goalId === placement.goalId &&
        task.assigneeIds[0] === placement.memberId,
    ),
  )
  assert.equal(plan.tasks.length, original.tasks.length + 2)
  const follow = newTask(placement, t)
  assert.equal(follow.periodId, t.periodId)
  assert.equal(follow.goalId, t.goalId)
  assert.deepEqual(follow.dependsOn, [t.id])
  assert.deepEqual(follow.assigneeIds, [])
  assert.deepEqual(original, SAMPLE_PLAN)
})

test('missing names and overlong lists are rejected without silently truncating the user’s work', () => {
  assert.equal(quickPlan('vi', ' ', 'X').field, 'name')
  assert.match(quickPlan('en', 'Board', 'ok\n' + 'a'.repeat(201)).message, /Task 2/)
  assert.equal(quickPlan('en', 'Board', 'abc\n'.repeat(2001)).field, 'tasks')
  const { plan } = quickPlan('en', 'Board', '-3°C\n1.5 cups\nGo\nGo')
  assert.deepEqual(
    plan.tasks.map((t) => t.title),
    ['-3°C', '1.5 cups', 'Go', 'Go'],
  )
  assert.equal(new Set(plan.tasks.map((t) => t.id)).size, 4)
  const t = taskDefaults({
    ...plan.tasks[0],
    description: '',
    definitionOfDone: '',
    title: 'New task',
  })
  assert.equal(t.description, 'New task')
  assert.equal(t.definitionOfDone, 'New task')
  assert.equal(taskDefaults({ ...t, description: 'Custom' }).description, 'Custom')
})

test('checking permission unlocks the next task and preserves paper progress without modifying the sample', () => {
  const original = structuredClone(SAMPLE_PLAN)
  const { plan, taskId } = progressExample('2,1,0,1')
  const selection = (board) =>
    taskState(
      board.tasks.find((t) => t.id === 'chot-anh'),
      indexPlan(board),
    )
  assert.equal(selection(plan), 'blocked')
  const approved = permissionExample(plan, true)
  assert.equal(selection(approved), 'ready')
  assert.ok(validateProjectPlan(approved).plan)
  assert.deepEqual(
    approved.tasks.find((t) => t.id === taskId),
    plan.tasks.find((t) => t.id === taskId),
  )
  assert.equal(selection(permissionExample(plan, false)), 'blocked')
  assert.deepEqual(SAMPLE_PLAN, original)
})

test('a checklist mixed with ordinary text previews all the lines, including work already done',()=>{
  const text='[x] Chọn công ty\nĐọc 20 trang báo cáo\nLàm slide sau khi đọc xong báo cáo'
  for(const raw of [text, '# Tài chính\r\n'+text.replaceAll('\n','\r\n'),'\x60\x60\x60text\n'+text+'\n\x60\x60\x60']){
    const candidate=taskCandidate(raw)
    assert.equal(candidate.text,text)
    const created=quickPlan('vi','Tài chính',candidate.text).plan
    assert.deepEqual(created.tasks.map(t=>t.title),text.slice(4).split('\n'))
    assert.deepEqual(created.tasks.map(t=>t.status),['done','todo','todo'])
    assert.equal(parseProjectPlanJson(JSON.stringify(created)).issues.some(i=>i.severity==='error'),false)
  }
  const checked=taskCandidate('☑ Chọn công ty\n☐ Đọc báo cáo\n✓ Gửi bài')
  assert.deepEqual(readTasks('vi',checked.text).items.map(x=>x.status),['done','todo','done'])
})

test('an explicit import accepts ordinary lines but background paste leaves prose and structured data alone',()=>{
  const lines='Read two chapters\nWrite up the conclusion'
  assert.equal(taskCandidate(lines),null)
  assert.equal(taskCandidate(lines,true).text,lines)
  for(const raw of ['[x] test\n{\n"project":{}','\x60\x60\x60json\n[x] task\n\x60\x60\x60','[x] task\n- [ ]','{"project":','[1,2]','[x] Done\n"version": 2','[x] Done\n\n# More','', 'a'.repeat(2*1024*1024+1)]){
    assert.equal(taskCandidate(raw,true),null)
    assert.equal(taskCandidate(raw,false),null)
  }
})
