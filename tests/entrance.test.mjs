import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { build } from 'esbuild'
import { SAMPLE_PLAN, permissionExample } from '../lib/sample-plan.ts'
import { dateInSentence } from '../lib/calendar-format.ts'
import { translator } from '../lib/i18n.ts'
import { screening } from '../lib/rehearsal.ts'

// Render the public entry points. Only replace the browser portal so the
// test can inspect the name Rehearsal passes to the real dialog component.
async function load() {
  const dir = mkdtempSync(join(tmpdir(), 'purrgress-intro-'))
  const outfile = join(dir, 'render.cjs')
  try {
    await build({
      stdin: {
        contents: `
          import { renderToStaticMarkup } from 'react-dom/server'
          import { LanguageProvider } from './components/Language'
          import Home from './components/Home'
          import Rehearsal from './components/product/Rehearsal'
          const render = node => renderToStaticMarkup(<LanguageProvider>{node}</LanguageProvider>)
          export const cover = (sample, returning) => render(
            <Home sample={sample} theme="calico-cat" returning={returning} />
          )
          export const film = (scene, hand) => render(
            <Rehearsal close={() => {}} scene={scene}
              resume={hand && {scene, seconds:0, hand, chosen:new Map()}} />
          )
        `,
        loader: 'tsx',
        resolveDir: fileURLToPath(new URL('..', import.meta.url)),
      },
      plugins: [
        {
          name: 'observe-dialog-props',
          setup(builder) {
            builder.onLoad({ filter: /[\\/]board[\\/]BoardDialog\.tsx$/ }, () => ({
              contents: `export default ({title, children}) =>
                <section aria-label={title}>{children}</section>`,
              loader: 'tsx',
            }))
          },
        },
      ],
      platform: 'node',
      bundle: true,
      jsx: 'automatic',
      outfile,
    })
    return (await import(pathToFileURL(outfile).href)).default
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}
const { cover, film } = await load()

test('the cover previews real tasks and reflects the handoff after permission arrives', () => {
  const before = cover(SAMPLE_PLAN, false)
  const after = cover(permissionExample(SAMPLE_PLAN, true), true)
  for (const html of [before, after]) {
    assert.match(html, /class="pt-cover"[^>]*aria-label="[^"]+"/)
    assert.match(html, /class="pt-night"/)
    assert.equal((html.match(/class="[^"]*pc-play"/g) ?? []).length, 1)
    assert.ok(html.includes(SAMPLE_PLAN.project.name))
  }
  const current = (html) =>
    [...html.matchAll(/data-state="([^"]+)"[^>]*>[\s\S]*?<strong>([^<]+)<\/strong>/g)].map(
      ([, state, title]) => ({ state, title }),
    )
  const [permission, selecting] = current(before)
  assert.equal(permission.state, 'in_progress')
  assert.equal(selecting.state, 'blocked')
  assert.deepEqual(current(after), [
    { ...permission, state: 'done' },
    { ...selecting, state: 'ready' },
  ])
  assert.match(before, /class="pg-returning"[\s\S]*?pc-play[\s\S]*?class="pg-start-links"/)
  assert.match(after, /class="pg-start-links"[\s\S]*?pc-play/)
})

test('replaying a single scene gives the dialog the same name as its visible heading', () => {
  const name = (html) => {
    const dialog = html.match(/<section aria-label="([^"]+)"/)?.[1]
    assert.ok(dialog)
    assert.equal(dialog, html.match(/class="pr-caption"><strong>([^<]+)/)?.[1])
    return dialog
  }
  const root = name(film())
  const names = ['read', ...screening].map((s) => name(film(s)))
  assert.ok(names.every((n) => n !== root))
  assert.notEqual(names[0], names[1])
})

test('dates inside a sentence leave punctuation to the translation', () => {
  const t = translator('pt')
  const before = dateInSentence('2027-03-17', t.language)
  const later = dateInSentence('2027-03-18', t.language)
  assert.equal(before, '17/03')
  assert.doesNotMatch(t('Dời ngày in thử từ {0} sang {1}.', before, later), /\.{2}/)
  assert.equal(dateInSentence('2027-03-17', 'vi'), '17/03')
})
