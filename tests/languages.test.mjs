import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

import solo from '../contracts/examples/solo.json' with { type: 'json' }
import studio from '../contracts/examples/studio.json' with { type: 'json' }
import tracking from '../contracts/examples/tracking.json' with { type: 'json' }
import { briefHeadings } from '../lib/brief-instructions.ts'
import { dayHeads, monthName, periodLabel, shortPeriod, timeLabel, weekDays } from '../lib/calendar-format.ts'
import { encodeDraft, restoreDraft } from '../lib/draft.ts'
import { duration } from '../lib/duration.ts'
import { examplePlan } from '../lib/example-language.ts'
import { briefChanges, repairText } from '../lib/external.ts'
import { catalogs, errorText, feedback, LocalizedError, translator } from '../lib/i18n.ts'
import { basicPlan, briefForEditing, newBrief, promptForPlan, revisePlan } from '../lib/intake.ts'
import { isLanguage, LANGUAGES, matchLanguage, periodName, preferredLanguage } from '../lib/languages.ts'
import { parseProjectPlanJson, validateProjectPlan } from '../lib/plan-validation.ts'
import { platformPayload } from '../lib/planning/platform.ts'
import { languageForModel, plannerInput, requestBody } from '../lib/planning/proposal.ts'
import { makePeriods } from '../lib/schedule.ts'

const tags = ['en', 'vi', 'ja', 'ko', 'zh-Hans', 'fr', 'es', 'pt']
const briefIn = (language) => ({
  ...newBrief(language),
  name: 'Kumo {0}',
  objective: 'Night trains',
  criteria: 'Map ready to print',
  timeZone: 'UTC',
  startDate: '2026-12-28',
  endDate: '2027-01-08',
})

test('URL overrides saved preference and browser languages, then falls back to English', () => {
  assert.deepEqual(LANGUAGES, tags)
  assert.equal(preferredLanguage('ja-JP', 'es', ['vi-VN']), 'ja')
  assert.equal(preferredLanguage('bad@@', 'fr-CA', ['ja']), 'fr')
  assert.equal(preferredLanguage(null, null, ['zh-TW', 'de', 'pt_BR', 'ko']), 'pt')
  assert.equal(preferredLanguage(null, 'invalid', ['ar']), 'en')
  assert.equal(preferredLanguage(null, null, []), 'en')
  for (const region of ['zh-CN', 'zh', 'zh-Hans', 'zh-SG', 'zh-Hans-HK'])
    assert.equal(matchLanguage(region), 'zh-Hans')
  for (const unsupported of ['zh-Hant', 'zh-TW', 'zh-HK', 'zh-Hant-CN', 'en-Latn-!']) {
    assert.equal(matchLanguage(unsupported), undefined)
  }
  for (const tag of tags) assert(isLanguage(tag))
  for (const value of ['zh-CN', 'en-GB', '__proto__', 'constructor', 'toString', 1, null])
    assert.equal(isLanguage(value), false)
})

