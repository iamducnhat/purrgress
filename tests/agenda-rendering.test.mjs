import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { build } from 'esbuild'
import { quickPlan } from '../lib/quick-plan.ts'

// Exercise the actual JSX so an empty list cannot accidentally turn back
// into a disclosure when the loading/error branches or task counts change.
const tmp = mkdtempSync(join(tmpdir(), 'purrgress-library-'))
async function load() {
  const outfile = join(tmp, 'render.cjs')
  try {
    await build({
      stdin: {
        contents: `
   import {renderToStaticMarkup} from 'react-dom/server'
   import {LanguageProvider} from './components/Language'
   import {Agenda} from './components/PlannerTools'
   import {TaskColumns,OrderMenu} from './components/board/TaskOrder'
   import QuickStart from './components/QuickStart'
   import Eisenhower from './components/board/Eisenhower'
   import Gantt from './components/board/Gantt'
   import {indexPlan} from './components/board/board-logic'
   import {matrixExample} from './lib/sample-plan'
   import {PriorityControls} from './components/board/PriorityControls'
   export function matrix(editable, finished=false) {
     const plan=matrixExample()
     const tasks=finished ? plan.tasks.filter(t=>t.status==='done') : plan.tasks
     return renderToStaticMarkup(<LanguageProvider><Eisenhower
       tasks={tasks} lookup={indexPlan(plan)} today="2027-03-04" restricted={()=>editable ? null : 'Read only'}
       commit={editable ? ()=>null : undefined} /></LanguageProvider>)
   }
   export function rank() {
     const task=matrixExample().tasks.find(t=>t.priority===95)
     return renderToStaticMarkup(<LanguageProvider><PriorityControls task={task} today="2027-03-04" /></LanguageProvider>)
   }
   export function schedule(plan, phone, editable=true) {
     const period=plan.periods[0]
     return renderToStaticMarkup(<LanguageProvider><Gantt
       plan={plan} tasks={plan.tasks} period={period} today={period.startDate}
       phone={phone} pending={false} open={()=>{}} milestone={()=>{}}
       commit={editable ? ()=>null : undefined} /></LanguageProvider>)
   }
   import {ReviewBar} from './components/setup/Review'
   export function start(account) {
     return renderToStaticMarkup(<LanguageProvider><QuickStart input={{name:'Class project',tasks:'First\\nSecond\\nThird'}} account={account} /></LanguageProvider>)
   }
   export function preview(plan,cloud) {
     return renderToStaticMarkup(<LanguageProvider><ReviewBar plan={plan} cloud={cloud} origin="brief" warning="" /></LanguageProvider>)
   }
   export function render(entries, cloud) {
    return renderToStaticMarkup(<LanguageProvider><Agenda entries={entries} cloud={cloud} /></LanguageProvider>)
   }
   export function ordering(order,columns) {
    return renderToStaticMarkup(<LanguageProvider><TaskColumns order={order} columns={columns} /><OrderMenu order={order} columns={columns} /></LanguageProvider>)
   }`,
        loader: 'tsx',
        resolveDir: fileURLToPath(new URL('..', import.meta.url)),
      },
      bundle: true,
      jsx: 'automatic',
      platform: 'node',
      outfile,
    })
    return (await import(pathToFileURL(outfile).href)).default
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
}
const { render, ordering, start, preview, matrix, rank, schedule } = await load()
const { plan } = quickPlan('en', 'Science class', 'Draw a planet')
const entry = { id: 'only', sample: false, plan }

test('phone Gantt opens tasks without suggesting undated work occupies the whole period', () => {
  const phone = schedule(plan, true)
  assert.match(phone, /aria-haspopup="dialog"/)
  assert.match(phone, /No dates set/)
  assert.match(phone, /Ready/)
  assert.match(phone, /Choose a start date/)
  assert.doesNotMatch(phone, /gt-phone-track|gt-phone-axis|Edit dates|gt-scale/)
  assert.doesNotMatch(schedule(plan, true, false), /Choose a start date/)
})
test('phone Gantt preserves dates and blockers while large screens keep date editing and analysis', () => {
  const sample = structuredClone(plan)
  const { startDate, endDate } = sample.periods[0]
  const first = { ...sample.tasks[0], startDate, dueDate: startDate }
  const next = {
    ...first,
    id: 'second',
    title: 'Show the class',
    startDate: null,
    dueDate: endDate,
    dependsOn: [first.id],
  }
  sample.tasks = [next, first]
  const phone = schedule(sample, true)
  assert.match(phone, /Draw a planet.*Show the class/s)
  assert.equal(phone.match(/aria-haspopup="dialog"/g)?.length, 2)
  assert.equal(phone.match(/class="gt-phone-track"/g)?.length, 2)
  assert.equal(phone.match(/data-estimate="true"/g)?.length, 1)
  assert.match(phone, /Waiting/)
  assert.doesNotMatch(phone, /Critical path|Edit dates|gt-scale/)
  const desktop = schedule(sample, false)
  assert.match(desktop, /Critical path/)
  assert.match(desktop, /Edit dates/)
  assert.match(desktop, /gt-scale/)
  assert.doesNotMatch(desktop, /gt-phone-row/)
})

test('signing in offers both destinations and never preselects the account', () => {
  assert.doesNotMatch(start(undefined), /type="radio"/)
  const html = start({ id: 'user1', email: 'class@example.com', available: true, full: false })
  const radios = html.match(/<input [^>]*type="radio"[^>]*>/g)
  assert.equal(radios.length, 2)
  assert.match(radios[0], /checked=""/)
  assert.doesNotMatch(radios[1], /checked=""/)
  assert.match(html, /This browser/)
  assert.match(html, /My account/)
  assert.match(html, /rows="3"/)
})
test('review shows the chosen account and prevents a silent fallback if it is unavailable', () => {
  const cloud = {
    account: { id: 'user1' },
    projectSlots: 1,
    destination: 'personal',
    info: { personal: 'personal', workspaces: [{ id: 'personal', canCreate: true }] },
  }
  const ready = preview(plan, cloud)
  assert.match(ready, /<option value="personal" selected="">My account<\/option>/)
  assert.doesNotMatch(ready, /class="primary-action" disabled/)
  for (let invalid of [
    { ...cloud, projectSlots: 0 },
    { ...cloud, destination: 'old' },
  ]) {
    const blocked = preview(plan, invalid)
    assert.match(blocked, /role="alert"/)
    assert.match(blocked, /class="primary-action" disabled/)
    assert.doesNotMatch(
      preview(plan, { ...invalid, destination: '' }),
      /class="primary-action" disabled/,
    )
  }
})

test('Today cannot expand with no due work, completed work or a sample project', () => {
  const done = structuredClone(entry)
  done.plan.tasks[0].dueDate = '2025-01-01'
  done.plan.tasks[0].status = 'done'
  assert.equal(render([], {}), '')
  assert.equal(render([{ ...entry, sample: true }], {}), '')
  for (const rows of [[entry], [done]]) {
    const html = render(rows, {})
    assert.match(html, /Nothing due/)
    assert.doesNotMatch(html, /<button|aria-expanded|pt-due-list|chevron-down/)
  }
})
test('Today has a collapsed control only when an item can be opened', () => {
  const due = structuredClone(entry)
  due.plan.tasks[0].dueDate = '2025-01-01'
  const html = render([due], {})
  assert.match(html, /<button [^>]*class="pt-agenda-toggle"[^>]*aria-expanded="false"/)
  assert.doesNotMatch(html, /pt-due-list|Nothing due/)
})
test('no empty expander or false all-clear during loading or a failed account refresh', () => {
  for (const problem of ['', 'retry']) {
    const html = render([entry], { account: { id: 'a' }, info: null, problem })
    assert.doesNotMatch(html, /aria-expanded|pt-due-list|Nothing due|chevron-down/)
    assert.equal((html.match(/<button/g) ?? []).length, problem ? 1 : 0)
  }
})
test('menus on narrow screens offer both directions for every desktop column and a reset', () => {
  const html = ordering({ field: 'priority', descending: false })
  assert.equal((html.match(/<button/g) ?? []).length, 6)
  assert.equal((html.match(/aria-pressed="true"/g) ?? []).length, 1)
  assert.equal((html.match(/<option/g) ?? []).length, 13)
  assert.match(html, /<option [^>]*selected=""[^>]*>Highest priority first<\/option>/)
  assert.match(ordering(null), /<option value="0" selected=""/)
})

test('hidden columns leave both the heading and narrow-screen sort menu', () => {
  const html = ordering(null, { priority: true, due: false, owner: false, estimate: false })
  assert.equal((html.match(/<button/g) ?? []).length, 3)
  assert.equal((html.match(/<option/g) ?? []).length, 7)
  assert.match(html, /data-field="priority"/)
  assert.doesNotMatch(html, /data-field="(estimate|owner|due)"/)
})

test('Eisenhower keeps every open task accessible without dragging and respects read-only access', () => {
  const editor = matrix(true)
  const viewer = matrix(false)
  for (const markup of [editor, viewer]) {
    assert.equal((markup.match(/class="pg-quadrant"/g) ?? []).length, 4)
    assert.equal((markup.match(/class="pg-matrix-main"/g) ?? []).length, 11)
    assert.match(markup, /class="pg-matrix-finished"/)
    assert.match(markup, /class="pt-tick pt-parts-open"/)
  }
  assert.equal((editor.match(/class="pg-matrix-move"/g) ?? []).length, 10)
  assert.equal((editor.match(/draggable="true"/g) ?? []).length, 10)
  assert.doesNotMatch(viewer, /pg-matrix-move|draggable="true"/)
  const done = matrix(true, true)
  assert.doesNotMatch(done, /pg-quadrants|pg-matrix-move/)
  assert.match(done, /class="pg-matrix-finished" open=""/)
})

test('the priority editor offers a labelled range and direct number entry, both with the exact score', () => {
  const html = rank()
  assert.match(html, /type="range"/)
  assert.match(html, /type="number"/)
  assert.match(html, /aria-valuetext="95\/100/)
  assert.equal((html.match(/value="95"/g) ?? []).length, 2)
  assert.equal((html.match(/aria-pressed="true"/g) ?? []).length, 1)
  assert.equal((html.match(/step="1"/g) ?? []).length, 2)
})
