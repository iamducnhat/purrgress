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

test('the template actions use pairs on narrow screens, with room for translated labels', () => {
  const rules = cssRules(
    'app/hub.css',
    (r) => r.selector.includes('.hub-intro > .wf-actions') && r.parent.params === '(max-width: 510px)',
  )
  assert.ok(
    rules.some(
      (r) => r.display === 'grid' && r['grid-template-columns'] === 'repeat(2, minmax(0, 1fr))',
    ),
  )
  assert.ok(
    rules.some(
      (r) =>
        r['white-space'] === 'normal' && r['min-width'] === '0' && r['text-wrap'] === 'balance',
    ),
  )
})
