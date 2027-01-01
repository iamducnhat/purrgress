import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync, readdirSync } from 'node:fs'
import ts from 'typescript'
import postcss from 'postcss'
import { reviewPicker } from '../scripts/picker-review.mjs'

// These fixtures catch the old two-arrow pattern even when the theme's CSS
// supplies the correct inset. Caption and direction must be checked separately.
test('one picker arrow per control, except transparent controls with a visible trigger', () => {
  const check = (jsx) => {
    const src = ts.createSourceFile('sample.tsx', jsx, ts.ScriptTarget.Latest, true)
    const out = []
    function visit(node) {
      if (
        (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) &&
        node.tagName.getText() === 'select'
      )
        out.push(reviewPicker(node))
      ts.forEachChild(node, visit)
    }
    visit(src)
    assert.equal(out.length, 1)
    return out[0]
  }
  assert.equal(
    check('<span className="sr-select"><select></select><ChevronDown size={16}/></span>')
      .extraArrow,
    true,
  )
  assert.equal(check('<span><ChevronsUpDown/><select/></span>').extraArrow, true)
  assert.equal(
    check('<span><label htmlFor={id}>Scope</label><select id={id}/></span>').namedById,
    true,
  )
  assert.equal(
    check('<label className="pt-status-select"><select/><ChevronDown/></label>').extraArrow,
    false,
  )
  assert.equal(check('<span className="pg-sorter"><select/><ChevronDown/></span>').extraArrow, true)
})

test('all board, planning, account and site pickers use a single arrow and every button has a label candidate', () => {
  const data = JSON.parse(
    execFileSync(process.execPath, ['scripts/ui-inventory.mjs'], {
      encoding: 'utf8',
      maxBuffer: 8 * 1024 * 1024,
    }),
  )
  assert.ok(data.counts.selects > 0 && data.counts.buttons > 0)
  for (const check of ['unnamedSelects', 'extraArrows', 'unlabelled'])
    assert.deepEqual(data.review[check], [], check)
})

test('forced colours never lose the system picker arrow to a page or theme override', () => {
  const stripped = []
  for (const root of ['app', 'components', 'web']) {
    for (const path of readdirSync(root, { recursive: true }).filter((name) =>
      name.endsWith('.css'),
    )) {
      const filename = root + '/' + path
      const sheet = postcss.parse(readFileSync(filename, 'utf8'))
      sheet.walkRules(/\bselect\b/, (rule) => {
        rule.walkDecls(/^(?:-webkit-)?appearance$/, (decl) => {
          if (decl.value !== 'none') return
          const optOut =
            rule.parent.type === 'atrule' &&
            /not .*forced-colors:\s*active/.test(rule.parent.params)
          if (!optOut) stripped.push(filename + ':' + decl.source.start.line)
        })
      })
    }
  }
  assert.deepEqual(stripped, [])
})

function cssRules(file, matches) {
  const sheet = postcss.parse(readFileSync(file, 'utf8'))
  const results = []
  sheet.walkRules((rule) => {
    if (!matches(rule)) return
    results.push(
      Object.fromEntries(
        rule.nodes.filter((node) => node.type === 'decl').map((d) => [d.prop, d.value]),
      ),
    )
  })
  assert.ok(results.length, file)
  return results
}

test('picker text and arrow keep separate gutters in both directions', () => {
  const [regular, rtl] = cssRules('app/pickers.css', (r) => r.selector.includes('select:not('))
  assert.equal(regular['padding-inline-end'], '36px')
  assert.equal(regular['background-size'], '16px 16px')
  assert.equal(regular['background-position'], 'right 11px center')
  assert.equal(rtl['background-position'], 'left 11px center')
})

test('the trial save arrow stays inset before the hover background appears', () => {
  const [save] = cssRules(
    'app/shell.css',
    (rule) => rule.selector === '.pg-trial .pt-quiet' && rule.parent.params === '(max-width: 929px)',
  )
  assert.equal(save.padding, '6px var(--pg-pair-gap)')
  assert.equal(save['margin-inline-end'], undefined)
})

test('the header does not subtract its own inset after positioning the close button', () => {
  for (const [file, selector, inset] of [
    ['app/quickstart.css', '.pg-create-dialog > div:first-child', '--pg-start-inset'],
    ['components/board/sheets.css', '.pc-focus .pt-sheet-head', '--pg-panel-inset'],
  ]) {
    const [rule] = cssRules(file, (r) => r.selector === selector && !r.parent.params)
    assert.equal(rule.padding, `var(--pg-bar-pad) var(${inset})`, selector)
  }
})

