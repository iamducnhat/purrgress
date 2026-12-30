import { mkdir, readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { svgFile } from '../brand/purrgress/artwork.mjs'
import { PUBLIC_SITE, MCP_ENDPOINT, REPOSITORY_URL } from '../lib/public-links.ts'
import { structuredPage } from '../lib/page-meta.ts'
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
// Public README captures of the fictional Hanoi project. Keep the originals
// readable at full size without loading a live workspace or an image service.
export const screenshots = [
  {
    source: 'day', name: 'purrgress-task-list.jpg', width: 2800, height: 1796,
    en: ['Task list', 'The Purrgress photo book board in Tabby. Two tasks depend on Linh getting permission to print.'],
    vi: ['Danh sách công việc', 'Bảng sách ảnh Purrgress trong giao diện Tabby. Hai việc đang chờ Linh xin phép in ảnh.'],
  },
  {
    source: 'phone', name: 'purrgress-mobile-web.jpg', width: 848, height: 1776,
    en: ['Mobile web', 'The same Purrgress task list in a phone browser, with one of four tasks done.'],
    vi: ['Trên điện thoại', 'Danh sách công việc Purrgress trên trình duyệt điện thoại. Nhóm đã làm xong một trong bốn việc.'],
  },
  {
    source: 'overview', name: 'purrgress-project-overview.jpg', width: 2800, height: 2608,
    en: ['Project overview', 'Daily activity and handoffs between An, Linh and Nam in the Purrgress project overview.'],
    vi: ['Tổng quan dự án', 'Hoạt động từng ngày và các lần bàn giao giữa An, Linh và Nam trong phần tổng quan của Purrgress.'],
  },
  {
    source: 'gantt', name: 'purrgress-gantt.jpg', width: 2640, height: 2632,
    en: ['Gantt chart', 'Eleven linked tasks and four weekly milestones for the photo book, shown in Purrgress.'],
    vi: ['Biểu đồ Gantt', 'Lịch làm sách ảnh trên Purrgress với 11 công việc, các đường nối phụ thuộc và bốn mốc bàn giao.'],
  },
]
export const imageLinks = screenshots.map(s => '- [' + s.en[0] + '](' + PUBLIC_SITE + s.name + ') — ' + s.en[1]).join('\n')
export function imageSitemap(page) {
  if (page !== 'guides' && page !== 'vi/guides') return ''
  return screenshots.map(s => '<image:image><image:loc>' + PUBLIC_SITE + s.name + '</image:loc></image:image>').join('')
}
const path = (page, lang) => (lang === 'vi' ? 'vi/' : '') + page.slug
export const guideRoutes = pages.flatMap(page => ['en','vi'].map(lang => path(page, lang)))
export const guideLinks = [index, ...topics].map(p => '- [' + p.en.title + '](' + PUBLIC_SITE + p.slug + ') · [' + p.vi.title + '](' + PUBLIC_SITE + 'vi/' + p.slug + ')').join('\n')
const esc = s => s.replaceAll('&', '&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"', '&quot;')
const arrow = '<span aria-hidden="true" class="arrow">→</span>'
const toolsByGuide = {
  progress:'templates/final-exam-study-plan', import:'tools/markdown-to-project', gantt:'tools/deadline-simulator',
  workflow:'templates/release-check', team:'templates/group-assignment', workload:'tools/workload-calculator',
  ai:'tools/ai-project-planner', mcp:'tools/ai-project-planner', evidence:'tools/group-contribution-tracker',
  local:'tools/markdown-to-project', trello:'tools/gantt-chart-maker',
}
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
  const tools = file((vi?'vi/':'')+(toolsByGuide[page.id] ?? 'tools'))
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
    const photo = ({ name, width, height, [lang]: [title, alt] }) =>
      '<li><a href="' + root + name + '"><img src="' + root + name + '" alt="' + esc(alt) +
      '" width="' + width + '" height="' + height + '" loading="lazy" decoding="async">' + esc(title) + arrow + '</a></li>'
    const gallery = '<section class="screens" id="screens"><h2>' + t('Inside the photo book project', 'Bên trong dự án sách ảnh') +
      '</h2><p>' + t('These screenshots show the same sample project in Purrgress. Open an image for the full-size view.',
        'Cả bốn ảnh đều chụp dự án mẫu trên Purrgress. Chọn một ảnh để xem kích thước gốc.') +
      '</p><ul>' + screenshots.map(photo).join('') + '</ul></section>'
    body = '<div class="intro">' + headline + '<a class="see-screens" href="' + tools + '">' + t('Free tools', 'Công cụ miễn phí')+' '+arrow+'</a> &nbsp; <a class="see-screens" href="#screens">' +
      t('See screenshots', 'Xem ảnh giao diện') + ' <span aria-hidden="true">↓</span></a></div>' + list(topics) + gallery
  } else {
    const more = page.related.map(id=>topics.find(p=>p.id===id))
    const resource = page.id === 'trello'
      ? '<p><a href="' + price + '">' + t('Purrgress plans','Gói Purrgress') + '</a> · <a href="https://trello.com/pricing">' + t('Trello plans','Gói Trello') + '</a></p>'
      : (page.id === 'ai'||page.id==='mcp') ? '<p>MCP</p><code class="endpoint">' + MCP_ENDPOINT + '</code><p><a href="' + root + 'plan.' + lang + '.txt">' + t('Read the planning instructions','Xem hướng dẫn soạn kế hoạch') + '</a></p>' : ''
    const jump = '<a class="go" href="' + esc(home + page.target) + '">' + esc(d.action) + arrow + '</a>'
    body = '<article><div class="opening"><div><p class="section">' + esc(d.category) + '</p>' + headline + jump + '</div>' +
      example(page.id, d.figure) + '</div><div class="prose">' +
      d.parts.map(([title,p])=>'<section><h2>' + esc(title) + '</h2><p>' + esc(p) + '</p></section>').join('') +
      resource + '<p><a href="'+tools+'">'+ t('Try the example with your own work','Thử với công việc của bạn') +' '+arrow+'</a></p><aside>' + esc(d.note) + '</aside></div></article><section class="next"><h2>' + t('Related guides','Đọc tiếp') + '</h2>' +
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
    ...(hosted ? ['<script type="application/ld+json">' + structuredPage({
      title: d.title + (page === index ? '' : ' · Purrgress'), url: route, language: lang,
      description: d.intro, kind: page === index ? 'collection' : 'article', trail: d.title,
      ...(page === index ? {} : {parent:[index[lang].title, PUBLIC_SITE + path(index,lang)]}),
    }) + '</script>'] : []),
    '<meta property="og:site_name" content="Purrgress">',
    '<meta property="og:type" content="' + (page === index ? 'website' : 'article') + '">',
    '<meta property="og:url" content="' + route + '"><meta property="og:title" content="' + title + '">',
    '<meta property="og:description" content="' + esc(d.intro) + '">',
    '<meta property="og:image" content="' + PUBLIC_SITE + 'purrgress-share.jpg">',
    '<meta property="og:image:alt" content="' + esc(screenshots[0][lang][1]) + '">',
    '<meta name="twitter:card" content="summary_large_image">',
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
  for (const item of screenshots) await emit(item.name, await readFile('docs/assets/' + item.source + '.jpg'))
  for (const page of pages) {
    for (const lang of ['en','vi']) {
      const name = path(page,lang) + '.html'
      await mkdir(dirname(join(output,name)),{recursive:true})
      await emit(name,render(page,lang,hosted,sheet))
    }
  }
  return sheet
}
