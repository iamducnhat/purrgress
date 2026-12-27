import assert from 'node:assert/strict'
import { test } from 'node:test'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, join, resolve, relative } from 'node:path'
import { svgFile } from '../brand/purrgress/artwork.mjs'
import { parseProjectPlanJson } from '../lib/plan-validation.ts'
import { LANGUAGES } from '../lib/languages.ts'
import { THEMES } from '../lib/themes.ts'

const read = (file) => readFileSync(file, 'utf8')

test('all translated prompts contain valid plans and working check and slider examples', () => {
  for (const language of LANGUAGES) {
    const path = 'docs/ai/EXTERNAL-PROMPT' + (language === 'vi' ? '' : '.' + language) + '.txt'
    const prompt = read(path)
    for (const term of ['"repeat"', '"daily"', '"weekly"', 'dueDate']) assert.ok(prompt.includes(term), path + ' ' + term)
    const source = prompt.match(/\n(\{\n[\s\S]+?\n\})\n/)?.[1]
    assert.ok(source, path)
    const { plan } = parseProjectPlanJson(source)
    assert.equal(plan?.project.language, language, path)
    const subtasks = Array.from(prompt.matchAll(/\{[^{}\n]*"kind":"(?:check|slider)"[^{}\n]*\}/g), (m) => JSON.parse(m[0]))
    assert.deepEqual(subtasks.map((item) => item.kind), ['slider', 'check'], path)
    plan.schemaVersion = '1.1'
    plan.tasks[0].subtasks = subtasks
    plan.tasks[0].repeat = 'weekly'
    plan.tasks[0].dueDate = plan.periods[0].endDate
    assert.deepEqual(parseProjectPlanJson(JSON.stringify(plan)).plan, plan, path)
  }
})

test('the committed favicon is generated artwork and the six portraits match their sources', () => {
  assert.equal(read('app/icon.svg'), svgFile({ theme: 'calico-cat', format: 'symbol', small: true }))
  const prompts = JSON.parse(read('docs/assets/portraits.json'))
  const portraits = THEMES.map((cat) => cat.avatarSrc.split('/').at(-1)).sort()
  assert.equal(new Set(portraits).size, 6)
  assert.deepEqual(prompts.map((item) => item.name + '_theme_avatar.webp').sort(), portraits)
  assert.deepEqual(readdirSync('public/theme-cats').filter((f) => f.endsWith('.webp')).sort(), portraits)
  for (const name of portraits) {
    const file = readFileSync(join('public/theme-cats', name))
    assert.equal(file.toString('ascii', 8, 16), 'WEBPVP8X', name)
    assert.ok(file[20] & 16, 'Missing alpha channel in ' + name)
    assert.equal(file[20] & 0x2e, 0, 'Unexpected metadata or animation in ' + name)
    assert.equal(file.readUIntLE(24, 3) + 1, 1254)
    assert.equal(file.readUIntLE(27, 3) + 1, 1254)
  }
})

test('document links and alternative cover sources resolve inside the source package', () => {
  const docs = ['README.md', 'README.vi.md', 'CHANGELOG.md', 'CONTRIBUTING.md', 'SECURITY.md', 'THIRD_PARTY.md',
    'scripts/fonts/README.md', 'supabase/README.md',
    ...readdirSync('docs', { recursive: true }).filter((f) => f.endsWith('.md')).map((f) => join('docs', f))]
  for (const doc of docs) {
    const links = read(doc).matchAll(/\]\(([^)\s]+)\)|(?:src|srcset)="([^"]+)"/g)
    for (const match of links) {
      const target = match[1] ?? match[2]
      if (/^(?:https?:|mailto:|#)/.test(target)) continue
      const file = resolve(dirname(doc), target.split(/[?#]/)[0])
      assert.ok(!relative('.', file).startsWith('..') && existsSync(file), doc + ' points to ' + target)
    }
  }
})
