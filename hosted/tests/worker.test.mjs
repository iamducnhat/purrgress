import { test } from 'node:test'
import { readFileSync, readdirSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import assert from 'node:assert/strict'
import { createWorker } from '../handler.mjs'
import { openDraft, sealDraft, reviewId } from '../../lib/hosted/review.ts'
import { accepts, createMeasure, labels, referrerGroup } from '../../lib/hosted/events.ts'
import {
  onCompleted,
  onCreated,
  onBoardSave,
  onReview,
  publicView,
} from '../../lib/hosted/usage.ts'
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
        body:
          method === 'POST' ? (typeof data === 'string' ? data : JSON.stringify(data)) : undefined,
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
    [
      'get_plan_schema',
      'validate_plan',
      'propose_project',
      'get_template_schema',
      'list_templates',
      'get_template',
      'propose_template',
      'instantiate_template',
      'get_change_schema',
      'inspect_board',
      'simulate_assignment',
      'compare_deadlines',
      'propose_changes',
      'get_display_options',
      'suggest_display_settings',
    ],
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

test('display suggestions over hosted MCP require review and never create a draft or log its contents', async () => {
  const { db, call, flush, drafts } = setup()
  const invoke = async (name, args = {}) => {
    const response = await call('tools/call', { name, arguments: args })
    return response.result
  }
  const options = await invoke('get_display_options')
  assert.equal(JSON.parse(options.content[0].text).currentSettings, 'unavailable')
  const result = await invoke('suggest_display_settings', { start: 'eisenhower', owner: 'hide' })
  const proposal = JSON.parse(result.content[0].text)
  assert.equal(proposal.status, 'pending_review')
  assert.equal(proposal.saved, false)
  assert.equal(decodeURIComponent(new URL(proposal.reviewUrl).hash.slice(9)), proposal.settingsJSON)
  assert.deepEqual(JSON.parse(proposal.settingsJSON).settings, {
    start: 'eisenhower',
    owner: 'hide',
  })
  for (const input of [
    { start: 'gantt', gantt: false },
    { email: 'example@example.com' },
    { project: 'private' },
  ]) {
    assert.equal((await invoke('suggest_display_settings', input)).isError, true)
  }
  const schema = JSON.parse((await invoke('get_plan_schema')).content[0].text)
  assert.equal(schema.priorities.schema.properties.schemaVersion.const, '1.3')
  const plan = sample('tracking')
  plan.schemaVersion = '1.3'
  Object.assign(plan.tasks[0], { priority: 0, urgency: 'later' })
  const checked = await invoke('validate_plan', { planJSON: JSON.stringify(plan) })
  assert.equal(JSON.parse(checked.content[0].text).valid, true)
  await flush()
  assert.equal(drafts.size, 0)
  const stats = db.prepare('SELECT * FROM display_totals').all()
  assert.ok(stats.some((row) => row.event === 'get_display_options' && row.label === 'ok'))
  assert.ok(
    stats.some(
      (row) => row.event === 'suggest_display_settings' && row.label === 'ok' && row.total === 1,
    ),
  )
  for (const row of stats) {
    assert.deepEqual(Object.keys(row), ['day', 'event', 'label', 'total'])
    assert.match(row.label, /^(ok|rejected|unavailable)$/)
  }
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
  assert.deepEqual(
    db
      .prepare('SELECT event,label FROM display_totals ORDER BY event')
      .all()
      .map((r) => [r.event, r.label]),
    [
      ['plan_imported', '1.3'],
      ['view_changed', 'eisenhower'],
    ],
  )
  const journeys = db.prepare('SELECT * FROM journey_totals').all()
  assert.equal(journeys.length, 34)
  assert.deepEqual(Object.keys(journeys[0]), ['day', 'event', 'label', 'total'])
  for (const data of [
    { event: 'finder_action', label: 'private text' },
    { event: 'billing_action', label: 'open_pro', session: 'private' },
    { event: 'report_action', label: 'copied', url: 'secret' },
  ]) assert.equal((await tally(data)).status, 400)
  assert.throws(() => db.prepare("INSERT INTO journey_totals VALUES (date('now'),'finder_action','free text',1)").run())
  const signals = db.prepare('SELECT * FROM followup_totals').all()
  assert.equal(signals.length, 11)
  assert.deepEqual(Object.keys(signals[0]), ['day', 'event', 'label', 'total'])
  assert.equal((await tally({ event: 'board_resumed', label: '20' })).status, 400)
  assert.equal((await tally({ event: 'project_source', label: 'https://example.org' })).status, 400)
  assert.throws(() =>
    db
      .prepare(
        "INSERT INTO followup_totals VALUES (date('now'),'board_edited','another-project',1)",
      )
      .run(),
  )
  const row = db
    .prepare("SELECT * FROM daily_totals WHERE event='project_created' AND label='manual'")
    .get()
  assert.deepEqual(Object.keys(row), ['day', 'event', 'label', 'total'])
  assert.equal(row.total, 2)
  assert.throws(() =>
    db.prepare("INSERT INTO daily_totals VALUES (date('now'),'note','private',1)").run(),
  )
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
  const recorded = db
    .prepare('SELECT event,label,total FROM service_totals ORDER BY event,label')
    .all()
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
  for (const name of ['index', 'projects', 'pricing', 'tour', 'templates', 'report']) {
    assert.match(read(folder + name + '.html'), /<html [^>]*data-theme="calico-cat" data-scheme="light"/, name)
  }
  const page = read(folder + 'index.html')
  const all = readdirSync(new URL(folder, import.meta.url))
  const js = all
    .filter((name) => name.endsWith('.js'))
    .map((name) => read(folder + name))
    .join('\n')
  assert.ok(!all.includes('_redirects'))
  assert.match(page, /rel="canonical" href="https:\/\/www\.purrgress\.app\/"/)
  assert.match(page, /connect-src 'self' blob:(?: https:\/\/[a-z0-9]{20}\.supabase\.co)?;/)
  const endpoint = page.match(
    /connect-src 'self' blob: (https:\/\/[a-z0-9]{20}\.supabase\.co);/,
  )?.[1]
  const notices = read(folder + 'NOTICE.txt')
  assert.ok(notices.includes('lucide-react'))
  assert.equal(notices.includes('@supabase/supabase-js'), Boolean(endpoint))
  if (endpoint) {
    for (const name of ['auth-js', 'supabase-js']) {
      const license = read('../../node_modules/@supabase/' + name + '/LICENSE').trim()
      assert.ok(notices.includes(license))
    }
    assert.ok(js.includes(endpoint))
    assert.match(js, /sb_publishable_[A-Za-z0-9_-]{24,}/)
  } else assert.doesNotMatch(js, /sb_publishable_[A-Za-z0-9_-]{24,}/)
  const canonical = path => '<link rel="canonical" href="https://www.purrgress.app/' + path + '">'
  assert.ok(read(folder + 'tour.html').includes(canonical('')))
  const pricing = read(folder + 'pricing.html')
  assert.ok(pricing.includes(canonical('pricing')))
  assert.ok(pricing.includes('Pro · $4 USD per month'))
  const projects = read(folder + 'projects.html')
  assert.ok(projects.includes('noindex,nofollow,noarchive'))
  const sitemap = read(folder + 'sitemap.xml')
  assert.ok(sitemap.includes('https://www.purrgress.app/pricing'))
  assert.ok(!sitemap.includes('/projects') && !sitemap.includes('/tour'))
  assert.ok(page.includes('id="roadmap"') && page.includes('id="plans"'))
  for (const destination of [projects,pricing]) {
    assert.equal(destination.match(/connect-src [^;]+;/)[0],page.match(/connect-src [^;]+;/)[0])
    assert.equal(destination.match(/type="module" src="[^"]+"/)[0],page.match(/type="module" src="[^"]+"/)[0])
  }
  const templates = read(folder + 'templates.html')
  assert.ok(templates.includes('https://www.purrgress.app/templates'))
  assert.equal(templates.match(/connect-src [^;]+;/)[0], page.match(/connect-src [^;]+;/)[0])
  assert.equal(read(folder + 'tour.html').match(/connect-src [^;]+;/)[0],page.match(/connect-src [^;]+;/)[0])
  assert.ok(read(folder + 'sitemap.xml').includes('https://www.purrgress.app/templates'))
  for (const f of [
    'workflow.json',
    'project-plan.v1.2.schema.json',
    'project-plan.v1.3.schema.json',
    'changes.v1.schema.json',
    'template.v1.schema.json',
  ]) {
    const expected = f === 'workflow.json' ? 'examples/' + f : f
    assert.deepEqual(JSON.parse(read(folder + f)), JSON.parse(read('../../contracts/' + expected)))
  }
  assert.ok(read(folder + 'llms.txt').includes('https://www.purrgress.app/mcp'))
  assert.ok(!read(folder + 'llms.txt').includes('workers.dev'))
  for (const lang of LANGUAGES) {
    assert.equal(
      read(folder + 'plan.' + lang + '.txt').replace(/^\uFEFF/, ''),
      read('../../docs/ai/EXTERNAL-PROMPT' + (lang === 'vi' ? '' : '.' + lang) + '.txt'),
    )
  }
  for (const s of ['/api/events', '/api/review', '/api/selection', 'https://www.purrgress.app/mcp'])
    assert.ok(js.includes(s), s)
  assert.ok(
    !/\/api\/(proposals|platform-plan)|sb_secret_[a-zA-Z0-9_-]{12,}|service_role|TRACKER_PLATFORM_|\.workers\.dev|\/Users\//.test(
      js,
    ),
  )
})

