import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { guideRoutes } from '../../scripts/guide-pages.mjs'
import { canonicalHome } from '../../scripts/canonical-home.mjs'

test('Pages and ZIP builds keep guides, assets and demo links under their own subpath', () => {
  const site = 'https://example.org/purrgress/'
  const read = name => readFileSync('out/' + name + '.html','utf8')
  assert.ok(read('index').includes('href="./guides.html"'))
  assert.ok(!read('index').includes(canonicalHome))
  for (const slug of guideRoutes) {
    const page = read(slug)
    assert.doesNotMatch(page, /<script/)
    for (const [,link] of page.matchAll(/\bhref="([^"]+)"/g)) {
      if (/^https:/.test(link)) continue
      const dest = new URL(link.replaceAll('&amp;', '&'), site + slug + '.html')
      assert.ok(dest.href.startsWith(site), link)
      assert.ok(existsSync('out/' + (dest.pathname.slice('/purrgress/'.length) || 'index.html')), slug + ' → ' + dest.href)
    }
  }
})
