import { test } from 'node:test'
import assert from 'node:assert/strict'
import { visibleInterface, controlDifferences } from '../scripts/measure-ui.mjs'

const screen = (changes = {}) =>
  visibleInterface({
    winW: 390,
    winH: 844,
    h: 844,
    sy: 0,
    steps: 1290,
    info: [],
    lines: [],
    overflow: 0,
    modal: false,
    ...changes,
  })
const label = (text, y = 0, flags = {}) => ({
  n: [...text.normalize('NFC')].length,
  y,
  b: y + 22,
  ...flags,
})

test('a toolbar and a visible part of the last line can put a screen over budget between folds', () => {
  const info = [
    label('a'.repeat(20), 0, { o: true }),
    label('b'.repeat(60), 0),
    label('c'.repeat(90), 605),
    label('d'.repeat(90), 1400),
  ]
  assert.equal(screen({ info }).peak, 200)
  assert.equal(screen({ info }).withinLimit, true)
  const copy = [...info, label(' ', 620)]
  assert.equal(screen({ info: copy }).first, 171)
  assert.equal(screen({ info: copy }).peak, 201)
  assert.equal(screen({ info: copy }).at, 557)
  assert.equal(screen({ info: copy }).withinLimit, false)
})
test('private text and long reading stay intact while their visible controls still count', () => {
  const info = [label('a'.repeat(10000), 11, { x: true }), label('Đóng', 56), label('Xem tiếp', 90)]
  const result = screen({ info, modal: true })
  assert.equal(result.first, 12)
  assert.ok(result.withinLimit)
  const desktop = (count, winW = 1200) => screen({ winW, info: [label('x'.repeat(count))] })
  assert.equal(desktop(350).withinLimit, true)
  assert.equal(desktop(351).withinLimit, false)
  assert.equal(desktop(201, 655).withinLimit, false)
  assert.equal(desktop(201, 656).withinLimit, true)
  // Use the full window to classify phones, never the height of a dialog.
  const sideways = (info) => screen({ winW: 932, winH: 430, h: 430, info: [label(info)] })
  assert.equal(sideways('x'.repeat(201)).withinLimit, false)
  assert.equal(sideways('x'.repeat(200)).withinLimit, true)
  assert.equal(
    screen({ winW: 932, winH: 850, h: 340, modal: true, info: [label('x'.repeat(250))] })
      .withinLimit,
    true,
  )
})
test('report the old pricing to roadmap seam even at different widths, not neighboring columns', () => {
  const bottom = [10, 1100, 613.5, 'b', 'plans']
  const next = [10, 1114, 614.5, 't', 'roadmap']
  const elsewhere = [1118, 1480, 614.5, 't', 'aside']
  assert.equal(screen({ lines: [next, elsewhere, bottom] }).fences.length, 1)
  assert.deepEqual(screen({ lines: [next, elsewhere] }).fences, [])
  assert.deepEqual(screen({ lines: [bottom, [10, 1114, 632, 't', 'section']] }).fences, [])
})

test('the scroll boundary hides only out-of-view collisions across layers', () => {
  const footer = [10, 290, 511, 'b', 'panel', false, false, false]
  const step = [28, 272, 507, 't', 'row', true, true, true]
  const neighbor = [28, 272, 506, 'b', 'row', true, true, true]
  const fences = (...lines) => screen({ modal: true, lines }).fences.length
  assert.equal(fences(step, footer), 0)
  assert.equal(fences(step, footer, neighbor), 1)
  assert.equal(fences([...step.slice(0, 7), false], footer), 1)
})

test('two bare section rules stay detectable across an empty margin, including sheets', () => {
  const before = [34, 357, 435, 'b', 'pg-transfer-route', true]
  const after = [34, 357, 456, 't', 'pg-transfer-pick', true]
  assert.equal(screen({ modal: true, lines: [before, after] }).fences.length, 1)
  const title = label('Project name', 438, { x: true })
  assert.equal(screen({ modal: true, info: [title], lines: [before, after] }).fences.length, 0)
  assert.equal(screen({ lines: [before, [34, 357, 456, 't', 'field', false]] }).fences.length, 0)
})

import { readFileSync } from 'node:fs'
import postcss from 'postcss'

