import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { catalogue, humans, picks, repositoryGuide } from '../scripts/field-guide.mjs'
import { guideText, publicGuide } from '../scripts/public-guide.mjs'
for (const hosted of [true, false]) {
  test('the two guides share current examples and separate future work, hosted=' + hosted, () => {
    const text = guideText('{}', hosted)
    const html = publicGuide(false, '{}', hosted)
    const visible = html.replaceAll('&amp;', '&').replaceAll('&lt;', '<').replaceAll('&gt;', '>')
    const current = text.split('## Roadmap')[0]
    for (const [title, rows] of catalogue(hosted)) {
      for (const line of [title, ...rows]) {
        assert.ok(current.includes(line), line)
        assert.ok(visible.includes(line), line)
      }
    }
    assert.equal(picks.length, 5)
    for (const [title, url] of picks) {
      assert.equal(new URL(url).origin, 'https://www.purrgress.app')
      assert.ok(current.includes(title) && visible.includes(title))
      assert.ok(current.includes(url) && visible.includes('./' + new URL(url).search + new URL(url).hash))
    }
    for (const page of [html, text]) assert.match(page, /humans\.txt/)
    assert.doesNotMatch(current, /iOS and Android apps|Forecast the handoff date|Scheduled reports/)
    assert.ok(current.includes(hosted ? 'On purrgress.app with an account' : 'outside this static edition'))
    assert.match(humans, /in Purrgress/)
  })
}

test('repository readers can get the same feature guide without opening the site', () => {
  const doc = readFileSync(new URL('../docs/FEATURES.md', import.meta.url), 'utf8')
  const rebuild = `node --input-type=module -e "import { repositoryGuide } from './scripts/field-guide.mjs'; process.stdout.write(repositoryGuide())" > docs/FEATURES.md`
  assert.ok(doc === repositoryGuide(), 'Rebuild the feature guide with ' + rebuild)
  for (const name of ['README.md', 'README.vi.md']) {
    assert.ok(readFileSync(new URL('../' + name, import.meta.url), 'utf8').includes('(./docs/FEATURES.md)'))
  }
  for (const [, url] of doc.matchAll(/\]\((\.[^)]+)\)/g)) {
    assert.ok(['./TEMPLATES.md', './REPORTS.md', './HOSTING.md', '../contracts/'].includes(url))
  }
})
