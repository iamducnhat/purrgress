import assert from 'node:assert/strict'
import test from 'node:test'
import { setImmediate as settle } from 'node:timers/promises'
import { PreferenceStore } from '../lib/cloud/preference-store.ts'
import { oldSidebarKey, defaults, displayKey, displayText } from '../lib/display.ts'
import { displayRequest } from '../lib/display-prompt.ts'
import { overrideKey, THEME_KEY } from '../lib/library.ts'
import { APPEARANCE_KEY } from '../lib/themes.ts'
import {
  initialPreferences,
  readLocalOverride,
  resolveLayout,
  updateValues,
  saveLocalOverride,
  scopedWrite,
  themeOf,
  emptyAuthor,
} from '../lib/preferences.ts'
import { authorEntry, authorKey, authorId } from '../lib/author-links.ts'
import { extraCall } from '../scripts/mcp-tools.mjs'
import { starterCards } from '../lib/hub.ts'

const account = (values = {}, project = {}, revision = 1) => ({
  account: { revision, values },
  project: { revision: 0, values: project },
  author: emptyAuthor,
})
function deferred() {
  let deliver, fail
  const promise = new Promise((res, rej) => {
    deliver = res
    fail = rej
  })
  return { promise, deliver, fail }
}
function fixture() {
  const calls = []
  let signals = 0
  const store = new PreferenceStore(
    'u',
    (op, body) => {
      const reply = deferred()
      calls.push({ op, body, ...reply })
      return reply.promise
    },
    () => ({ language: 'vi', layout: { start: 'auto' } }),
    () => {
      signals++
    },
  )
  return { store, calls, signals: () => signals }
}

test('first sign-in imports only display choices, never project IDs, drafts or author names', () => {
  assert.equal(initialPreferences(() => null, 'vi').theme, 'calico-cat')
  const allowed = [displayKey, oldSidebarKey, THEME_KEY, APPEARANCE_KEY]
  const guest = {
    [displayKey]: displayText({ owner: 'hide' }),
    [oldSidebarKey]: '1',
    [THEME_KEY]: 'tabby-cat',
    [APPEARANCE_KEY]: 'dark',
    [overrideKey('only-here')]: JSON.stringify({ layout: { workflows: false } }),
    name: 'Private name',
    draft: 'Keep this secret',
  }
  const prefs = initialPreferences((k) => {
    assert.ok(allowed.includes(k))
    return guest[k] ?? null
  }, 'vi')
  assert.deepEqual(prefs, {
    theme: 'tabby-cat',
    mode: 'dark',
    language: 'vi',
    layout: { ...defaults, owner: 'hide', compactSidebar: true },
  })
  guest[displayKey] = displayText({ compactSidebar: false })
  assert.equal(initialPreferences((k) => guest[k], 'fr').layout.compactSidebar, false)
})

test('project choices are differences, other fields follow future account changes', () => {
  const personal = {
    language: 'vi',
    theme: 'tabby-cat',
    mode: 'dark',
    layout: { start: 'gantt', owner: 'show' },
  }
  const custom = updateValues(
    'project',
    {},
    { kind: 'layout', value: { ...resolveLayout(personal), owner: 'hide' } },
    personal,
  )
  assert.deepEqual(custom, { layout: { owner: 'hide' } })
  const next = {
    ...personal,
    layout: { ...personal.layout, density: 'compact', compactSidebar: true },
  }
  const changed = resolveLayout(next, custom)
  assert.equal(changed.owner, 'hide')
  assert.equal(changed.density, 'compact')
  assert.equal(changed.compactSidebar, true)
  assert.equal(changed.start, 'gantt')
  assert.equal(resolveLayout(next).owner, 'show')
  const withTheme = updateValues(
    'project',
    custom,
    { kind: 'theme', value: { theme: 'white-pearl', mode: 'light' } },
    personal,
  )
  assert.equal(themeOf(withTheme, themeOf(next)).theme, 'white-pearl')
  assert.deepEqual(
    updateValues('project', withTheme, { kind: 'theme', value: null }, personal),
    custom,
  )
  assert.deepEqual(updateValues('project', custom, { kind: 'layout', value: null }, personal), {})
  assert.deepEqual(updateValues('project', withTheme, { kind: 'reset' }, personal), {})
  assert.throws(() => updateValues('project', custom, { kind: 'language', value: 'en' }, personal))
  assert.throws(() => updateValues('account', personal, { kind: 'reset' }, personal))
  assert.equal(
    resolveLayout({ layout: { start: 'gantt' } }, { layout: { gantt: false } }).start,
    'auto',
  )
  assert.equal(resolveLayout({ layout: { map: false } }, { layout: { start: 'map' } }).map, true)
})

