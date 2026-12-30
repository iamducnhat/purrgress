import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { createWorker } from '../handler.mjs'
import { indexUrls } from '../../scripts/indexnow.mjs'
import { guideRoutes } from '../../scripts/guide-pages.mjs'
import { catalogue, toolRoutes } from '../../scripts/tool-pages.mjs'
import { PUBLIC_SITE } from '../../lib/public-links.ts'
import { policies } from '../../scripts/policies.mjs'

const root = PUBLIC_SITE
const read = (name) => readFileSync(new URL('../../dist/hosted/' + name, import.meta.url), 'utf8')
const xml = read('sitemap.xml')
const urls = indexUrls(xml)
const page = (url) => read((url.slice(root.length) || 'index') + '.html')
const list = read('llms.txt')
function extract(re, text) {
  return [...text.matchAll(re)].map((m) => m[1])
}
const paths = (html, url) =>
  extract(/<a\b[^>]*\bhref="([^"]+)"/g, html).map((s) => new URL(s.replaceAll('&amp;', '&'), url))
test('all canonical URLs are distinct and reachable from home without JS; private links cannot be submitted', () => {
  assert.equal(urls.length, 3 + guideRoutes.length + toolRoutes.length + policies.length)
  assert.equal(toolRoutes.length, (catalogue.length + 1) * 2)
  assert.deepEqual(
    new Set(urls),
    new Set(
      ['', 'pricing', 'templates', ...guideRoutes, ...toolRoutes, ...policies].map((s) => root + s),
    ),
  )
  const visited = new Set([root]),
    titles = new Set(),
    descriptions = new Set()
  for (const url of visited) {
    const text = page(url)
    assert.deepEqual(extract(/<link rel="canonical" href="([^"]+)"/g, text), [url], url)
    assert.doesNotMatch(text, /name="robots" content="noindex/, url)
    const title = extract(/<title>([^<]+)<\/title>/g, text)
    const description = extract(/<meta name="description" content="([^"]+)"/g, text)
    assert.equal(title.length, 1, url)
    assert.equal(description.length, 1, url)
    assert.equal((text.match(/<h1\b/g) ?? []).length, 1, url)
    assert.ok(title[0].length > 4 && description[0].length > 12, url)
    titles.add(title[0])
    descriptions.add(description[0])
    for (const target of paths(text, url)) {
      const dest = target.origin + target.pathname
      if (urls.includes(dest)) visited.add(dest)
    }
  }
  assert.deepEqual(
    urls.filter((s) => !visited.has(s)),
    [],
  )
  assert.equal(titles.size, urls.length)
  assert.equal(descriptions.size, urls.length)
  for (const address of [
    'https://purrgress.app/',
    'https://example.org/',
    root + 'projects',
    root + 'report',
    root + 'api',
    root + '#demo',
    root + '?session=x',
    root + 'tools?name=a',
    root + 'templates/%2f',
    root + '../private',
    root + 'templates/owner/private',
    'https://user@www.purrgress.app/tools',
  ]) {
    assert.throws(() => indexUrls('<url><loc>' + address + '</loc></url>'))
  }
  assert.throws(() => indexUrls(xml + xml))
  for (const path of ['projects', 'report'])
    assert.match(read(path + '.html'), /noindex,nofollow,noarchive/)
  assert.equal(read('robots.txt').includes('Sitemap: ' + root + 'sitemap.xml'), true)
})
test('JSON-LD describes public content, with reciprocal language pairs and accessible tools', () => {
  const scripts = new Set()
  for (const path of ['', 'templates', 'pricing', ...guideRoutes, ...toolRoutes]) {
    const text = page(root + path)
    const ld = extract(/<script type="application\/ld\+json"[^>]*>([^<]+)<\/script>/g, text)
    assert.equal(ld.length, 1, path)
    const nodes = JSON.parse(ld[0])['@graph']
    assert.ok(
      nodes.some((n) => n.url === root + path),
      path,
    )
    assert.doesNotMatch(ld[0], /aggregateRating|ratingValue|"review"/)
    if (!path) {
      for (const type of ['Person', 'WebSite', 'SoftwareApplication', 'WebPage'])
        assert.ok(nodes.some((n) => [n['@type']].flat().includes(type)))
    } else {
      const crumbs = nodes.find((n) => n['@type'] === 'BreadcrumbList')?.itemListElement
      assert.equal(crumbs?.at(-1).item, root + path)
      assert.ok(
        crumbs.every((r, i) => r.position === i + 1 && urls.includes(r.item)),
        path,
      )
    }
    if (!toolRoutes.includes(path)) continue
    const slug = path.replace(/^vi\//, '')
    assert.ok(text.includes('hreflang="vi" href="' + root + 'vi/' + slug + '"'))
    for (const l of ['en', 'x-default'])
      assert.ok(text.includes('hreflang="' + l + '" href="' + root + slug + '"'))
    assert.ok(list.includes('(' + root + path + ')'), path)
    const item = catalogue.find((entry) => entry.slug === slug)
    if (item?.section === 'hub') assert.ok(text.includes('#template=' + item.id))
    const js = extract(/<script type="module" src="([^"]+)"/g, text)
    const interactive = item && item.section !== 'hub'
    assert.equal(js.length, interactive ? 1 : 0)
    if (interactive) {
      const file = new URL(js[0], root + path).pathname.slice(1)
      scripts.add(file)
      assert.ok(text.includes('id="tool" data-id="' + item.id + '"'))
      assert.equal((text.match(/<h2>/g) ?? []).length >= 2, true)
    }
    for (const dest of paths(text, root + path)) {
      if (dest.origin === new URL(root).origin)
        assert.ok(urls.includes(dest.origin + dest.pathname), dest.href)
      else assert.equal(dest.href, 'https://github.com/iamducnhat/purrgress')
    }
  }
  assert.equal(scripts.size, 1)
  const code = read([...scripts][0])
  assert.doesNotMatch(code, /sb_publishable_|\.supabase\.co|service_role|https:\/\/api\.indexnow\.org/)
  assert.ok(gzipSync(code).length < 240000)
})
test('old tour paths redirect to the home section, except the roadmap; tokens do not ride along', async () => {
  const worker = createWorker({})
  const env = { ASSETS: { fetch: async () => new Response('asset') } }
  for (const method of ['GET', 'HEAD'])
    for (const path of ['tour', 'tour/', 'tour.html']) {
      const r = await worker.fetch(
        new Request(root + path + '?lang=vi&token=secret&theme=tabby', { method }),
        env,
        {},
      )
      assert.equal(r.status, 301)
      const to = new URL(r.headers.get('location'))
      assert.equal(to.origin + '/', root)
      assert.equal(to.pathname, '/')
      assert.equal(to.searchParams.get('lang'), 'vi')
      assert.equal(to.hash, '#tour')
      assert.equal(to.searchParams.has('token'), false)
      const roadmap = await worker.fetch(new Request(root + path + '?view=roadmap', { method }), env, {})
      assert.equal(roadmap.status, 200)
    }
})
