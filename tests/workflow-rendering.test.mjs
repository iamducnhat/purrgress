import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { build } from 'esbuild'
import source from '../contracts/examples/workflow.json' with { type: 'json' }
import { advance } from '../lib/subtasks.ts'

// Exercise the production JSX, including its context. A checkmark left mounted
// in an unchecked box can pick up a visible color from the template picker.
async function workflowRenderer() {
  const dir = mkdtempSync(join(tmpdir(), 'purrgress-steps-'))
  const outfile = join(dir, 'render.cjs')
  try {
    await build({
      stdin: {
        contents: `
          import {renderToStaticMarkup} from 'react-dom/server'
          import {LanguageProvider} from './components/Language'
          import {Steps} from './components/workflow/Steps'
          export function render(task, compact) {
            return renderToStaticMarkup(
              <LanguageProvider>
                <Steps workflow={task.workflow} subtasks={task.subtasks} compact={compact} />
              </LanguageProvider>
            )
          }
        `,
        loader: 'tsx',
        resolveDir: fileURLToPath(new URL('..', import.meta.url)),
      },
      platform: 'node',
      bundle: true,
      jsx: 'automatic',
      outfile,
    })
    return (await import(pathToFileURL(outfile).href)).default.render
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

const task = source.tasks[1]
const render = await workflowRenderer()

test('the workflow checkbox glyph, native state and step progress agree', () => {
  for (const checked of [false, true]) {
    const html = render(checked ? advance(task, 'narrow', 1) : task, false)
    const check = html.match(/<label class="pt-part-check">([\s\S]*?)<\/label>/)?.[1]
    assert.ok(check)
    assert.equal(/<input [^>]*checked=""/.test(check), checked)
    assert.equal(check.includes('<svg'), checked)
    assert.match(html, /Steps · 0\/3/)
    if (checked) assert.match(html, /class="wf-percent">50%/)
    else assert.doesNotMatch(html, /class="wf-percent">50%/)
  }
})

test('a template preview counts its steps without showing a wall of zeroes', () => {
  const html = render(task, true)
  assert.match(html, />3 steps</)
  assert.doesNotMatch(html, />0%<|type="checkbox"|type="range"/)
  assert.equal(html.match(/class="wf-summary"/g)?.length, 3)
})
