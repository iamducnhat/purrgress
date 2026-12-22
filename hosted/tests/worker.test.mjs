import { test } from 'node:test'
import { readFileSync, readdirSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import assert from 'node:assert/strict'
import { createWorker } from '../handler.mjs'
import { openDraft, sealDraft, reviewId } from '../../lib/hosted/review.ts'
import { accepts, createMeasure, labels, referrerGroup } from '../../lib/hosted/events.ts'
import { onCompleted, onCreated, onBoardSave, onReview, publicView } from '../../lib/hosted/usage.ts'
import { hostedCopy } from '../../lib/hosted/copy.ts'
import { LANGUAGES } from '../../lib/languages.ts'
import { examplePlan } from '../../lib/example-language.ts'
import { roadmapPlan } from '../../web/tour/data.ts'

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')
const sample = (name) => JSON.parse(read('../../contracts/examples/' + name + '.json'))
const origin = 'https://www.purrgress.app'
const materials = {
  instructions: read('../../docs/ai/02-plan.system.txt'),
  rules: read('../../docs/ai/TRACKING.txt'),
}
function setup() {
  const db = new DatabaseSync(':memory:')
  for (const name of readdirSync(new URL('../migrations/', import.meta.url)).sort())
    db.exec(read('../migrations/' + name))
  const drafts = new Map()
  const limiter = { limit: async () => ({ success: true }) }
  const bindings = {
    ASSETS: { fetch: () => new Response('asset') },
    PROPOSALS: limiter,
    REQUESTS: limiter,
    METRICS: {
      prepare(sql) {
        const statement = db.prepare(sql)
        return {
          bind: (...args) => ({
            run: async () => ({
              success: statement.run(...args).changes === 1,
            }),
          }),
        }
      },
    },
    PURRGRESS_DRAFTS: {
      async put(id, envelope, options) {
        drafts.set(id, { envelope, options })
      },
      async get(id) {
        return drafts.get(id)?.envelope
      },
    },
  }
  const pending = []
  const worker = createWorker(materials)
  const request = (path, data, extra = {}, method = 'POST') =>
    worker.fetch(
      new Request(origin + path, {
        method,
        body: method === 'POST' ? (typeof data === 'string' ? data : JSON.stringify(data)) : undefined,
        headers: {
          Origin: origin,
          'Content-Type': 'application/json',
          Accept: 'application/json, text/event-stream',
          ...extra,
        },
      }),
      bindings,
      { waitUntil: (p) => pending.push(p) },
    )
  const call = async (method, params) => {
    const res = await request('/mcp', {
      jsonrpc: '2.0',
      id: 1,
      method,
      params,
    })
    assert.equal(res.status, 200)
    assert.match(res.headers.get('Cache-Control'), /no-store/)
    return res.json()
  }
  const tool = (name, plan) =>
    call('tools/call', {
      name,
      arguments: plan ? { planJSON: JSON.stringify(plan) } : {},
    })
  return {
    db,
    drafts,
    bindings,
    request,
    call,
    tool,
    flush: () => Promise.all(pending),
  }
}

test('MCP accepts both schemas, rejects bad dependencies and never creates a live board', async () => {
  const { db, drafts, request, call, tool } = setup()
  const list = await call('tools/list', {})
  assert.deepEqual(
    list.result.tools.map((t) => t.name),
    ['get_plan_schema', 'validate_plan', 'propose_project'],
  )
  const format = JSON.parse((await tool('get_plan_schema')).result.content[0].text)
  assert.deepEqual(format.example, sample('solo'))
  assert.deepEqual(format.tracking.example, sample('tracking'))
  for (const plan of [format.example, format.tracking.example]) {
    assert.equal((await tool('validate_plan', plan)).result.isError, false)
  }
  const bad = sample('solo')
  bad.tasks[0].dependsOn = [bad.tasks[1].id]
  assert.equal((await tool('propose_project', bad)).result.isError, true)
  assert.equal((await tool('read_board')).error.code, -32602)
  assert.equal(drafts.size, 0)
  const plan = sample('tracking')
  const proposal = JSON.parse((await tool('propose_project', plan)).result.content[0].text)
  assert.equal(proposal.saved, false)
  assert.equal(drafts.size, 1)
  const link = new URL(proposal.reviewUrl)
  assert.equal(link.origin, origin)
  assert.equal(link.search, '')
  assert.match(link.hash, /^#review=[\w-]{43}$/)
  const ticket = link.hash.slice(8)
  const id = await reviewId(ticket)
  assert.notEqual(id, ticket)
  assert.equal(drafts.get(id).options.expirationTtl, 7200)
  assert.equal((await request('/api/review', { id: ticket })).status, 404)
  const view = await request('/api/review', { id })
  assert.equal(view.status, 200)
  assert.match(view.headers.get('Cache-Control'), /no-store/)
  const envelope = await view.arrayBuffer()
  assert.equal(new TextDecoder().decode(envelope).includes('schemaVersion'), false)
  assert.deepEqual(await openDraft(ticket, envelope), plan)
  await assert.rejects(openDraft(ticket, envelope, Date.parse(proposal.expiresAt)))
  await assert.rejects(openDraft((await sealDraft(plan, Date.now() + 1000)).ticket, envelope))
  new Uint8Array(envelope)[18] ^= 1
  await assert.rejects(openDraft(ticket, envelope))
  assert.equal(db.prepare('SELECT count(*) n FROM daily_totals').get().n, 0)
})

test('the Worker enforces origins, media type, input limits, closed fields and request budgets', async () => {
  const { request, bindings, tool, drafts } = setup()
  for (const path of ['/api/review', '/api/events', '/mcp']) {
    assert.equal((await request(path, {}, { Origin: 'https://elsewhere.example' })).status, 403)
    assert.equal((await request(path, {}, { 'Content-Type': 'text/plain' })).status, 415)
    assert.equal((await request(path, {}, {}, 'GET')).status, 405)
    assert.equal((await request(path + '?q=ignored', {})).status, 400)
    assert.equal((await request(path, '[]')).status, 400)
    assert.equal((await request(path, 'oops')).status, 400)
  }
  assert.equal(await (await request('/', {}, {}, 'GET')).text(), 'asset')
  assert.equal((await request('/api/events', 'x'.repeat(150))).status, 413)
  assert.equal((await request('/api/review', { id: 'x'.repeat(43), ticket: 'unsafe' })).status, 400)
  bindings.PROPOSALS = { limit: async () => ({ success: false }) }
  assert.equal((await tool('propose_project', sample('solo'))).result.isError, true)
  assert.equal(drafts.size, 0)
  bindings.REQUESTS = bindings.PROPOSALS
  assert.equal((await request('/mcp', {})).status, 429)
})

test('D1 stores only one daily counter per allowed pair, rejecting unexpected fields and ignoring privacy signals', async () => {
  const { db, request, bindings } = setup()
  const tally = (value, headers) => request('/api/events', value, headers)
  const data = { event: 'project_created', label: 'manual' }
  for (const signal of [{ DNT: '1' }, { 'Sec-GPC': '1' }])
    assert.equal((await tally(data, signal)).status, 204)
  for (const bad of [
    { ...data, project: 'secret' },
    { ...data, label: 'unknown' },
    { ...data, event: 'constructor' },
    { event: 'task_completed', label: 'manual' },
    { event: 'project_created', label: ['manual'] },
  ]) {
    assert.equal((await tally(bad)).status, 400)
  }
  assert.equal(db.prepare('SELECT count(*) n FROM daily_totals').get().n, 0)
  for (const [event, values] of Object.entries(labels))
    for (const label of values) {
      assert.equal((await tally({ event, label })).status, 204)
    }
  await tally(data)
  const signals = db.prepare('SELECT * FROM followup_totals').all()
  assert.equal(signals.length, 11)
  assert.deepEqual(Object.keys(signals[0]), ['day', 'event', 'label', 'total'])
  assert.equal((await tally({ event: 'board_resumed', label: '20' })).status, 400)
  assert.equal((await tally({ event: 'project_source', label: 'https://example.org' })).status, 400)
  assert.throws(() =>
    db.prepare("INSERT INTO followup_totals VALUES (date('now'),'board_edited','another-project',1)").run(),
  )
  const row = db.prepare("SELECT * FROM daily_totals WHERE event='project_created' AND label='manual'").get()
  assert.deepEqual(Object.keys(row), ['day', 'event', 'label', 'total'])
  assert.equal(row.total, 2)
  assert.throws(() => db.prepare("INSERT INTO daily_totals VALUES (date('now'),'note','private',1)").run())
  bindings.METRICS = undefined
  assert.equal((await tally(data)).status, 503)
})

test('consent fails closed and only approved strings reach the sink', () => {
  let consent = false
  const sent = []
  const record = createMeasure(
    () => consent,
    (...payload) => sent.push(payload),
  )
  assert.equal(record('task_completed', 'simple'), false)
  consent = true
  for (const pair of [
    ['__proto__', 'manual'],
    ['task_completed', null],
    ['project_created', 'workflow steps'],
    ['docs_open', 'id=47'],
  ]) {
    assert.equal(record(...pair), false)
    assert.equal(accepts(...pair), false)
  }
  assert.equal(record('task_completed', 'simple', { text: 'never' }), true)
  assert.deepEqual(sent, [['task_completed', 'simple']])
  assert.equal(referrerGroup('https://www.producthunt.com/path?token=test#link'), 'product_hunt')
  assert.equal(referrerGroup('https://github.com.evil.example/private'), 'direct_or_other')
  assert.equal(referrerGroup('invalid'), 'direct_or_other')
  assert.equal(
    createMeasure(
      () => {
        throw Error()
      },
      () => {},
    )('product_open', 'x'),
    false,
  )
  assert.equal(
    createMeasure(
      () => true,
      () => {
        throw Error()
      },
    )('product_open', 'x'),
    false,
  )
})

test('samples, previews, repeated saves, deletions and partial edits are not task completions', () => {
  const sent = []
  const send = (...p) => sent.push(p)
  for (const lang of LANGUAGES) {
    assert.deepEqual(Object.keys(hostedCopy[lang]), Object.keys(hostedCopy.en))
    onCreated(send, roadmapPlan(lang), 'import')
    for (const name of ['solo', 'studio', 'tracking', 'product-hunt']) {
      const source = examplePlan(sample(name), lang)
      onCreated(send, source, 'import')
      const after = structuredClone(source)
      after.tasks[0].status = 'done'
      onCompleted(send, source, after, after.tasks[0].id)
    }
  }
  const before = sample('solo')
  before.tasks[1].id = 'second'
  const id = before.tasks[0].id
  const after = structuredClone(before)
  after.tasks[0].status = 'in_progress'
  onCompleted(send, before, after, id)
  onCompleted(send, before, { ...after, tasks: [] }, id)
  after.tasks[0].status = 'done'
  onCompleted(send, after, after, id)
  assert.deepEqual(sent, [])
  onCreated(send, before, 'brief')
  onCreated(send, before, 'agent')
  onCreated(send, before, 'import')
  for (const kinds of [[], ['slider'], ['check', 'check'], ['check', 'slider']]) {
    after.tasks[0].subtasks = kinds.map((kind) => ({ kind }))
    onCompleted(send, before, after, id)
  }
  assert.deepEqual(sent, [
    ['project_created', 'manual'],
    ['project_created', 'mcp'],
    ['project_created', 'json'],
    ['plan_imported', '1.0'],
    ['task_completed', 'simple'],
    ['task_completed', 'slider'],
    ['task_completed', 'check'],
    ['task_completed', 'mixed'],
  ])
})

test('service health separates tool failures and ignores discovery, unknown tools and board actions', async () => {
  const { db, tool, call, request, bindings, flush } = setup()
  await call('tools/list', {})
  await tool('unknown')
  await tool('get_plan_schema')
  await tool('validate_plan', sample('solo'))
  await tool('validate_plan', { project: 'never in metrics' })
  bindings.PURRGRESS_DRAFTS.put = async () => {
    throw Error('Unavailable')
  }
  assert.equal((await tool('propose_project', sample('solo'))).result.isError, true)
  bindings.PURRGRESS_DRAFTS.get = async () => {
    throw Error('Unavailable')
  }
  assert.equal((await request('/api/review', { id: 'y'.repeat(43) })).status, 503)
  assert.equal((await request('/api/events', { event: 'review', label: 'ok' })).status, 400)
  await flush()
  const recorded = db.prepare('SELECT event,label,total FROM service_totals ORDER BY event,label').all()
  assert.deepEqual(
    recorded.map((r) => [r.event, r.label, r.total]),
    [
      ['get_plan_schema', 'ok', 1],
      ['propose_project', 'unavailable', 1],
      ['review', 'unavailable', 1],
      ['validate_plan', 'ok', 1],
      ['validate_plan', 'rejected', 1],
    ],
  )
  for (const table of ['daily_totals', 'feature_totals', 'followup_totals'])
    assert.equal(db.prepare('SELECT count(*) AS n FROM ' + table).get().n, 0)
})

test('opt-in actions count actual changes once, skip tours, examples and identical saves', () => {
  const sent = []
  const send = (...p) => {
    sent.push(p)
    return true
  }
  const page = publicView(send)
  page('tour')
  page('tour')
  const example = sample('solo')
  onReview(send, example, 'agent')
  onBoardSave(send, example, { ...example, tasks: [] })
  const base = structuredClone(example)
  base.tasks[0].id = 'private-task-1'
  base.tasks[1].id = 'private-task-2'
  base.tasks[0].status = 'done'
  base.tasks[1].status = 'in_progress'
  base.tasks[1].dependsOn = []
  onReview(send, base, 'agent')
  onBoardSave(send, base, base, base.tasks[1].id)
  const next = structuredClone(base)
  next.tasks[1].dependsOn.push(next.tasks[0].id)
  onBoardSave(send, base, next)
  const done = structuredClone(next)
  done.tasks[1].status = 'done'
  onBoardSave(send, next, done, next.tasks[1].id)
  onBoardSave(send, done, done, done.tasks[1].id)
  assert.deepEqual(sent, [
    ['docs_open', 'tour'],
    ['plan_reviewed', 'mcp'],
    ['board_action', 'edit'],
    ['board_action', 'dependency'],
    ['board_action', 'progress'],
    ['board_action', 'complete'],
    ['task_completed', 'simple'],
  ])
})

test('the hosted build includes all languages and canonical metadata, with explicit first-party endpoints only', () => {
  const folder = '../../dist/hosted/'
  const page = read(folder + 'index.html')
  const all = readdirSync(new URL(folder, import.meta.url))
  const js = all
    .filter((name) => name.endsWith('.js'))
    .map((name) => read(folder + name))
    .join('\n')
  assert.ok(!all.includes('_redirects'))
  assert.match(page, /rel="canonical" href="https:\/\/www\.purrgress\.app\/"/)
  assert.match(page, /connect-src 'self' blob:/)
  assert.ok(read(folder + 'tour.html').includes('https://www.purrgress.app/tour'))
  assert.ok(read(folder + 'llms.txt').includes('https://www.purrgress.app/mcp'))
  assert.ok(!read(folder + 'llms.txt').includes('workers.dev'))
  for (const lang of LANGUAGES) {
    assert.equal(
      read(folder + 'plan.' + lang + '.txt').replace(/^\uFEFF/, ''),
      read('../../docs/ai/EXTERNAL-PROMPT' + (lang === 'vi' ? '' : '.' + lang) + '.txt'),
    )
  }
  for (const s of ['/api/events', '/api/review', 'https://www.purrgress.app/mcp'])
    assert.ok(js.includes(s), s)
  assert.ok(
    !/\/api\/(proposals|platform-plan)|supabase\.co|TRACKER_PLATFORM_|\.workers\.dev|\/Users\//.test(js),
  )
})