test('a later default that happens to match an override does not unpin it', () => {
  const project = { layout: { priority: 'hide', start: 'gantt' } }
  const same = { layout: { priority: 'hide', gantt: false } }
  const effective = resolveLayout(same, project)
  const next = updateValues(
    'project',
    project,
    { kind: 'layout', value: { ...effective, compactSidebar: true } },
    same,
  )
  assert.deepEqual(next.layout, { priority: 'hide', start: 'gantt', compactSidebar: true })
  assert.equal(resolveLayout({ layout: { priority: 'show' } }, next).priority, 'hide')
  const reset = updateValues('project', next, { kind: 'layout', value: null }, same)
  assert.deepEqual(reset, {})
  assert.equal(resolveLayout({ layout: { priority: 'show' } }, reset).priority, 'show')
})

test('a project can hide a previously pinned opening view and inherit it again', () => {
  const account = { layout: { start: 'list' } }
  const project = { layout: { start: 'gantt' } }
  const changed = updateValues(
    'project',
    project,
    { kind: 'layout', value: { ...resolveLayout(account), gantt: false } },
    account,
  )
  assert.deepEqual(changed, { layout: { gantt: false } })
  assert.deepEqual(
    updateValues('project', changed, { kind: 'layout', value: resolveLayout(account) }, account),
    {},
  )
})

test('every preview of two interacting views survives saving after a change of defaults', () => {
  // Two views cover both transitions between explicit start choices and
  // automatic fallback when a project hides the account's opening view.
  const variants = []
  for (const start of ['auto', 'list', 'gantt', 'io']) {
    for (const gantt of [false, true]) {
      for (const io of [false, true]) {
        if ((start !== 'gantt' || gantt) && (start !== 'io' || io)) {
          variants.push({ ...defaults, start, gantt, io })
        }
      }
    }
  }
  for (const before of variants) {
    for (const choice of variants) {
      const project = updateValues(
        'project',
        {},
        { kind: 'layout', value: choice },
        { layout: before },
      )
      for (const layout of variants) {
        for (const value of variants) {
          const saved = updateValues('project', project, { kind: 'layout', value }, { layout })
          assert.deepEqual(resolveLayout({ layout }, saved), value)
        }
      }
    }
  }
})

test('a local project never writes account defaults or overrides another tab', () => {
  const prefs = new Map()
  const browser = {
    getItem: (k) => prefs.get(k) ?? null,
    setItem: (k, v) => prefs.set(k, v),
    removeItem: (k) => prefs.delete(k),
  }
  const key = overrideKey('id')
  const next = { layout: { owner: 'hide' }, theme: 'tabby-cat', mode: 'system' }
  assert.equal(saveLocalOverride(browser, key, null, next), 'ok')
  const saved = prefs.get(key)
  assert.deepEqual(readLocalOverride(saved), next)
  assert.equal(saveLocalOverride(browser, key, null, {}), 'stale')
  assert.equal(prefs.size, 1)
  assert.equal(saveLocalOverride(browser, key, saved, {}), 'ok')
  assert.equal(prefs.size, 0)
  assert.equal(saveLocalOverride({ ...browser, setItem: () => {} }, key, null, next), 'failed')
  assert.equal(
    saveLocalOverride(
      {
        ...browser,
        setItem() {
          throw Error('quota')
        },
      },
      key,
      null,
      next,
    ),
    'failed',
  )
  assert.deepEqual(readLocalOverride('{"language":"vi","admin":true}'), {})
  assert.deepEqual(readLocalOverride('{"layout":{"storage":"cloud"}}'), {})
  assert.deepEqual(readLocalOverride('not-json'), {})
})

test('a second device cannot reset a first login that already won', async () => {
  const { calls, store, signals } = fixture()
  const disconnect = store.connect()
  assert.deepEqual(calls[0].body, { userId: 'u' })
  calls[0].deliver(account({}, {}, 0))
  await settle()
  assert.equal(calls[1].op, 'save_preferences')
  assert.deepEqual(calls[1].body, {
    userId: 'u',
    scope: 'account',
    revision: 0,
    values: { language: 'vi', layout: { start: 'auto' } },
  })
  calls[1].fail(Error('stale_preferences'))
  await settle()
  assert.equal(calls[2].op, 'preferences')
  calls[2].deliver(account({ language: 'ja' }))
  await settle()
  assert.equal(store.snapshot().profile.account.values.language, 'ja')
  assert.equal(signals(), 0)
  assert.equal(calls.length, 3)
  disconnect()
})

test('a late response cannot change a different board or signed-out session', async () => {
  const { store, calls } = fixture()
  const closeA = store.connect('a')
  closeA()
  const closeB = store.connect('b')
  calls[1].deliver(account({ language: 'es' }, { theme: 'calico-cat', mode: 'dark' }))
  calls[0].deliver(account({ language: 'vi' }, { theme: 'white-pearl', mode: 'light' }))
  await settle()
  assert.equal(store.snapshot().projectId, 'b')
  assert.equal(store.snapshot().profile.project.values.theme, 'calico-cat')
  const waiting = store.refresh()
  closeB()
  calls[2].deliver(account({}, {}, 0))
  await waiting
  assert.equal(calls.length, 3)
  assert.equal(await store.save(store.snapshot().profile, 'b', 'project', {}), 'stale')
})