test('secondary dialogs pair Back with the same close target as a sheet', () => {
  const [close] = cssRules(
    'components/board/sheets.css',
    (r) =>
      r.selector.includes('.pt-modal-head') &&
      r.selector.includes('.pt-sheet-head') &&
      r.selector.includes('.pt-ghost:has(> .lucide-x)'),
  )
  const [back] = cssRules(
    'app/preferences.css',
    (r) => r.selector.endsWith(':is(main.app-shell, .board-dialog-layer) button.pg-back'),
  )
  assert.equal(close['margin-inline-end'], 'var(--pg-icon-outset)')
  assert.equal(close['margin-inline-end'], back['margin-inline-start'])
  assert.equal(close.height, back['min-height'])
  for (const key of ['width', 'min-width', 'min-height']) assert.equal(close[key], close.height)
  assert.equal(close['border-radius'], back['border-radius'])
})

test('email, password and alternative sign-in actions follow the login form height', () => {
  const fromLogin = (end) => cssRules('app/account.css', (r) => r.selector.endsWith(end))[0]
  assert.equal(fromLogin('.pg-login .form-stack')['--pg-action-height'], 'var(--pg-touch)')
  const fields = fromLogin(".pg-login .field input:is([name='email'], [name='password'])")
  assert.equal(fields['min-height'], 'var(--pg-action-height)')
  assert.equal(fields['padding-block'], 'var(--pg-pair-gap)')
  assert.equal(fromLogin('.pg-login-options .pt-quiet')['min-height'], fields['min-height'])
})

test('both libraries move actions below the title at the same width', () => {
  const [header] = cssRules(
    'app/library.css',
    (r) =>
      r.selectors.includes('.pt-library-heading') &&
      r.selectors.includes('.hub .hub-intro') &&
      r.parent.params === '(max-width: 760px)',
  )
  assert.equal(header.display, 'grid')
  assert.equal(header['grid-template-columns'], 'minmax(0, 1fr)')
  assert.equal(header.gap, 'var(--pg-shelf-gap)')
})

test('the template actions use pairs on narrow screens, with room for translated labels', () => {
  const rules = cssRules(
    'app/hub.css',
    (r) => r.selector.includes('.hub-intro > .wf-actions') && r.parent.params === '(max-width: 760px)',
  )
  assert.ok(
    rules.some(
      (r) => r.display === 'grid' && r['grid-template-columns'] === 'repeat(2, minmax(0, 1fr))',
    ),
  )
  assert.ok(
    rules.some(
      (r) =>
        r['white-space'] === 'normal' &&
        r['min-width'] === '0' &&
        r['min-height'] === 'var(--pg-touch)' &&
        r['text-wrap'] === 'balance',
    ),
  )
})

test('the night cover stays with its project and the sample leaves room for the sticker', () => {
  const opening = cssRules('app/product.css', (r) =>
    r.selector.endsWith('> .pt-welcome.pc-opening'),
  )
  assert.ok(opening.some(r => r['grid-template-columns']?.match(/fr.*fr/)))
  assert.ok(opening.some(r => r['grid-template-columns'] === 'minmax(0, 1fr)'))
  assert.ok(opening.every(r => !r.width?.includes('--shell-edge')))
  const samples = cssRules('app/product.css', (r) => r.selector === '.pc-opening .pt-sample')
  for (const sample of samples) {
    assert.ok(Number.parseFloat(sample.margin.split(' ')[1]) >= 12)
  }
  const rows = cssRules('app/product.css', (r) => r.selector === '.pc-opening .pt-peek button')
  const gutters = rows.map((r) => r['padding-inline']).filter(Boolean)
  assert.ok(gutters.length)
  for (const gutter of gutters) {
    assert.ok(Number.parseFloat(gutter.split(' ').at(-1)) >= 10, 'keep the chevron inside the row')
  }
  const source = readFileSync('components/Home.tsx', 'utf8')
  assert.match(source, /className="pt-sample"[\s\S]*?className="pt-cover"[\s\S]*?<NightCover/)
  assert.doesNotMatch(source, /pc-daybreak|pc-jacket/)
})
