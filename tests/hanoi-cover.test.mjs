import { test } from 'node:test'
import assert from 'node:assert/strict'
import { hanoiPlates, hanoiPoster } from '../brand/purrgress/hanoi.mjs'
import { previewMeta } from '../scripts/link-preview.mjs'
import { svgFile } from '../brand/purrgress/artwork.mjs'

function checkReferences(artwork) {
  const ids = [...artwork.matchAll(/ id="([^"]+)"/g)].map((match) => match[1])
  assert.ok(ids.length > 0)
  const unique = new Set(ids)
  assert.equal(unique.size, ids.length, 'independent illustrations need separate SVG ids')
  const refs = [...artwork.matchAll(/(?:url\(#|href="#)([\w-]+)/g)]
  assert.ok(refs.length > 0)
  for (const [, id] of refs) assert.ok(unique.has(id), id)
}

test('multiple night covers on the same page keep their own paint and bridge definitions', () => {
  const first = hanoiPlates(':r0:')
  assert.equal(first, hanoiPlates(':r0:'))
  checkReferences(first + hanoiPlates(':r1:'))
  assert.doesNotMatch(hanoiPlates('"><image/>'), /<image/)
})

test('the social card uses the same art as the project with self-contained colour and type', () => {
  const poster = hanoiPoster(svgFile({ scheme: 'dark' }))
  assert.match(poster, /viewBox="0 -222\.5 1500 787\.5"/)
  assert.doesNotMatch(poster, /<text|<image|<script|var\(--/)
  checkReferences(poster)
})

test('social cards describe the new Hanoi cover in both guide languages', () => {
  for (const lang of ['vi', 'en']) {
    const meta = previewMeta(lang)
    for (const protocol of ['og:', 'twitter:']) {
      const unique = (property) =>
        meta.filter((entry) => entry.includes('="' + protocol + property + '"'))
      assert.equal(unique('image').length, 1)
      assert.match(unique('image')[0], /purrgress-hanoi\.jpg/)
      assert.equal(unique('image:alt').length, 1)
      assert.match(unique('image:alt')[0], lang === 'vi' ? /Long Biên/ : /Long Bien/)
    }
  }
})
