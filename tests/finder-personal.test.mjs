import assert from 'node:assert/strict'
import test from 'node:test'
import { eligibleQuery, finderAccess } from '../lib/action-suggestions.ts'
import {
  actionRef, taskRef, readRefs, changeStar, remember, recentLimit, starLimit, finderKeys,
  forgetLocalFinder,
} from '../lib/finder-history.ts'
import { updateValues, initialPreferences, readLocalOverride } from '../lib/preferences.ts'
import { translator } from '../lib/i18n.ts'
import { LANGUAGES } from '../lib/languages.ts'

test('personal paid access and an invited Team seat have different scopes', () => {
  const board = { id: 'a', workspaceId: 'shared', archived: false }
  const info = {
    personal: 'mine',
    workspaces: [{ id: 'shared', tier: 'team' }, { id: 'mine', tier: 'free' }],
  }
  assert.equal(finderAccess(undefined, info, board), undefined)
  assert.equal(finderAccess('me', null, board), undefined)
  assert.equal(finderAccess('me', info), undefined)
  assert.equal(finderAccess('me', info, { ...board, archived: true }), undefined)
  assert.equal(finderAccess('me', info, { ...board, workspaceId: 'other' }), undefined)
  assert.deepEqual(finderAccess('me', info, board), { account: 'me', project: 'a' })
  info.workspaces[0].tier = 'pro'
  assert.equal(finderAccess('me', info, board), undefined)
  for (const tier of ['pro', 'team']) {
    info.workspaces[1].tier = tier
    assert.deepEqual(finderAccess('me', info, board), { account: 'me' })
    assert.deepEqual(finderAccess('me', info), { account: 'me' })
  }
})

test('short terms, credentials, pasted links and contact details stay local', () => {
  for (const text of [undefined, 1, {}, 'hi', 'a   b', 'a1', '0123456', 'x'.repeat(161),
    'ask example.org', 'https://example.org', 'name@example.net', 'OTP: 123456',
    'api key 123', 'password text', 'x'.repeat(29), 'tel 098 421 0987',
    'ask\nagain', 'C:\\demo\\notes', '/Users/example/file', 'enter my PIN'])
    assert.equal(eligibleQuery(text), false, String(text))
  for (const text of ['lùi hai ngày thì sao?', 'do this every Tuesday', 'décale de 2 jours',
    'quién espera', 'quem pode ajudar', '紧急', '予定', '일정'])
    assert.equal(eligibleQuery(text), true)
})

test('an AI opt-in is account-only, explicit and independent of favorites or display resets', () => {
  const opts = updateValues('account', { language: 'vi' }, { kind: 'drexActions', value: true }, {})
  const saved = updateValues('account', opts, { kind: 'finderStars', value: [actionRef('gantt')] }, opts)
  assert.deepEqual(saved, { language: 'vi', drexActions: true, finderStars: ['a:gantt'] })
  const off = updateValues('account', saved, { kind: 'drexActions', value: false }, saved)
  assert.deepEqual(off.finderStars, saved.finderStars)
  assert.equal(off.drexActions, false)
  assert.throws(() => updateValues('project', {}, { kind: 'drexActions', value: true }, opts))
  assert.throws(() => updateValues('account', {}, { kind: 'drexActions', value: 'true' }, opts))
  assert.equal(initialPreferences(() => null, 'vi').drexActions, undefined)
  assert.deepEqual(readLocalOverride(JSON.stringify(saved)), {})
  const project = { layout: { gantt: true }, finderStars: [taskRef('first')] }
  assert.deepEqual(updateValues('project', project, { kind: 'reset' }, opts), { finderStars: ['t:first'] })
  for (const [scope, value] of [['account', ['t:first']], ['project', ['a:map']],
    ['project', ['t:first', 't:first']], ['account', ['search phrase']], ['account', ['a:has spaces']]])
    assert.throws(() => updateValues(scope, {}, { kind: 'finderStars', value }, {}))
})

test('recents contain unique opens, not query strings, and invalid storage stays inert', () => {
  let stack = []
  for (let i = 0; i < recentLimit + 4; i++) stack = remember(taskRef('t' + i), stack)
  assert.equal(stack.length, recentLimit)
  assert.equal(stack.includes('t:t0'), false)
  const picked = remember('t:t5', stack)
  assert.equal(picked[0], 't:t5')
  assert.equal(picked.length, recentLimit)
  assert.equal(remember('which classmate has time?', picked), picked)
  assert.deepEqual(readRefs('null'), [])
  assert.deepEqual(readRefs('{'), [])
  assert.deepEqual(readRefs('["t:good","t:good","a:map",null,{},false,"bad"]'), ['t:good', 'a:map'])
  assert.deepEqual(changeStar('a:map', ['a:map']), [])
  assert.deepEqual(changeStar('a:map', []), ['a:map'])
  assert.equal(changeStar('a:map', Array(starLimit).fill('a:other')), null)
})

test('recents never resolve across project, session owner, demo or storage boundaries', () => {
  const project = { id: 'a', cloud: false }
  const scopes = [finderKeys(undefined, project), finderKeys('m', project), finderKeys('s', project),
    finderKeys('m', { ...project, id: 'ab' }), finderKeys('m', { ...project, sample: true }),
    finderKeys('m', { ...project, cloud: true })]
  const keys = scopes.flatMap(({ recent, tasks }) => [recent, tasks])
  assert.equal(new Set(keys).size, keys.length)
  const store = new Map(keys.map((key) => [key, true]))
  forgetLocalFinder({
    get length() { return store.size },
    key: (i) => [...store.keys()][i],
    removeItem: (key) => store.delete(key),
  }, project.id)
  assert.deepEqual([...store.keys()], keys.slice(6))
})

test('user-facing labels explain suggestions, favorites and history without a provider name', () => {
  for (const lang of LANGUAGES) {
    const t = translator(lang)
    for (const label of ['Gợi ý bằng AI', 'AI đang tìm thao tác…', 'Theo từ khóa', 'Gần đây',
      'Tìm theo từ khóa và nhận gợi ý bằng AI', 'Đã đánh sao', 'Bỏ sao “{0}”', 'Đánh sao “{0}”']) {
      const message = t(label, 'book')
      assert.doesNotMatch(message, /Nace|Drex|\{0\}/i)
      if (lang !== 'vi') assert.notEqual(message, label)
    }
    for (const n of [1, 2]) assert.doesNotMatch(t('AI gợi ý {0} thao tác', n), /[\[\]{}]/)
  }
})
