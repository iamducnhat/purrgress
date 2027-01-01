import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  keepSamplePlace,
  samplePlace,
  captionExample,
  captionCount,
  shiftDay,
  sampleDays,
  scheduleTrial,
} from '../lib/practice.ts'
import { translator } from '../lib/i18n.ts'
import { LANGUAGES } from '../lib/languages.ts'
import { SAMPLE_PLAN, scheduleExample, photoActivity } from '../lib/sample-plan.ts'
import { paceTrial, taskPace } from '../lib/pace.ts'
import { todayInZone } from '../lib/schedule.ts'
import { validateProjectPlan } from '../lib/plan-validation.ts'
import { dayStamp } from '../lib/timeline.ts'

test('all eight languages open the same editable caption trial and preserve the original book', () => {
  const pristine = structuredClone(SAMPLE_PLAN)
  for (const lang of LANGUAGES) {
    const t = translator(lang)
    for (const count of [0, 3, 7, 12]) {
      const normal = captionExample(t, count, false)
      const plus = captionExample(t, count, true)
      assert.deepEqual([normal.written.value, plus.written.value], [count, count])
      assert.equal(normal.work, plus.work)
      assert.equal(normal.overall, normal.work)
      if (count === 3) assert.equal(plus.overall, 15)
      if (count === 12) assert.equal(plus.overall, 60)
      assert.equal(plus.plan.schemaVersion, '1.4')
      for (const model of [normal, plus]) {
        const { plan, errors } = validateProjectPlan(model.plan)
        assert.ok(plan, lang + ': ' + JSON.stringify(errors)?.slice(0, 280))
      }
    }
  }
  assert.deepEqual(SAMPLE_PLAN, pristine)
})
test('only the captions demo illustrates three mornings of work, with and without review', () => {
  for (const lang of LANGUAGES) {
    for (const review of [false, true]) {
      const { task, plan, written } = captionExample(translator(lang), 6, review)
      const clock = photoActivity(plan, true)
      const zone = plan.project.timeZone
      const today = todayInZone(zone, new Date(clock.now()))
      const forecast = taskPace(task, clock.events, zone, today)
      assert.equal(today, '2027-03-10')
      assert.equal(forecast.finish, '2027-03-13')
      assert.equal(forecast.done, 6)
      assert.equal(forecast.stepTitle, review ? written.title : undefined)
      assert.equal(paceTrial(forecast).end, review ? task.dueDate : forecast.finish)
      assert.equal(taskPace(task, photoActivity(plan).events, zone, today), null)
    }
  }
})

test('calendar trial previews real dependency changes and never rewrites dates', () => {
  const plan = scheduleExample(),
    original = structuredClone(plan)
  const rows = sampleDays.map((day) => scheduleTrial(plan, day))
  assert.deepEqual(
    rows.map((r) => r.result.changes.length),
    [0, 0, 3, 4, 5],
  )
  assert.deepEqual(
    rows.map((r) => r.result.milestones.length),
    [0, 0, 1, 2, 2],
  )
  assert.deepEqual(
    rows.map((r) => r.total),
    [0, 1, 4, 5, 6],
  )
  // A later approval can move several tasks without moving the print proof itself.
  assert.deepEqual(
    rows.map((r) => r.proofDate),
    ['17', '17', '17', '17', '18'].map((day) => '2027-03-' + day),
  )
  assert(rows.every((r) => r.initial.moveDependents))
  assert.deepEqual(
    rows.map((r) => dayStamp(r.initial.end)),
    sampleDays.map((day) => '2027-03-' + day),
  )
  assert.equal(shiftDay('06'), '06')
  assert.deepEqual(plan, original)
})
test('practice URL only permits synthetic bounded values', () => {
  for (const input of [null, '-1', '13', '1.1', 'private', '3,2', '09', '1000000', '0x02'])
    assert.equal(captionCount(input), 3)
  assert.equal(captionCount('0'), 0)
  assert.equal(captionCount('12'), 12)
  assert.equal(shiftDay('12'), undefined)
  assert.equal(shiftDay('2027-03-08'), undefined)
})

test('saving a trial preserves the view in this tab without keeping any project text or a date proposal', () => {
  const data = new Map()
  const storage = { getItem: (key) => data.get(key), setItem: (key, value) => data.set(key, value) }
  const { plan, task } = captionExample(translator('vi'), 10, true)
  const place = { periodId: task.periodId, view: 'list', draft: 'not part of a view' }
  keepSamplePlace('first', place, storage)
  assert.deepEqual(samplePlace('first', plan, storage), { periodId: task.periodId, view: 'list' })
  assert.equal(samplePlace('unrelated', plan, storage), undefined)
  assert.equal(samplePlace('first', { ...plan, periods: [] }, storage), undefined)
  assert.equal([...data.values()][0].includes('not part'), false)
  keepSamplePlace('second', { periodId: '', view: 'gantt' }, storage)
  assert.equal(data.size, 1)
  assert.equal(samplePlace('first', plan, storage), undefined)
  assert.deepEqual(samplePlace('second', plan, storage), { periodId: '', view: 'gantt' })
  for (const bad of ['[', 'null', '["second","","delete"]', '["second","","gantt",1]']) {
    assert.equal(samplePlace('second', plan, { getItem: () => bad }), undefined)
  }
  const denied = {
    getItem() {
      throw new Error('denied')
    },
  }
  assert.equal(samplePlace('first', plan, denied), undefined)
  assert.doesNotThrow(() => keepSamplePlace('first', place, denied))
})
