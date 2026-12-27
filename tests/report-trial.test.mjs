import { test } from 'node:test'
import assert from 'node:assert/strict'
import { translator } from '../lib/i18n.ts'
import { LANGUAGES } from '../lib/languages.ts'
import { SAMPLE_PLAN } from '../lib/sample-plan.ts'
import { validateProjectPlan } from '../lib/plan-validation.ts'
import { strength, corroboration, eligible } from '../lib/evidence.ts'
import {
  trialReview,
  trialParameters,
  reviewChoice,
  reviewReceipt,
  reviewExample,
} from '../lib/report-trial.ts'

const t = translator('vi')
const votes = ['nn', 'ny', 'nq', 'yn', 'yy', 'yq', 'qn', 'qy', 'qq']

test('tour links only carry two fictional responses and an optional view', () => {
  for (const pair of votes)
    for (const view of [null, 'masked', 'full']) {
      const trial = { votes: pair, view }
      const params = trialParameters(trial)
      assert.deepEqual(trialReview(new URLSearchParams('lang=vi&lesson=proof' + params)), trial)
    }
  assert.equal(trialParameters({ votes: 'nn', view: null }), '')
  const bogus = new URLSearchParams(
    'votes=yyscript&sampleReport=private&name=Sam&project=1&code=70&proof=personal',
  )
  assert.deepEqual(trialReview(bogus), { votes: 'nn', view: null })
  assert.equal(trialParameters(trialReview(bogus)), '')
})

test('each teammate can change or withdraw their review and a question takes precedence', () => {
  let pair = 'nn'
  const check = (state, confirmations, questions) =>
    assert.deepEqual(strength(reviewReceipt(t, pair)), { state, confirmations, questions })
  check('waiting', 0, 0)
  pair = reviewChoice(pair, 'An', 'confirm')
  check('confirmed', 1, 0)
  pair = reviewChoice(pair, 'Nam', 'question')
  check('disputed', 1, 1)
  pair = reviewChoice(pair, 'An', 'question')
  check('disputed', 0, 2)
  pair = reviewChoice(pair, 'Nam', 'question')
  check('disputed', 0, 1)
  pair = reviewChoice(pair, 'Nam', 'confirm')
  pair = reviewChoice(pair, 'An', 'confirm')
  check('confirmed', 2, 0)
  assert.equal(reviewChoice(pair, 'Linh', 'confirm'), pair)
  assert.equal(reviewChoice(pair, 'An', 'confirm'), 'ny')
})

test('sample instructor views agree on the work and hide free text in every language', () => {
  const before = JSON.stringify(SAMPLE_PLAN)
  for (const language of LANGUAGES)
    for (const pair of votes) {
      const tr = translator(language)
      const full = reviewExample(tr, pair, 'full')
      const masked = reviewExample(tr, pair, 'masked')
      const publicText = JSON.stringify(masked)
      assert.deepEqual(validateProjectPlan(JSON.parse(JSON.stringify(full.plan))).issues, [])
      const totals = corroboration(full.receipts)
      assert.equal(totals.entries, 5)
      assert.equal(totals.confirmed, pair.includes('q') || pair === 'nn' ? 4 : 5)
      assert.equal(totals.disputed, Number(pair.includes('q')))
      assert.deepEqual(corroboration(masked.receipts), totals)
      assert.deepEqual(
        full.plan.tasks.map((x) => [x.id, x.status, x.assigneeIds, x.dependsOn]),
        masked.plan.tasks.map((x) => [x.id, x.status, x.assigneeIds, x.dependsOn]),
      )
      assert.equal(masked.proof, false)
      assert.equal(masked.names, false)
      assert.equal(masked.plan.project.name, '')
      const hidden = [full.plan.project.name, ...full.plan.tasks.map((x) => x.title)]
      for (const [i, entry] of full.receipts.entries()) {
        const redacted = masked.receipts[i]
        assert.equal(entry.actor.person, redacted.actor.person)
        assert.equal(
          entry.actor.label,
          full.plan.people.find((person) => person.id === entry.actor.person)?.name,
        )
        assert.ok(entry.note)
        assert.equal(redacted.note, undefined)
        assert.equal(redacted.url, undefined)
        assert.deepEqual(strength(redacted), strength(entry))
        assert.ok(entry.checks.every((c) => eligible(c.actor, entry)))
        assert.ok(redacted.checks.every((c) => !c.reason))
        assert.ok(
          entry.changes.every((change) =>
            full.plan.tasks.some((task) => task.id === change.task && task.title === change.title),
          ),
        )
        hidden.push(entry.note, ...entry.checks.map((c) => c.reason).filter(Boolean))
      }
      for (const label of hidden)
        assert.equal(publicText.includes(label), false, language + ' ' + label)
      assert.doesNotMatch(publicText, /\b(?:Linh|Nam|An)\b/)
    }
  assert.equal(JSON.stringify(SAMPLE_PLAN), before)
})