test('all UI catalogs contain the same complete phrases and valid placeholders', () => {
  const keys = Object.keys(catalogs.en).sort()
  const tokens = (pattern) => [...new Set(pattern.match(/\{\d+\}/g) ?? [])].sort()
  for (const language of tags) {
    const tr = translator(language)
    if (language !== 'vi') assert.deepEqual(Object.keys(catalogs[language]).sort(), keys, language)
    for (const key of keys) {
      const pattern = tr(key)
      const context = language + ' / ' + key
      assert(pattern.length && pattern === pattern.trim(), context)
      assert.deepEqual(tokens(pattern), tokens(key), context)
      for (const match of pattern.matchAll(/\[(\d+):/g)) {
        assert(tokens(key).includes('{' + match[1] + '}'), context)
      }
      assert.doesNotMatch(tr(key, 1, 2, 3, 4, 5), /\[\d+:|\{\d+\}|undefined|NaN/, context)
    }
  }
})

test('plural selection uses the right count and user text is substituted once', () => {
  const en = translator('en')
  assert.equal(en('{0} việc', 0), '0 tasks')
  assert.equal(en('{0} việc', 1), '1 task')
  assert.equal(en('{0} việc trong {1} kỳ', 1, 3), '1 task across 3 periods')
  assert.equal(en('{0} việc trong {1} kỳ', 3, 1), '3 tasks across 1 period')
  assert.equal(translator('fr')('{0} việc', 1), '1 tâche')
  assert.equal(translator('fr')('{0}/{1} đã xong', 0, 1), '0/1 terminée')
  assert.equal(translator('es')('Đã xong {0}/{1}', 1, 2), '1/2 hechas')
  assert.equal(translator('pt')('Đã xong {0}/{1}', 1, 1), '1/1 concluída')
  const actual = 'Bản {1} · [0:a/b] $& \u{1f408}'
  for (const lang of tags) {
    const tr = translator(lang)
    assert(tr('Giao việc cho {0} ở {1}.', actual, '印刷').includes(actual))
    assert.equal(tr.message('__proto__'), '__proto__')
    assert.equal(tr.message('constructor'), 'constructor')
  }
})

test('changing the interface re-renders the latest feedback and preserves literal project text', () => {
  const title = 'Rewrite {1} · [0:one/many] · ✨'
  const notice = feedback('Đã lưu “{0}”.', title)
  assert.equal(translator('vi').message(notice), 'Đã lưu “' + title + '”.')
  assert.equal(translator('en').message(notice), 'Saved “' + title + '”.')
  assert.equal(translator('ja').message(notice), '「' + title + '」を保存しました。')
  assert.equal(translator('fr').message(feedback('Dòng {0}', 37)), 'Ligne 37')
})

test('all three downloadable examples validate and round-trip in every language', () => {
  for (const source of [solo, studio, tracking]) {
    const initial = structuredClone(source)
    const titles = new Set()
    for (const lang of tags) {
      const localized = examplePlan(source, lang)
      assert.equal(localized.project.language, lang)
      assert.deepEqual(parseProjectPlanJson(JSON.stringify(localized)).plan, localized, lang)
      assert.deepEqual(
        localized.tasks.map((t) => [t.id, t.dependsOn, t.assigneeIds, t.status]),
        source.tasks.map((t) => [t.id, t.dependsOn, t.assigneeIds, t.status]),
      )
      assert.deepEqual(examplePlan(source, source.project.language, localized), source)
      titles.add(localized.project.name)
    }
    assert.equal(titles.size, tags.length)
    assert.deepEqual(source, initial)
  }
})

test('switching a demo preserves edits, reordered rows, new tasks and slider progress', () => {
  const draft = structuredClone(examplePlan(tracking, 'fr'))
  draft.project.name = 'Mon projet {0}'
  draft.tasks.reverse()
  const selected = draft.tasks.find((t) => t.subtasks?.some((s) => s.kind === 'slider'))
  const part = selected.subtasks.find((s) => s.kind === 'slider')
  part.value = part.steps - 1
  part.title = 'Đã xong'
  selected.title = '日本語 / {0}'
  const extra = { ...selected, id: 'test-edit', title: 'Dự án' }
  draft.tasks.push(extra)
  const after = examplePlan(tracking, 'ko', draft)
  assert.equal(after.project.name, draft.project.name)
  assert.equal(after.tasks.find((t) => t.id === selected.id).title, selected.title)
  assert.deepEqual(
    after.tasks.find((t) => t.id === selected.id).subtasks.find((s) => s.id === part.id).value,
    part.value,
  )
  assert.equal(
    after.tasks.find((t) => t.id === selected.id).subtasks.find((s) => s.id === part.id).title,
    part.title,
  )
  assert.deepEqual(after.tasks.at(-1), extra)
  assert.equal(draft.project.language, 'fr')
})

test('a project keeps its language and field values through save, reload and calendar edits', () => {
  for (const language of tags) {
    const brief = briefIn(language)
    const plan = basicPlan(brief)
    assert.equal(plan.periods[0].label, periodName(language, 'week', 1))
    const draft = encodeDraft({
      mode: 'review',
      origin: 'brief',
      step: 3,
      plan,
      brief: { ...brief, documents: 'only for this session' },
      notes: [],
      source: '',
      coverage: [],
    })
    assert.doesNotMatch(draft, /only for this session/)
    assert.equal(restoreDraft(draft).brief.language, language)
    assert.deepEqual(restoreDraft(draft).plan, plan)
    assert.deepEqual(revisePlan(plan, briefForEditing(plan)), plan)
    assert.equal(
      validateProjectPlan({ ...plan, project: { ...plan.project, language: 'xx' } }).plan,
      null,
    )
    assert.throws(
      () => restoreDraft(draft.replaceAll('"language":"' + language + '"', '"language":"xx"')),
      /draft/,
    )
  }
})

test('calendar labels, days and fractional durations use the viewer’s locale and UTC date boundaries', () => {
  for (const lang of tags) {
    assert.equal(weekDays(lang).length, 7)
    assert.equal(new Set(dayHeads(lang)).size,7)
    assert.ok(dayHeads(lang).every((day,i)=>weekDays(lang)[i].startsWith(day)))
    const compact=shortPeriod('2026-12-31','2027-01-06',lang,false)
    assert.match(compact,/2026/)
    assert.match(compact,/2027/)
    assert.match(monthName(2027, 1, lang), /2027/)
    const range = periodLabel('2026-12-28', '2027-01-03', lang, false)
    assert.match(range, /2026/)
    assert.match(range, /2027/)
    assert.match(timeLabel('2024-02-29', lang), /29/)
    assert.equal(periodLabel('2024-02-29', '2024-02-29', lang), timeLabel('2024-02-29', lang))
  }
  assert.equal(duration(90, 'ja'), '1時間30分')
  assert.equal(duration(90, 'en'), '1 hr 30 min')
  assert.equal(duration(90, 'vi'), '1 giờ 30 phút')
  assert.equal(duration(2.5, 'fr'), '2,5 min')
})

test('the planning prompt is in the project language and discloses only approved excerpts', () => {
  for (const lang of tags) {
    const brief = { ...briefIn(lang), documents: 'Excerpt #D1', constraints: 'Notes for review' }
    const base = basicPlan(brief)
    const suffix = lang === 'vi' ? '' : '.' + lang
    const text = readFileSync('docs/ai/EXTERNAL-PROMPT' + suffix + '.txt', 'utf8')
    for (const include of [true, false]) {
      const prompt = promptForPlan(text, base, brief, include)
      const blocks = prompt.split('\n' + briefHeadings[lang] + '\n')
      assert.equal(blocks.length, 2, lang)
      const attached = JSON.parse(blocks[1].slice(blocks[1].indexOf('\n') + 1))
      assert.deepEqual(attached.plan, base)
      assert.equal(attached.constraints, brief.constraints)
      assert.equal(prompt.includes(brief.documents), include)
      assert.equal(Object.hasOwn(attached, 'sourceExcerpts'), include)
    }
    const input = requestBody({ base, constraints: '', excerpts: '' })
    const local = plannerInput(input)
    const hosted = platformPayload(input, 'test')
    assert.equal(local.language, lang)
    for (const instructions of [local.instructions, hosted.instructions])
      assert(instructions.includes(languageForModel[lang]))
    assert.equal(JSON.parse(hosted.input).language, lang)
    assert(!JSON.stringify([local, hosted]).includes(brief.documents))
  }
})

test('import diagnostics translate without copying arbitrary keys or project text', () => {
  const status = 'Trạng thái phải là in_progress theo tiến độ việc con.'
  const issues = [
    { severity: 'error', path: '/tasks/4/status', message: status },
    { severity: 'error', path: '/project/PRIVATE-KEY', message: 'Thiếu trường bắt buộc.' },
  ]
  const brief = briefIn('vi')
  const plan = basicPlan(brief)
  plan.project.language = 'ja'
  plan.project.timeZone = 'Asia/Tokyo'
  for (const lang of tags) {
    const tr = translator(lang)
    const text = repairText(issues, tr)
    assert.match(text, /\/tasks\/4\/status .*in_progress/)
    assert.match(text, /\/project\/\? /)
    assert.doesNotMatch(text, /PRIVATE-KEY|Kumo/)
    assert(text.includes(tr('Thiếu trường bắt buộc.')))
    assert.equal(tr.issue(status), tr('Trạng thái phải là {0} theo tiến độ việc con.', 'in_progress'))
    const diff = briefChanges(brief, plan, tr)
    assert.equal(diff.length, 2)
    assert(diff.some((s) => s.includes('Asia/Tokyo')))
    if (lang !== 'vi') assert.doesNotMatch([text, ...diff].join('\n'), /[ạ-ỹĐđ]/)
  }
})

test('calendar and edit errors can be displayed in a different language from the project', () => {
  const plan = structuredClone(examplePlan(studio, 'ja'))
  const period = { ...plan.periods[0], startDate: '2027-02-29' }
  const edit = briefForEditing(plan)
  edit.people = []
  for (const action of [
    () => makePeriods({ ...plan.project, cadence: 'custom', custom: [period] }),
    () => revisePlan(plan, edit),
  ]) {
    assert.throws(action, (err) => {
      assert(err instanceof LocalizedError)
      assert.equal(err.render(translator('vi')), err.message)
      const messages = tags.map((tag) => errorText(err, translator(tag), 'Kiểm tra lại ngày.'))
      assert.equal(new Set(messages).size, tags.length)
      assert.doesNotMatch(messages[0], /[ạ-ỹĐđ]|\{\d+\}/)
      return true
    })
  }
})

test('both schema versions use the same language tags as the interface', () => {
  for (const version of ['v1', 'v1.1']) {
    const schema = JSON.parse(readFileSync('contracts/project-plan.' + version + '.schema.json'))
    assert.deepEqual(schema.properties.project.properties.language.enum.toSorted(), tags.toSorted())
  }
})