test('MCP can only inspect a scoped snapshot and return a proposal, never save a board', async () => {
  const { fingerprint, selection, reviewChanges, readProposal } =
    await import('../../lib/changes.ts')
  const { openItem } = await import('../../lib/hosted/review.ts')
  const { drafts, db, call, request, flush } = setup()
  const invoke = async (name, args = {}) => {
    const r = await call('tools/call', { name, arguments: args })
    return { ...JSON.parse(r.result.content[0].text), isError: r.result.isError }
  }
  const plan = sample('tracking')
  const base = await fingerprint(plan)
  const scope = ['giay']
  const data = selection(plan, base, scope)
  assert.equal(
    (await request('/api/selection', data, { Origin: 'https://example.org' })).status,
    403,
  )
  assert.equal((await request('/api/selection', { ...data, account: 'bad' })).status, 400)
  const response = await request('/api/selection', data)
  assert.equal(response.status, 200)
  assert.match(response.headers.get('cache-control'), /no-store/)
  const { ticket } = await response.json()
  const selectionKey = ticket
  assert.match(ticket, /^[\w-]{43}$/)
  const stored = drafts.get(await reviewId(ticket))
  assert.equal(stored.options.expirationTtl, 7200)
  assert.ok(!new TextDecoder().decode(stored.envelope).includes('giay'))
  assert.equal((await invoke('inspect_board', { selectionKey: '?' })).isError, true)
  const inspected = await invoke('inspect_board', { selectionKey })
  assert.equal(inspected.tasks.length, 1)
  assert.equal(inspected.tasks[0].title, plan.tasks[2].title)
  assert.equal(inspected.people[0].name, 'Member 1')
  const assignment = await invoke('simulate_assignment', {
    selectionKey,
    taskIds: scope,
    assigneeIds: [plan.people[0].id],
  })
  assert.ok(assignment.workload.length > 0)
  assert.equal(assignment.saved, false)
  const change = async (taskId) =>
    invoke('propose_changes', {
      selectionKey,
      reason: 'Move proof',
      reviewLink: true,
      editsJSON: JSON.stringify([{ taskId, set: { dueDate: '2027-03-06' } }]),
    })
  assert.equal((await change('pdf')).error, 'outside_scope')
  const result = await change('giay')
  assert.equal(result.saved, false)
  const key = result.reviewUrl.split('#changes=')[1]
  const sealed = await (await request('/api/review', { id: await reviewId(key) })).arrayBuffer()
  await assert.rejects(openItem('template', key, sealed))
  await assert.rejects(openItem('changes', key, sealed, Date.now() + 8e6))
  const proposal = readProposal(await openItem('changes', key, sealed))
  assert.equal(reviewChanges(plan, proposal, base, scope).plan.tasks[2].dueDate, '2027-03-06')
  assert.equal(plan.tasks[2].dueDate, '2027-03-05')
  assert.equal(
    (await invoke('get_change_schema')).schema.properties.format.const,
    'purrgress.changes/1',
  )
  const starter = await invoke('get_template', { templateId: 'release-check', language: 'en' })
  const recipe = await invoke('propose_template', {
    templateJSON: JSON.stringify(starter.template),
    reviewLink: true,
  })
  assert.equal(recipe.saved, false)
  const recipeKey = recipe.reviewUrl.split('#recipe=')[1]
  assert.equal(
    (await openItem('template', recipeKey, drafts.get(await reviewId(recipeKey)).envelope)).kind,
    'bundle',
  )
  const attached = await invoke('instantiate_template', {
    templateId: 'release-check',
    selectionKey,
    taskId: 'giay',
    today: '2027-03-01',
    start: '2027-03-01',
    valuesJSON: '{"app":"Paper","devices":"7"}',
  })
  const copy = JSON.parse(attached.changesJSON)
  assert.equal(copy.edits[0].attach.subtasks.find((p) => p.kind === 'slider').steps, 7)
  assert.equal((await invoke('list_templates', { kind: 'project' })).starters.length, 3)
  assert.equal((await invoke('get_template_schema')).example.kind, 'bundle')
  assert.ok(
    (
      await invoke('compare_deadlines', {
        order: 'dmy',
        sourcesJSON:
          '[{"name":"a","text":"Due 01/03/2027."},{"name":"b","text":"Due 02/03/2027."}]',
      })
    ).conflict,
  )
  await flush()
  const counts = db.prepare('SELECT * FROM capability_totals').all()
  assert.ok(counts.length >= 11)
  assert.ok(!JSON.stringify(counts).includes('Paper'))
  assert.equal(db.prepare('SELECT count(*) AS n FROM daily_totals').get().n, 0)
})
