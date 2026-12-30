import { mkdir, readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { svgFile } from '../brand/purrgress/artwork.mjs'
import { PUBLIC_SITE, MCP_ENDPOINT, REPOSITORY_URL } from '../lib/public-links.ts'
import { topics } from './guide-content.mjs'

const index = {
  id: 'index', slug: 'guides',
  en: {
    title: 'Purrgress guides',
    intro: 'Start with a real question. Each guide takes you to the part of Purrgress where you can try it yourself.',
  },
  vi: {
    title: 'Hướng dẫn Purrgress',
    intro: 'Chọn việc bạn đang muốn làm. Mỗi bài đều có đường dẫn để bạn thử ngay trong Purrgress.',
  },
}
const pages = [index, ...topics]
const path = (page, lang) => (lang === 'vi' ? 'vi/' : '') + page.slug
export const guideRoutes = pages.flatMap(page => ['en','vi'].map(lang => path(page, lang)))
export const guideLinks = [index, ...topics].map(p => '- [' + p.en.title + '](' + PUBLIC_SITE + p.slug + ') · [' + p.vi.title + '](' + PUBLIC_SITE + 'vi/' + p.slug + ')').join('\n')
const esc = s => s.replaceAll('&', '&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"', '&quot;')
const arrow = '<span aria-hidden="true" class="arrow">→</span>'
const mark = '<span aria-hidden="true" class="mark">✓</span>'

function example(id, [caption,...v]) {
  const label = '<figcaption>' + esc(caption) + '</figcaption>'
  const pair = (key, val) => '<div class="pair"><dt>' + esc(key) + '</dt><dd>' + esc(val) + '</dd></div>'
  let body
  if (id === 'import') {
    body = '<pre><code>' + esc(v.join('\n')) + '</code></pre>'
  } else if (id === 'gantt' || id === 'trello') {
    const [a,b,key,x,y,key2,p,q] = v.map(esc)
    body = '<table><thead><tr><td></td><th scope="col">' + a + '</th><th scope="col">' + b + '</th></tr></thead><tbody>' +
      '<tr><th scope="row">' + key + '</th><td>' + x + '</td><td>' + y + '</td></tr>' +
      '<tr><th scope="row">' + key2 + '</th><td>' + p + '</td><td>' + q + '</td></tr></tbody></table>'
  } else if (id === 'workflow') {
    body = '<strong class="big">' + esc(v[0]) + '</strong><dl>' + pair(v[1],v[2]) + pair(v[3],v[4]) + '</dl>'
  } else if (id === 'team') {
    body = '<ul class="votes"><li>' + mark + esc(v[0]) + '</li><li><span aria-hidden="true" class="query">?</span>' + esc(v[1]) + '</li></ul><strong>' + esc(v[2]) + '</strong>'
  } else if (id === 'progress') {
    body = '<dl>' + pair(v[0],v[1]) + '</dl><div class="meter" aria-hidden="true">' + '<i></i>'.repeat(12) + '</div><dl>' + pair(v[2],v[3]) + '</dl>'
  } else {
    body = '<dl>' + v.map((k,i)=> i%2 ? '' : pair(k,v[i+1])).join('') + '</dl>'
  }
  return '<figure>' + label + body + '</figure>'
}

function render(page, lang, hosted, sheet) {
  const vi = lang === 'vi', t = (en, vn) => vi ? vn : en
  const slug = path(page, lang)
  const root = '../'.repeat(slug.split('/').length-1) || './'
  const file = p => root + p + (hosted ? '' : '.html')
  const link = (p, l=lang) => file(path(p,l))
  const home = root + '?lang=' + lang
  const price = file('pricing') + '?lang=' + lang
  const d = page[lang], name = esc(d.title)
  const title = name + (page === index ? '' : ' · Purrgress')
  const route = PUBLIC_SITE + slug
  const alt = vi ? 'en' : 'vi'
  const list = items => '<ul class="topics">' + items.map(item =>
    '<li><a href="' + link(item) + '"><span class="group">' + esc(item[lang].category) +
    '</span><strong>' + esc(item[lang].title) + '</strong>' + arrow + '</a></li>').join('') + '</ul>'
  const nav = '<header><a class="logo" href="' + home + '">' + svgFile({}) + '</a><nav>' +
    (page === index ? '' : '<a href="' + link(index) + '">' + t('Guides','Hướng dẫn') + '</a>') +
    '<a class="price" href="' + price + '">' + t('Pricing','Bảng giá') + '</a><a lang="' + alt + '" hreflang="' + alt + '" href="' +
    link(page,alt) + '">' + t('Tiếng Việt','English') + '</a></nav></header>'
  const headline = '<h1>' + name + '</h1><p class="lead">' + esc(d.intro) + '</p>'
  let body
  if (page === index) {
    body = '<div class="intro">' + headline + '</div>' + list(topics)
  } else {
    const more = page.related.map(id=>topics.find(p=>p.id===id))
    const resource = page.id === 'trello'
      ? '<p><a href="' + price + '">' + t('Purrgress plans','Gói Purrgress') + '</a> · <a href="https://trello.com/pricing">' + t('Trello plans','Gói Trello') + '</a></p>'
      : page.id === 'ai' ? '<p>MCP</p><code class="endpoint">' + MCP_ENDPOINT + '</code><p><a href="' + root + 'plan.' + lang + '.txt">' + t('Read the planning instructions','Xem hướng dẫn soạn kế hoạch') + '</a></p>' : ''
    const jump = '<a class="go" href="' + esc(home + page.target) + '">' + esc(d.action) + arrow + '</a>'
    body = '<article><div class="opening"><div><p class="section">' + esc(d.category) + '</p>' + headline + jump + '</div>' +
      example(page.id, d.figure) + '</div><div class="prose">' +
      d.parts.map(([title,p])=>'<section><h2>' + esc(title) + '</h2><p>' + esc(p) + '</p></section>').join('') +
      resource + '<aside>' + esc(d.note) + '</aside></div></article><section class="next"><h2>' + t('Related guides','Đọc tiếp') + '</h2>' +
      list(more) + '</section>'
  }
  return [
    '<!doctype html><html lang="' + lang + '"><head>',
    '<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">',
    '<meta name="referrer" content="no-referrer">',
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src \'self\'; style-src \'self\'; font-src \'self\'; base-uri \'none\'; form-action \'none\'">',
    '<title>' + title + '</title>',
    '<meta name="description" content="' + esc(d.intro) + '">',
    '<link rel="canonical" href="' + route + '">',
    ...['en','vi','x-default'].map(l=>'<link rel="alternate" hreflang="' + l + '" href="' + PUBLIC_SITE + path(page,l) + '">'),
    '<meta property="og:type" content="' + (page === index ? 'website' : 'article') + '">',
    '<meta property="og:url" content="' + route + '"><meta property="og:title" content="' + title + '">',
    '<meta property="og:description" content="' + esc(d.intro) + '">',
    '<meta property="og:image" content="' + PUBLIC_SITE + 'purrgress-share.jpg">',
    '<link rel="icon" type="image/svg+xml" href="' + root + 'icon.svg">',
    '<link rel="stylesheet" href="' + root + sheet + '"></head><body>',
    nav, '<main>' + body + '</main>',
    '<footer><a href="' + home + '">' + t('Open Purrgress','Mở Purrgress') + arrow + '</a>' +
    '<a href="' + root + 'llms.txt">' + t('Plain text','Bản văn bản') + '</a>' +
    '<a href="' + REPOSITORY_URL + '">GitHub</a></footer>',
    '</body></html>','',
  ].join('\n')
}

export async function buildGuides({ hosted, emit, output, digest }) {
  const css = await readFile('web/guides.css','utf8')
  const sheet = 'guides-' + digest(css) + '.css'
  await emit(sheet, css)
  for (const page of pages) {
    for (const lang of ['en','vi']) {
      const name = path(page,lang) + '.html'
      await mkdir(dirname(join(output,name)),{recursive:true})
      await emit(name,render(page,lang,hosted,sheet))
    }
  }
}