test('each homepage section draws only its leading edge, across breakpoints', () => {
  const sources = ['app/product.css', 'web/tour.css', 'app/rehearsal.css']
  const blocks = ['.pc-rates', '.pc-future', '.tour-themes']
  const top = new Set()
  for (const src of sources) {
    const css = postcss.parse(readFileSync(new URL('../' + src, import.meta.url), 'utf8'))
    css.walkRules((rule) => {
      for (const selector of rule.selectors) {
        const section = blocks.find((block) => selector.trim().endsWith(block))
        if (!section) continue
        rule.walkDecls(
          /^border(?:-(?:top|bottom|block|block-start|block-end))?(?:-width)?$/,
          (decl) => {
            if (/^(none|0(?:px)?)(?:$|\s)/.test(decl.value)) return
            assert.match(
              decl.prop,
              /^border-(top|block-start)(-width)?$/,
              selector + ' — ' + decl.toString(),
            )
            top.add(section)
          },
        )
      }
    })
  }
  assert.deepEqual(top, new Set(blocks))
})

test('plain sheets have an inset before a feature adds any styles', () => {
  const css = postcss.parse(
    readFileSync(new URL('../components/board/sheets.css', import.meta.url), 'utf8'),
  )
  let inset = false
  css.walkRules((rule) => {
    if (!rule.selectors.some((s) => s.trim() === ':where(.pc-focus-body > *)')) return
    rule.walkDecls('padding', (d) => {
      inset = !/^(?:0(?:px)?|none)\b/.test(d.value)
    })
  })
  assert.ok(inset, 'Missing default horizontal and vertical padding')
  const account = postcss.parse(
    readFileSync(new URL('../app/account.css', import.meta.url), 'utf8'),
  )
  account.walkRules((rule) => {
    if (rule.selectors.some((s) => /\.(pg-(my-card|confirm|account-resources))$/.test(s.trim())))
      rule.walkDecls(/^padding(-inline)?$/, (d) => assert.doesNotMatch(d.value, /^0(?:px)?$/))
  })
})

test('compare visible buttons within one row and keep the inset on an outlined picker', () => {
  const item = { left: 1, top: 12, right: 41, bottom: 52, radius: '10px', icon: 18 }
  const peer = { ...item, left: 51, right: 201 }
  const header = (other, arrow = 11) =>
    controlDifferences([{ kind: 'header', items: [item, other] }], [arrow])
  assert.deepEqual(header(peer).issues, [])
  assert.deepEqual(header({ ...peer, left: 1, top: 60, bottom: 125 }).issues, [])
  assert.deepEqual(
    header({ ...peer, top: 11, bottom: 53, radius: '9px', icon: 16 }).issues[0].diff,
    ['radius', 'icon', 'height'],
  )
  assert.deepEqual(header({ ...peer, top: 14, bottom: 54, left: 38 }).issues[0].diff, [
    'center',
    'overlap',
  ])
  assert.deepEqual(header(peer, 7).closeToEdge, [7])
  assert.deepEqual(header(peer, 8).closeToEdge, [])
})

test('a single close target must stay clear of the edge, even without a Back button', () => {
  const inspect = (...insets) => controlDifferences([], [], insets).issues
  assert.deepEqual(inspect(10, 8, 7.75), [])
  assert.deepEqual(inspect(0), [{ kind: 'header', index: 0, diff: ['inset'], gap: 0 }])
  assert.deepEqual(inspect(9, -1)[0].index, 1)
})

test('action gutters use the rendered gap in either direction, not a CSS declaration', () => {
  const item = { top: 0, bottom: 44, left: 0, right: 88, radius: '11px', icon: '16x16' }
  const pair = (gap, reverse = false, wrap = false) => {
    const next = {
      ...item,
      left: 88 + gap,
      right: 184 + gap,
      top: wrap ? 52 : 0,
      bottom: wrap ? 96 : 44,
    }
    const items = reverse ? [next, item] : [item, next]
    return controlDifferences([{ kind: 'action', items }]).issues
  }
  assert.deepEqual(pair(8), [])
  assert.deepEqual(pair(8, true), [])
  assert.deepEqual(pair(7.75), [])
  assert.deepEqual(pair(4, true)[0].diff, ['gap'])
  assert.deepEqual(pair(-2)[0].diff, ['overlap'])
  assert.deepEqual(pair(0, false, true), [])
})

test('a bell or unlabelled filter has a square hit area even when the icon is centered', () => {
  const button = { top: 8, bottom: 48, left: 72, right: 112, square: true }
  const measure = (change) =>
    controlDifferences([{ kind: 'navigation', items: [{ ...button, ...change }] }]).issues
  assert.deepEqual(measure({}), [])
  assert.deepEqual(measure({ right: 107 })[0].diff, ['aspect'])
  assert.deepEqual(measure({ right: 114 })[0].diff, ['aspect'])
  assert.deepEqual(measure({ right: 127, square: false }), [])
})

