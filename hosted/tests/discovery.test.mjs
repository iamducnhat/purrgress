import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { runInNewContext } from 'node:vm'
import { canonicalHome } from '../../scripts/canonical-home.mjs'
import { guideRoutes, screenshots } from '../../scripts/guide-pages.mjs'
import { topics } from '../../scripts/guide-content.mjs'

const root = 'https://www.purrgress.app/'
const read = path => readFileSync(new URL('../../dist/hosted/' + path, import.meta.url), 'utf8')
const html = read('index.html')

test('apex keeps query and fragment on www before app startup. Readers without scripts still receive useful HTML', () => {
  const inline = html.match(/<script>(.*?)<\/script>/)?.[1]
  assert.equal(inline, canonicalHome)
  assert.ok(html.indexOf(inline) < html.indexOf('<script src='))
  assert.ok(html.includes('<link rel="canonical" href="' + root + '">'))
  assert.match(html, /<main class="public-guide">[\s\S]*?<h1>Purrgress<\/h1>/)
  assert.match(html, /id="field-guide"/)
  assert.match(html, /href="\.\/vi\/guides"/)
  assert.doesNotMatch(inline, /userAgent|navigator|referrer|document|cookie|storage/i)
  const csp = "script-src 'self' 'sha256-" + createHash('sha256').update(inline).digest('base64') + "';"
  for (const page of [html, read('_headers')]) assert.ok(page.includes(csp))
  for (const value of ['', '?lang=vi&mode=dark#practice', '#demo', '?next=https%3A%2F%2Fexample.net%2F#//wrong', '?a=1&a=2#demo', '?q=%2B%23%2F%3F']) {
    const calls = []
    const location = new URL('https://purrgress.app/' + value)
    location.replace = to => calls.push(to)
    runInNewContext(inline, {location})
    assert.deepEqual(calls, [root + value])
  }
  for (const url of [root, root + '?a=1#demo', 'https://purrgress.app/pricing', 'https://another.example/', 'https://iamducnhat.github.io/purrgress/']) {
    const location = new URL(url)
    location.replace = () => assert.fail('unexpected redirect for ' + url)
    runInNewContext(inline, {location})
  }
  for (const page of ['projects','pricing','templates','report','tour', ...guideRoutes]) {
    assert.ok(!read(page + '.html').includes(inline))
  }
})

test('every standalone guide resolves without JS and has reciprocal language, canonical, text and sitemap links', () => {
  const urls = [...read('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1])
  assert.equal(new Set(urls).size, urls.length)
  assert.ok(urls.every(url => url.startsWith(root)))
  assert.ok(!urls.some(url => /\/(projects|report|api|auth)(\/|$)/.test(url)))
  const text = read('llms.txt')
  const titles = new Set(), descriptions = new Set()
  assert.equal(guideRoutes.length, (topics.length + 1) * 2)
  for (const slug of guideRoutes) {
    const page = read(slug + '.html')
    const english = slug.replace(/^vi\//, '')
    const lang = slug === english ? 'en' : 'vi'
    assert.ok(page.includes('<html lang="' + lang + '">'))
    assert.ok(page.includes('rel="canonical" href="' + root + slug + '"'))
    assert.ok(page.includes('property="og:url" content="' + root + slug + '"'))
    const graphs = Array.from(page.matchAll(/<script type="application\/ld\+json">([^<]*)<\/script>/g))
    assert.equal(graphs.length, 1)
    assert.ok(JSON.parse(graphs[0][1])['@graph'].some(n => n.url === root + slug))
    assert.doesNotMatch(page.replace(graphs[0][0], ''), /<script|<iframe|noindex|https:\/\/purrgress\.app/)
    assert.equal(page.match(/<h1>/g)?.length, 1)
    assert.ok(page.match(/<h2>/g)?.length >= 3 || english === 'guides')
    titles.add(page.match(/<title>([^<]+)<\/title>/)[1])
    descriptions.add(page.match(/name="description" content="([^"]+)"/)[1])
    for (const l of ['en', 'vi', 'x-default']) {
      const alternate = root + (l === 'vi' ? 'vi/' : '') + english
      assert.ok(page.includes('hreflang="' + l + '" href="' + alternate + '"'))
    }
    assert.ok(urls.includes(root + slug))
    assert.ok(text.includes('(' + root + slug + ')'))
    for (const [, link] of page.matchAll(/\bhref="([^"]+)"/g)) {
      const target = new URL(link.replaceAll('&amp;', '&'), root + slug)
      if (target.origin !== new URL(root).origin) {
        assert.ok(['https://trello.com/pricing','https://github.com/iamducnhat/purrgress'].includes(target.href))
        continue
      }
      const file = target.pathname.slice(1) || 'index'
      assert.ok(read(file.includes('.') ? file : file + '.html').length > 0)
    }
  }
  assert.equal(titles.size, guideRoutes.length)
  assert.equal(descriptions.size, guideRoutes.length)
})

test('the text guide, articles and image sitemap refer to the same official project screenshots', () => {
  const siteMap = read('sitemap.xml')
  assert.equal(screenshots.length, 4)
  const images = [...siteMap.matchAll(/<image:loc>([^<]+)<\/image:loc>/g)].map(match => match[1])
  for (const image of screenshots) {
    assert.equal(images.filter(v => v === root + image.name).length, 2)
    assert.ok(read('llms.txt').includes('(' + root + image.name + ')'))
    assert.ok(html.includes('href="./' + image.name + '"'))
    for (const lang of ['vi', 'en']) {
      const page = read((lang === 'vi' ? 'vi/' : '') + 'guides.html')
      assert.ok(page.includes('alt="' + image[lang][1] + '" width="' + image.width + '" height="' + image.height + '"'))
    }
    assert.deepEqual(readFileSync(new URL('../../dist/hosted/' + image.name, import.meta.url)),
      readFileSync(new URL('../../docs/assets/' + image.source + '.jpg', import.meta.url)))
  }
})
