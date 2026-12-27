// Smoke test a running MCP deployment with the official client. Only create
// a synthetic encrypted draft on loopback, never on a public service.
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { fingerprint, selection, reviewChanges, readProposal } from '../../lib/changes.ts'
import { openItem, reviewId } from '../../lib/hosted/review.ts'
import workflow from '../../contracts/examples/workflow.json' with { type: 'json' }
import solo from '../../contracts/examples/solo.json' with { type: 'json' }
import tracking from '../../contracts/examples/tracking.json' with { type: 'json' }

const target = new URL(process.argv[2] ?? 'http://127.0.0.1:49952/mcp')
const local = target.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(target.hostname)
if (!local && target.href !== 'https://www.purrgress.app/mcp') throw Error('Unexpected server')
const client = new Client({ name: 'purrgress-verification', version: '1.0.0' })
const transport = new StreamableHTTPClientTransport(target)
const invoke = async (name, args = {}, invalid = false) => {
  const result = await client.callTool({ name, arguments: args })
  assert.equal(Boolean(result.isError), invalid, name)
  return JSON.parse(result.content[0].text)
}
const call = (name, plan, invalid = false) =>
  invoke(name, plan ? { planJSON: JSON.stringify(plan) } : {}, invalid)
const request = async (path, data) => {
  assert.ok(local)
  const result = await fetch(target.origin + path, {
    method: 'POST',
    headers: { Origin: target.origin, 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
    redirect: 'error',
  })
  assert.equal(result.status, 200)
  assert.match(result.headers.get('Cache-Control'), /no-store/i)
  return result
}
try {
  await client.connect(transport)
  const { tools } = await client.listTools()
  assert.deepEqual(
    tools.map((t) => t.name),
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
  console.log(
    'Connected ·',
    client.getServerVersion()?.name,
    '·',
    tools.map((t) => t.name).join(', '),
  )
  if (local || process.argv.includes('--display')) {
    const options = await invoke('get_display_options')
    assert.equal(options.currentSettings, 'unavailable')
    assert.ok(options.fields.start.includes('eisenhower'))
    const suggestion = await invoke('suggest_display_settings', {
      start: 'eisenhower',
      owner: 'hide',
      target: 'web',
    })
    assert.equal(suggestion.saved, false)
    assert.equal(suggestion.status, 'pending_review')
    assert.equal(
      decodeURIComponent(new URL(suggestion.reviewUrl).hash.slice(9)),
      suggestion.settingsJSON,
    )
    assert.deepEqual(JSON.parse(suggestion.settingsJSON).settings, {
      start: 'eisenhower',
      owner: 'hide',
    })
    console.log('Board settings · the review link matches the unsaved suggestion.')
  }
  // The live check is opt-in. Only issue read-only calls. A response can
  // contain starter cards even when the community query itself has failed.
  if (process.argv.includes('--catalogue')) {
    const page = await invoke('list_templates', { language: 'vi' })
    assert.equal(page.community, 'online')
    assert.ok(page.starters.some((card) => card.id === 'release-check'))
    assert.ok(Array.isArray(page.items))
    const { template } = await invoke('get_template', {
      templateId: 'release-check',
      language: 'vi',
    })
    assert.equal(template.kind, 'bundle')
    const filled = await invoke('instantiate_template', {
      templateId: 'release-check',
      language: 'vi',
      start: '2027-03-01',
      today: '2027-03-01',
      valuesJSON: '{"devices":"7","app":"MeoMeoPlayer"}',
    })
    assert.equal(filled.saved, false)
    assert.equal(filled.procedure.subtasks.find((p) => p.kind === 'slider').steps, 7)
    console.log('Community reachable · public Hub, Vietnamese workflow and slider binding verified')
    const { template: book } = await invoke('get_template', {
      templateId: 'photo-book',
      language: 'vi',
    })
    const { template: proof } = await invoke('get_template', {
      templateId: 'proof-pages',
      language: 'vi',
    })
    const composed = await invoke('propose_template', {
      templateJSON: JSON.stringify(book),
      attachmentsJSON: JSON.stringify([{ template: proof, periodId: 'p2' }]),
      reviewLink: false,
    })
    assert.equal(composed.saved, false)
    assert.equal(composed.reviewUrl, undefined)
    assert.equal(composed.assignments[0].tasks.length, 3)
    assert.equal(
      JSON.parse(composed.templateJSON).fields.find((f) => f.key === 'pages').targets.length,
      3,
    )
    const newRun = await invoke('instantiate_template', {
      templateJSON: composed.templateJSON,
      start: '2027-03-01',
      today: '2027-03-01',
      valuesJSON: '{"pages":"19"}',
      reviewLink: false,
    })
    assert.equal(newRun.saved, false)
    assert.equal(newRun.reviewUrl, undefined)
    const tasks = JSON.parse(newRun.planJSON).tasks.filter((t) => t.periodId === 'p2')
    assert.equal(tasks.length, 3)
    assert.equal(new Set(tasks.map((t) => t.subtasks.at(-3).id)).size, 3)
    assert.ok(tasks.every((t) => t.subtasks.at(-3).steps === 19))
    console.log(
      'Reusable project template · three separate 19-page sliders, no account write or draft link',
    )
  }
  if (local) {
    const output = process.argv[3]?.startsWith('--') ? undefined : process.argv[3]
    const data = await call('get_plan_schema')
    assert.ok(
      data.schema && data.tracking.schema && data.instructions.length && data.tracking.rules.length,
    )
    assert.equal((await call('validate_plan', solo)).valid, true)
    assert.equal((await call('validate_plan', tracking)).valid, true)
    assert.equal((await call('validate_plan', workflow)).valid, true)
    assert.ok(data.procedures.schema)
    assert.equal((await call('validate_plan', { schemaVersion: 'unknown' }, true)).valid, false)
    console.log('All three project versions validated, malformed plan rejected')
    const result = await call('propose_project', tracking)
    assert.equal(result.status, 'pending_review')
    assert.equal(result.saved, false)
    const url = new URL(result.reviewUrl)
    assert.equal(url.origin, target.origin)
    assert.match(url.hash, /^#review=[\w-]{43}$/)
    if (output) await writeFile(output, url.href, { mode: 0o600 })
    console.log('Local review link returned · draft only')
    const scope = ['giay']
    const base = await fingerprint(tracking)
    const partial = selection(tracking, base, scope)
    const { ticket: selectionKey } = await (await request('/api/selection', partial)).json()
    const limited = await invoke('inspect_board', { selectionKey })
    assert.deepEqual(limited.scope, scope)
    assert.equal(limited.tasks.length, 1)
    assert.equal(limited.people[0].name, 'Member 1')
    const why = 'Update the paper test after the print shop changed its schedule.'
    const replan = (id, invalid = false) =>
      invoke(
        'propose_changes',
        {
          selectionKey,
          reason: why,
          reviewLink: true,
          editsJSON: JSON.stringify([{ taskId: id, set: { dueDate: '2027-03-06' } }]),
        },
        invalid,
      )
    assert.equal((await replan('pdf', true)).error, 'outside_scope')
    const change = await replan(scope[0])
    assert.equal(change.saved, false)
    const changeUrl = new URL(change.reviewUrl)
    assert.equal(changeUrl.origin, target.origin)
    assert.ok(/^#changes=[\w-]{43}$/.test(changeUrl.hash))
    const key = changeUrl.hash.slice('#changes='.length)
    const dataBody = await (await request('/api/review', { id: await reviewId(key) })).arrayBuffer()
    const patch = readProposal(await openItem('changes', key, dataBody))
    assert.equal(reviewChanges(tracking, patch, base, scope).plan.tasks[2].dueDate, '2027-03-06')
    assert.equal(tracking.tasks[2].dueDate, '2027-03-05')
    assert.equal((await invoke('get_change_schema')).schema.properties.format.const, patch.format)
    assert.ok(
      (
        await invoke('simulate_assignment', {
          selectionKey,
          taskIds: scope,
          assigneeIds: [tracking.people[0].id],
        })
      ).workload.length > 0,
    )
    assert.equal(
      (
        await invoke('compare_deadlines', {
          order: 'dmy',
          sourcesJSON:
            '[{"name":"Brief","text":"Due 04/03/2027."},{"name":"Meeting","text":"Due 06/03/2027."}]',
        })
      ).conflict,
      true,
    )
    const templates = await invoke('list_templates', { kind: 'bundle' })
    assert.ok(templates.starters.some((s) => s.id === 'release-check'))
    const { template } = await invoke('get_template', {
      language: 'en',
      templateId: 'release-check',
    })
    assert.deepEqual((await invoke('get_template_schema')).example, template)
    const recipe = await invoke('propose_template', {
      templateJSON: JSON.stringify(template),
      reviewLink: true,
    })
    assert.equal(recipe.saved, false)
    const recipeUrl = new URL(recipe.reviewUrl)
    assert.equal(recipeUrl.origin, target.origin)
    assert.equal(recipeUrl.pathname, '/templates')
    assert.ok(/^#recipe=[\w-]{43}$/.test(recipeUrl.hash))
    const next = await invoke('instantiate_template', {
      templateId: 'release-check',
      selectionKey,
      taskId: scope[0],
      valuesJSON: '{"app":"Paper","devices":"7"}',
      start: '2027-03-01',
      today: '2027-03-01',
    })
    assert.equal(
      JSON.parse(next.changesJSON).edits[0].attach.subtasks.find((p) => p.kind === 'slider').steps,
      7,
    )
    const batchIds = tracking.tasks
      .filter((task) => task.periodId === tracking.periods[1].id)
      .map((task) => task.id)
    const batchArgs = {
      templateId: 'release-check',
      selectionJSON: JSON.stringify(selection(tracking, base, batchIds)),
      taskIds: batchIds,
      valuesJSON: '{"app":"Paper","devices":"7"}',
      start: '2027-03-01',
      today: '2027-03-01',
    }
    const batch = await invoke('instantiate_template', batchArgs)
    assert.equal(batch.saved, false)
    const accepted = reviewChanges(
      tracking,
      readProposal(JSON.parse(batch.changesJSON)),
      base,
      batchIds,
    )
    assert.equal(accepted.changes.length, 3)
    const controls = accepted.changes.flatMap((c) =>
      c.after.workflow.nodes.flatMap((step) => step.partIds),
    )
    assert.equal(controls.length, new Set(controls).size)
    await invoke('instantiate_template', { ...batchArgs, taskIds: [...batchIds, scope[0]] }, true)
    console.log('Three independent workflow copies checked, unrelated task rejected')
    if (output) {
      await writeFile(output + '.template', recipeUrl.href, { mode: 0o600 })
      await writeFile(output + '.changes', changeUrl.href, { mode: 0o600 })
    }
    console.log(
      'Hub, workflow variables, scoped edits, workload, document evidence and encrypted review verified',
    )
  }
} finally {
  await client.close()
}
