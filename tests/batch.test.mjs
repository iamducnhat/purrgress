import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  attachmentTargets,
  attachmentEdits,
  periodTargets,
  repeatedAttachment,
} from '../lib/batch.ts'
import board from '../contracts/examples/tracking.json' with { type: 'json' }
import { libraryOriginals } from '../lib/originals.ts'
import { instantiate } from '../lib/templates.ts'
import { fingerprint, reviewChanges, readProposal, selection } from '../lib/changes.ts'
import { advance, replaceTask } from '../lib/subtasks.ts'
import { inspectFlow } from '../lib/workflow.ts'
import { extraCall } from '../scripts/mcp-tools.mjs'
import { validateProjectPlan } from '../lib/plan-validation.ts'
const release = libraryOriginals('en')['release-check']
const today = '2027-03-01'
const values = { devices: '7', app: 'Print' }
const recipe = instantiate(release, { today, start: today, values })
const ids = periodTargets(board, 'p2')
const proposal = (edits) => ({
  format: 'purrgress.changes/1',
  base: '1'.repeat(64),
  scope: ids,
  reason: 'Check every proof',
  edits,
})
function apply(plan, edits) {
  const d = proposal(edits)
  return reviewChanges(plan, d, d.base, d.scope)
}
test('select a period without resetting finished work or a manually started task', () => {
  assert.deepEqual(ids, ['chuthich', 'mau-trang', 'pdf'])
  const p1 = periodTargets(board, 'p1')
  assert.deepEqual(p1, ['xac-nhan', 'giay', 'chot-anh'])
  const groups = attachmentTargets(board, [...p1, 'tuyen-anh'])
  assert.deepEqual(
    groups.ready.map((t) => t.id),
    ['giay', 'chot-anh'],
  )
  assert.deepEqual(
    groups.manual.map((t) => t.id),
    ['xac-nhan'],
  )
  assert.deepEqual(
    groups.finished.map((t) => t.id),
    ['tuyen-anh'],
  )
  assert.equal(periodTargets(board, '').length, board.tasks.length - 1)
  assert.deepEqual(periodTargets(board, 'missing'), [])
})
test('one proposal gives every task distinct controls and dependencies but keeps old work', () => {
  const original = structuredClone(board)
  const edits = attachmentEdits(ids, recipe)
  const { plan, changes } = apply(board, edits)
  assert.equal(plan.schemaVersion, '1.2')
  assert.equal(changes.length, ids.length)
  const all = changes
    .flatMap(({ after }) => [
      ...after.workflow.chains,
      ...after.workflow.nodes,
      ...after.subtasks.slice(-recipe.subtasks.length),
    ])
    .map((p) => p.id)
  assert.equal(new Set(all).size, all.length)
  for (const { before, after } of changes) {
    const history = before.subtasks ?? []
    assert.deepEqual(after.subtasks.slice(0, history.length), history)
    assert.deepEqual(before.dependsOn, after.dependsOn)
    assert.deepEqual(before.assigneeIds, after.assigneeIds)
    const flow = inspectFlow(after.workflow, after.subtasks)
    assert.equal(flow.waiting(after.workflow.nodes.at(-1).id).length, 2)
    assert.equal(flow.independent.length, history.length)
  }
  const [one, two] = changes.map((c) => c.after)
  const progress = one.workflow.nodes[0].partIds[0]
  const first = advance(one, progress, 1)
  assert.equal(first.subtasks.find((c) => c.id === progress).value, 1)
  assert.ok(two.subtasks.every((p) => p.value === 0))
  assert.ok(validateProjectPlan(plan).plan)
  assert.deepEqual(board, original)
})
test('independent recorded values survive another batch and descendants remain gated', () => {
  const paper = board.tasks.find((t) => t.id === 'giay')
  const started = advance(paper, paper.subtasks[0].id, 1)
  const plan = replaceTask(board, started)
  assert.deepEqual(attachmentTargets(plan, [paper.id]).ready, [started])
  const draft = proposal(attachmentEdits([paper.id], recipe))
  draft.scope = [paper.id]
  const {
    changes: [{ after }],
  } = reviewChanges(plan, draft, draft.base, draft.scope)
  assert.deepEqual(after.subtasks.slice(0, paper.subtasks.length), started.subtasks)
  assert.equal(after.status, 'in_progress')
  assert.throws(() => advance(after, after.workflow.nodes.at(-1).partIds[0], 1), /workflow_blocked/)
})
test('group previews never collapse other edits, duplicate destinations or different instructions', () => {
  const edits = attachmentEdits(ids, recipe)
  assert.equal(repeatedAttachment(edits), recipe)
  assert.deepEqual(repeatedAttachment(JSON.parse(JSON.stringify(edits))), recipe)
  const diff = structuredClone(edits)
  diff[1].attach = structuredClone(recipe)
  diff[1].attach.workflow.nodes[0].instructions = 'Read a different proof.'
  assert.equal(repeatedAttachment(diff), undefined)
  assert.equal(
    repeatedAttachment([...edits, { taskId: ids[0], set: { title: 'Another task' } }]),
    undefined,
  )
  assert.equal(repeatedAttachment([edits[0], edits[0]]), undefined)
  assert.throws(() => attachmentEdits([], recipe), /invalid_patch/)
  assert.throws(() => attachmentEdits(['a', 'a'], recipe), /invalid_patch/)
  assert.throws(
    () =>
      attachmentEdits(
        Array.from({ length: 101 }, (_, i) => String(i)),
        recipe,
      ),
    /size_limit/,
  )
  assert.throws(() => apply(board, attachmentEdits([...ids, 'giay'], recipe)), /outside_scope/)
})
test('MCP can stage a whole period and rejects mixed or out-of-scope requests atomically', async () => {
  const isolated = selection(board, await fingerprint(board), ids)
  const args = {
    taskIds: ids,
    selectionJSON: JSON.stringify(isolated),
    templateId: 'release-check',
    today,
    start: today,
    valuesJSON: JSON.stringify(values),
  }
  const call = (opts) => extraCall('instantiate_template', { ...args, ...opts })
  const response = await call({})
  assert.ok(!response.isError)
  const data = JSON.parse(response.content[0].text)
  assert.equal(data.saved, false)
  assert.equal(data.reviewUrl, undefined)
  const draft = readProposal(JSON.parse(data.changesJSON))
  assert.deepEqual(
    draft.edits.map((e) => e.taskId),
    ids,
  )
  assert.equal(repeatedAttachment(draft.edits).subtasks.find((p) => p.kind === 'slider').steps, 7)
  assert.equal(reviewChanges(board, draft, isolated.base, ids).changes.length, 3)
  for (const opts of [
    { taskIds: [] },
    { taskIds: ['chuthich', 'chuthich'] },
    { taskId: 'giay' },
    { taskIds: [ids[0], 'giay'] },
    { templateId: 'photo-book' },
  ])
    assert.equal((await call(opts)).isError, true)
})
test('repeat applications keep the old progress and give repeated branches unambiguous names', () => {
  const edited = attachmentEdits(ids, recipe)
  const first = apply(board, edited).plan
  const next = apply(first, edited).plan
  assert.ok(validateProjectPlan(next).plan)
  for (const taskId of ids) {
    const before = first.tasks.find((t) => t.id === taskId),
      after = next.tasks.find((t) => t.id === taskId)
    assert.deepEqual(
      after.workflow.nodes.slice(0, before.workflow.nodes.length),
      before.workflow.nodes,
    )
    const branches = after.workflow.chains.map((c) => c.title)
    assert.equal(branches.length, 4)
    assert.equal(new Set(branches).size, 4)
    assert.ok(branches[2].endsWith(' (2)'))
    assert.ok(branches[3].endsWith(' (2)'))
  }
})