test('the library filter aligns with its search field and follows the same gap as paired actions', () => {
  const search = { top: 80, bottom: 124, left: 16, right: 322, radius: '11px', icon: '18x18' }
  const toggle = { ...search, left: 330, right: 374 }
  const compare = (changes, kind = 'filter') =>
    controlDifferences([{ kind, items: [search, { ...toggle, ...changes }] }]).issues
  assert.deepEqual(compare({}), [])
  assert.deepEqual(compare({ left: 326 })[0].diff, ['gap'])
  assert.deepEqual(compare({ top: 82, bottom: 122 })[0].diff, ['height'])
  assert.deepEqual(compare({ left: 326 }, 'navigation'), [])
  assert.deepEqual(compare({ icon: '16x16' }, 'navigation')[0].diff, ['icon'])
})

test('the period, view and filter share corners and both gaps even across wrappers', () => {
  const period = { top: 208, bottom: 257, left: 16, right: 200, radius: '9px', icon: 0 }
  const view = { ...period, left: 206, right: 306, icon: '16x16' }
  const filter = { ...view, left: 312, right: 374 }
  const inspect = (first, last) =>
    controlDifferences([
      { kind: 'scope', items: [{ ...period, ...first }, view, { ...filter, ...last }] },
    ]).issues
  assert.deepEqual(inspect(), [])
  assert.deepEqual(inspect({ radius: '8px' }), [{ kind: 'scope', index: 1, diff: ['radius'] }])
  assert.deepEqual(inspect({}, { left: 314 })[0].diff, ['gap'])
  assert.deepEqual(inspect({}, { icon: '18x18' })[0].diff, ['icon'])
  assert.deepEqual(inspect({}, { left: 16, top: 261, bottom: 310 }), [])
})

test('the chart toolbar has one search, status, view and sort height on each line', () => {
  const search = { top: 230, bottom: 274, left: 30, right: 210, radius: '11px', icon: '16x16' }
  const compare = (changes) =>
    controlDifferences([
      {
        kind: 'tools',
        items: [search, { ...search, left: 218, right: 326, ...changes }],
      },
    ]).issues
  assert.deepEqual(compare({}), [])
  assert.deepEqual(compare({ top: 233, bottom: 271 })[0].diff, ['height'])
  assert.deepEqual(compare({ left: 216 })[0].diff, ['gap'])
})

test('expanded filters align with the row above even when each row looks balanced', () => {
  const header = [
    [14, 131],
    [139, 245],
    [253, 306],
  ].map(([left, right]) => ({
    left,
    right,
    top: 220,
    bottom: 271,
  }))
  const tools = header.map((rect) => ({ ...rect, top: 279, bottom: 323 }))
  const inspect = (row) =>
    controlDifferences([{ kind: 'columns', items: [...header, ...row] }]).issues
  assert.deepEqual(inspect(tools), [])
  assert.deepEqual(inspect([tools[2], tools[0], tools[1]]), [])
  assert.deepEqual(inspect(tools.slice(0, 2)), [])
  assert.deepEqual(inspect(tools.map((x) => ({ ...x, right: x.right + 0.5 }))), [])
  const shifted = tools.map((x) => ({ ...x, left: x.left + 4, right: x.right + 4 }))
  assert.equal(inspect(shifted).length, 3)
  assert.deepEqual(inspect([tools[0], { ...tools[1], right: 239 }, tools[2]]), [
    { kind: 'columns', index: 1, diff: ['right'] },
  ])
})

test('the priority symbols stay on one line even when only one label wraps', () => {
  const first = { left: 150, top: 131, bottom: 147, right: 166 }
  const second = { ...first, left: 250, right: 266 }
  const inspect = (top) =>
    controlDifferences([{ kind: 'guide', items: [first, { ...second, top, bottom: top + 16 }] }])
      .issues
  assert.deepEqual(inspect(131), [])
  assert.deepEqual(inspect(140)[0].diff, ['top', 'center'])
  assert.deepEqual(inspect(151)[0].diff, ['top'])
})

test('a split word in the view picker is reported without collecting its label', () => {
  assert.deepEqual(controlDifferences([], [], [], [0]).issues, [
    { kind: 'view', index: 0, diff: ['word'] },
  ])
})