test('saving holds the expected account and project revisions, then wakes other tabs', async () => {
  const { store, calls, signals } = fixture()
  const first = account({ language: 'vi' }, {}, 4)
  const disconnect = store.connect('p')
  calls.shift().deliver(first)
  await settle()
  const requested = { layout: { owner: 'hide' } }
  const write = store.save(first, 'p', 'project', requested)
  assert.equal(store.snapshot().writing, true)
  assert.equal(await store.save(first, 'p', 'project', {}), 'busy')
  assert.deepEqual(calls[0].body, {
    userId: 'u',
    projectId: 'p',
    scope: 'project',
    accountRevision: 4,
    revision: 0,
    values: requested,
  })
  const next = { ...first, project: { revision: 1, values: requested } }
  calls[0].deliver(next)
  assert.equal(await write, 'ok')
  assert.equal(store.snapshot().writing, undefined)
  assert.equal(signals(), 1)
  assert.equal(await store.save(first, 'p', 'project', {}), 'stale')
  assert.equal(
    await store.save({ ...next, account: { ...next.account, revision: 3 } }, 'p', 'project', {}),
    'stale',
  )
  assert.equal(calls.length, 1)
  assert.throws(() => scopedWrite('u', undefined, next, 'project', {}))
  disconnect()
})

test('an in-flight write cannot leak board A into board B', async () => {
  const { store, calls } = fixture()
  const old = store.connect('A')
  const before = account({ language: 'en' })
  calls.shift().deliver(before)
  await settle()
  const write = store.save(before, 'A', 'project', { layout: { priority: 'hide' } })
  old()
  const finish = store.connect('B')
  calls
    .shift()
    .deliver({ ...before, project: { revision: 1, values: { layout: { priority: 'hide' } } } })
  assert.equal(await write, 'stale')
  assert.equal(calls[0].body.projectId, 'B')
  calls[0].deliver(account({ language: 'en' }, { layout: { priority: 'show' } }))
  await settle()
  assert.equal(store.snapshot().profile.project.values.layout.priority, 'show')
  finish()
})

test('a stale save refreshes the remote value without retrying the write', async () => {
  const { store, calls } = fixture()
  const end = store.connect()
  const old = account({ language: 'en' })
  calls.shift().deliver(old)
  await settle()
  const save = store.save(old, undefined, 'account', { language: 'vi' })
  calls.shift().fail(Error('stale_preferences'))
  assert.equal(await save, 'stale')
  assert.equal(calls[0].op, 'preferences')
  calls.shift().deliver(account({ language: 'fr' }, {}, 2))
  await settle()
  assert.equal(store.snapshot().profile.account.values.language, 'fr')
  assert.equal(calls.length, 0)
  end()
})

test('a failed save never reports success or replaces the last known value', async () => {
  const { store, calls, signals } = fixture()
  const end = store.connect()
  const first = account({ language: 'en' })
  calls.shift().deliver(first)
  await settle()
  const save = store.save(first, undefined, 'author', { name: 'Pen', bio: '' })
  calls.shift().fail(Error('offline'))
  assert.equal(await save, 'offline')
  calls.shift().fail(Error('offline'))
  await settle()
  assert.equal(store.snapshot().offline, true)
  assert.equal(store.snapshot().profile.author.name, '')
  assert.equal(signals(), 0)
  const refresh = store.refresh()
  calls.shift().deliver(first)
  await refresh
  assert.ok(!store.snapshot().offline)
  end()
})

test('profile links accept the public author key and every original credits Purrgress', () => {
  const key = 'b05ee450-c031-4717-843b-1906e3e40e41'
  for (const id of [key, 'purrgress']) assert.equal(authorKey(authorEntry(id)), id)
  for (const id of [
    '',
    '../foo',
    key + '?scope=mine',
    'mailto:me@example.org',
    'anything',
    key + '#private',
  ]) {
    assert.equal(authorId(id), false)
    assert.equal(authorEntry(id), undefined)
  }
  for (const row of starterCards('vi')) assert.equal(row.author, 'purrgress')
})

test('MCP can suggest collapsing the sidebar but cannot identify a project or apply settings', async () => {
  const { content } = await extraCall('suggest_display_settings', { compactSidebar: true })
  const result = JSON.parse(content[0].text)
  assert.equal(result.saved, false)
  assert.deepEqual(JSON.parse(result.settingsJSON).settings, { compactSidebar: true })
  const invalid = await extraCall('suggest_display_settings', {
    userId: 'private',
    projectId: 'private',
    compactSidebar: false,
  })
  assert.equal(JSON.parse(invalid.content[0].text).valid, false)
  assert.match(displayRequest(defaults, 'fewer columns', 'en', 'web', true), /only settingsJSON/)
})
