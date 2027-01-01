import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  legacyTour,
  pageAt,
  pagePath,
  routeSearch,
  homeSection,
  sections,
} from '../lib/site-navigation.ts'

test('root is always the public page and does not depend on a saved project or login', () => {
  for (const root of ['/', '/purrgress/', '/purrgress/index.html', '/index.html'])
    assert.equal(pageAt(root), 'home')
  for (const stage of ['projects', 'pricing', 'templates']) {
    for (const path of ['/' + stage, '/' + stage + '/', '/team/' + stage + '.html'])
      assert.equal(pageAt(path), stage)
    assert.equal(pagePath('home', '/' + stage, false), '/')
    assert.equal(pagePath('home', '/my/app/' + stage + '.html', true), '/my/app/')
    assert.equal(pagePath('home', '/my/app/' + stage + '.html', true, true), '/my/app/index.html')
    assert.equal(pagePath('pricing', '/my/app/' + stage + '.html', true), '/my/app/pricing.html')
  }
  assert.equal(pagePath('projects', '/', false), '/projects')
  assert.equal(pagePath('pricing', '/projects', false), '/pricing')
  assert.equal(pagePath('home', '/purrgress/', true), '/purrgress/')
})

test('returning through another page never replays a demo, registration or checkout', () => {
  const query =
    '?lang=vi&theme=calico-cat&lesson=proof&mode=dark&trial=1&permission=1&billing=return&start=1&reportPayment=return&auth=private&email=secret&show=product-hunt'
  for (const target of ['pricing', 'projects', 'templates', 'board', 'account'])
    assert.equal(routeSearch(target, query), '?lang=vi')
  assert.equal(
    routeSearch('home', query),
    '?lang=vi&theme=calico-cat&lesson=proof&mode=dark&trial=1&permission=1',
  )
  assert.equal(routeSearch('demo', query), '?lang=vi&show=product-hunt')
  assert.equal(routeSearch('import', '?focus=mcp'), '?focus=mcp')
  assert.equal(routeSearch('home', '?lang=bad&trial=1&private=1'), '?' + 'trial=1')
  assert.equal(routeSearch('home', '?lesson=' + 'v'.repeat(110)), '')
  assert.equal(homeSection('#book'), 'book')
  assert.equal(homeSection('#watch'), 'watch')
  assert.equal(homeSection('#watch=private'), undefined)
  assert.equal(
    routeSearch('home', '?book=workload&name=private&captions=7'),
    '?book=workload&captions=7',
  )
  assert.equal(routeSearch('home', '?book=private'), '')
  assert.equal(routeSearch('projects', '?book=workload&captions=7'), '')
  for (const id of sections) assert.equal(homeSection('#' + id), id)
  for (const hash of ['#review=private', '#board', '#account', '#author=test', '#projects'])
    assert.equal(homeSection(hash), undefined)
})

test('old addresses resolve under a site prefix. A roadmap board never redirects or leaks private fields', () => {
  for (const path of ['/tour', '/tour/', '/tour.html', '/purrgress/tour.html']) {
    const url = new URL(
      'https://example.org' +
        path +
        '?lang=vi&theme=calico-cat&lesson=proof&token=private&role=owner#practice',
    )
    const target = new URL(legacyTour(url))
    assert.equal(target.pathname, path.includes('purrgress') ? '/purrgress/' : '/')
    assert.equal(target.search, '?lang=vi&theme=calico-cat&lesson=proof&trial=1')
    assert.equal(target.hash, '#practice')
    url.search = '?view=roadmap&idea=mobile'
    assert.equal(legacyTour(url), undefined)
  }
  assert.equal(legacyTour(new URL('https://example.org/tour#account')), 'https://example.org/#tour')
})
