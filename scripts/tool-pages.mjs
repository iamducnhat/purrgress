import { readFile, mkdir } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { icons } from 'lucide-react'
import { svgFile } from '../brand/purrgress/artwork.mjs'
import { PUBLIC_SITE, REPOSITORY_URL } from '../lib/public-links.ts'
import { structuredPage } from '../lib/page-meta.ts'
import { libraryOriginals, originals } from '../lib/originals.ts'
import { tools, starters } from './tool-copy.mjs'
import { topics } from './guide-content.mjs'

const samples = [
  'ListChecks',
  'ChartGantt',
  'ChartNoAxesColumn',
  'Grid2x2',
  'CalendarClock',
  'UsersRound',
  'MessagesSquare',
  'GraduationCap',
  'Presentation',
  'Braces',
  'BookImage',
  'Rocket',
  'NotebookText',
  'BookOpenCheck',
  'Mic',
  'ListTree',
  'Printer',
]
const index = {
  slug: 'tools',
  id: 'tools',
  section: 'index',
  en: [
    'Free project tools',
    'Start with a list, a date or a question about who has time. Try a tool with your own work, then keep the result as a Purrgress project. No account required.',
  ],
  vi: [
    'Công cụ quản lý dự án miễn phí',
    'Bạn có thể bắt đầu từ một danh sách, một ngày hẹn hay câu hỏi ai còn thời gian. Thử ngay với công việc của mình rồi lưu thành dự án Purrgress. Không cần tài khoản.',
  ],
}
export const catalogue = [
  ...tools.map(([id, guide, en, vi]) => ({ id, slug: 'tools/' + id, section: 'tools', guide, en, vi })),
  ...starters.map(([id, guide, en, vi]) => ({
    id,
    slug: 'templates/' + id,
    section: 'starter',
    guide,
    en,
    vi,
  })),
  ...originals.map((id) => {
    const names = (lang) => {
      const d = libraryOriginals(lang)[id]
      return [d.name + (lang === 'en' ? ' template' : ''), d.description]
    }
    return {
      id,
      slug: 'templates/' + id,
      section: 'hub',
      guide: 'workflow',
      en: names('en'),
      vi: names('vi'),
    }
  }),
]
const path = (page, lang) => (lang === 'vi' ? 'vi/' : '') + page.slug
const pages = [index, ...catalogue]
export const toolRoutes = pages.flatMap((p) => [path(p, 'en'), path(p, 'vi')])
export const toolLinks = pages
  .map(
    (p) =>
      '- [' +
      p.en[0] +
      '](' +
      PUBLIC_SITE +
      p.slug +
      ') · [' +
      p.vi[0] +
      '](' +
      PUBLIC_SITE +
      'vi/' +
      p.slug +
      ')',
  )
  .join('\n')
const esc = (s) =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
const arrow = '<span aria-hidden="true" class="arrow">→</span>'

function icon(page) {
  // Static Lucide marks match the editor. The index works without a runtime.
  const name = samples[catalogue.indexOf(page)]
  const glyph = icons[name]
  if (!glyph) throw Error('Missing icon ' + name)
  return (
    '<span class="tool-icon" aria-hidden="true">' +
    renderToStaticMarkup(createElement(glyph, { size: 23, strokeWidth: 1.75 })) +
    '</span>'
  )
}
function directory(lang) {
  const vi = lang === 'vi'
  return [
    ['tools', index[lang][0]],
    ['starter', vi ? 'Bắt đầu từ mẫu dự án' : 'Start with a project template'],
    ['hub', vi ? 'Từ thư viện mẫu' : 'From the Template Hub'],
  ].map(([section, name]) => {
    const entries = catalogue.filter((page) => page.section === section)
    const items = entries.map((p) => ({ name: p[lang][0], url: PUBLIC_SITE + path(p, lang) }))
    return { name, entries, items }
  })
}
function numbered(links) {
  return links.map(({ name, url }, i) => ({ label: i + 1 + '. ' + name, url }))
}
function textDirectory(groups) {
  return (
    groups
      .map(
        ({ name, items }) =>
          name +
          '\n' +
          numbered(items)
            .map(({ label, url }) => label + '\n' + url)
            .join('\n'),
      )
      .join('\n\n') + '\n'
  )
}
function shareDirectory(groups, t) {
  const label = t('Copy links', 'Sao chép liên kết')
  const rows = groups
    .map(
      ({ name, items }) =>
        '<section><div><h2>' +
        esc(name) +
        '</h2>' +
        '<button type="button" hidden aria-label="' +
        label +
        ' · ' +
        esc(name) +
        '">' +
        label +
        '</button></div><span role="status"></span>' +
        '<ol role="list">' +
        numbered(items)
          .map(
            ({ label, url }) =>
              '<li><span>' + esc(label) + '</span> <a href="' + esc(url) + '">' + esc(url) + '</a></li>',
          )
          .join('') +
        '</ol></section>',
    )
    .join('')
  return (
    '<details class="tool-directory"><summary>' +
    t('Share tools and templates', 'Chia sẻ công cụ và mẫu') +
    '</summary><div><a class="tool-text" href="./tools.txt">' +
    t('Open as plain text', 'Xem danh sách dạng văn bản') +
    ' (.txt)</a>' +
    rows +
    '</div></details>'
  )
}
function render(page, lang, { hosted, script, guideSheet, sheet, shareScript, groups }) {
  const vi = lang === 'vi',
    t = (a, b) => (vi ? b : a)
  const alternative = vi ? 'en' : 'vi'
  const slug = path(page, lang)
  const root = '../'.repeat(slug.split('/').length - 1) || './'
  const file = (p) => root + p + (hosted ? '' : '.html')
  const link = (p, l = lang) => file(path(p, l))
  const home = root + '?lang=' + lang
  const hub = hosted ? file('templates') + '?lang=' + lang : home
  const data = page[lang],
    name = esc(data[0]),
    intro = esc(data[1])
  const title = data[0] + ' · Purrgress'
  const url = PUBLIC_SITE + slug
  const main = page === index
  const original = page.section === 'hub'
  const interactive = !main && !original
  const kind = main ? 'collection' : page.section === 'tools' ? 'tool' : 'template'
  const graph = structuredPage({
    title,
    description: data[1],
    url,
    language: lang,
    kind,
    trail: data[0],
    lists: main ? groups : undefined,
    ...(!main ? { parent: [index[lang][0], PUBLIC_SITE + path(index, lang)] } : {}),
  })
  const header =
    '<header><a class="logo" aria-label="Purrgress" href="' +
    home +
    '">' +
    svgFile({}) +
    '</a><nav>' +
    '<a href="' +
    link({ slug: 'guides' }) +
    '">' +
    t('Guides', 'Hướng dẫn') +
    '</a>' +
    '<a href="' +
    link(page, alternative) +
    '" lang="' +
    alternative +
    '" hreflang="' +
    alternative +
    '">' +
    t('Tiếng Việt', 'English') +
    '</a></nav></header>'
  const goHub = hub + (hosted ? '' : '#templates')
  const cards = (items) =>
    '<ul class="tool-cards">' +
    items
      .map(
        (p) =>
          '<li><a href="' +
          link(p) +
          '">' +
          icon(p) +
          '<strong>' +
          esc(p[lang][0]) +
          '</strong>' +
          arrow +
          '<span class="blurb">' +
          esc(p[lang][1]) +
          '</span></a></li>',
      )
      .join('') +
    '</ul>'
  const headline = '<h1>' + name + '</h1><p class="lead">' + intro + '</p>'
  let content = ''
  if (main) {
    content =
      '<div class="tools-intro">' +
      headline +
      shareDirectory(groups, t) +
      '</div>' +
      cards(groups[0].entries) +
      '<section id="templates"><h2>' +
      esc(groups[1].name) +
      '</h2>' +
      cards(groups[1].entries) +
      '</section>' +
      '<section><h2>' +
      esc(groups[2].name) +
      '</h2>' +
      cards(groups[2].entries) +
      '<a class="more-tools" href="' +
      goHub +
      '">' +
      t('Browse the Template Hub', 'Mở thư viện mẫu') +
      ' ' +
      arrow +
      '</a></section>'
  } else {
    const back =
      '<a class="tool-back" href="' +
      link(index) +
      (kind === 'template' ? '#templates' : '') +
      '"><span aria-hidden="true">←</span> ' +
      index[lang][0] +
      '</a>'
    content = '<div class="tool-opening">' + back + headline + '</div>'
    if (original) {
      const doc = libraryOriginals(lang)[page.id]
      const project = doc.kind === 'project'
      const items = project
        ? doc.plan.tasks.map((task) => [task.title, task.definitionOfDone])
        : doc.procedure.workflow.nodes.map((task) => [task.title, task.instructions])
      const fill = (value) =>
        esc(
          value.replace(/\{\{\s*([\w.-]+)\s*\}\}/g, (_, id) => {
            const field = doc.fields.find((f) => f.key === id)
            return field?.default || field?.label || id
          }),
        )
      content +=
        '<div class="template-preview"><section><h2>' +
        t('What you can change', 'Thông tin bạn có thể đổi') +
        '</h2>' +
        '<ul>' +
        doc.fields
          .map(
            (field) =>
              '<li>' +
              esc(field.label) +
              (field.formula ? ' · ' + t('calculated', 'tự tính') : '') +
              '</li>',
          )
          .join('') +
        '</ul>' +
        '<p>' +
        t('By Purrgress', 'Tác giả · Purrgress') +
        '</p><a class="go" href="' +
        hub +
        '#template=' +
        page.id +
        '">' +
        t('Customize this template', 'Tùy chỉnh mẫu') +
        arrow +
        '</a></section>' +
        '<section><h2>' +
        t('Inside the template', 'Các bước trong mẫu') +
        '</h2><ol>' +
        items
          .map(
            ([title, detail]) =>
              '<li><strong>' +
              fill(title) +
              '</strong>' +
              (title !== detail ? '<p>' + fill(detail) + '</p>' : '') +
              '</li>',
          )
          .join('') +
        '</ol></section></div>'
    } else {
      const article = topics.find((p) => p.id === page.guide)
      content +=
        '<div id="tool" data-id="' +
        page.id +
        '" data-root="' +
        root +
        '"><div class="tool-fallback">' +
        '<p>' +
        t(
          'The interactive editor needs JavaScript. You can still read the guide below.',
          'Bật JavaScript để dùng công cụ. Bạn vẫn có thể đọc phần hướng dẫn bên dưới.',
        ) +
        '</p></div></div>' +
        '<section class="explain"><div><h2>' +
        esc(data[2]) +
        '</h2><p>' +
        esc(data[3]) +
        '</p></div><div><h2>' +
        esc(data[4]) +
        '</h2><p>' +
        esc(data[5]) +
        '</p></div></section>' +
        '<a class="more-tools" href="' +
        link(article) +
        '">' +
        esc(article[lang].title) +
        ' ' +
        arrow +
        '</a>'
    }
    const related =
      page.section === 'tools'
        ? ['markdown-to-project', 'workload-calculator', 'deadline-simulator', 'gantt-chart-maker']
        : ['final-exam-study-plan', 'group-assignment', 'software-development', 'release-check']
    content +=
      '<section class="related"><h2>' +
      t('Try next', 'Thử tiếp') +
      '</h2>' +
      cards(
        related
          .filter((id) => id !== page.id)
          .slice(0, 3)
          .map((id) => catalogue.find((p) => p.id === id)),
      ) +
      '</section>'
  }
  return [
    '<!doctype html><html lang="' + lang + '"><head>',
    '<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">',
    '<meta name="referrer" content="no-referrer">',
    "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self'; font-src 'self'; base-uri 'none'; form-action 'none'\">",
    '<title>' + esc(title) + '</title><meta name="description" content="' + intro + '">',
    '<link rel="canonical" href="' + url + '">',
    ...['en', 'vi', 'x-default'].map(
      (l) => '<link rel="alternate" hreflang="' + l + '" href="' + PUBLIC_SITE + path(page, l) + '">',
    ),
    '<meta property="og:type" content="website"><meta property="og:site_name" content="Purrgress">',
    '<meta property="og:url" content="' +
      url +
      '"><meta property="og:title" content="' +
      esc(title) +
      '">',
    '<meta property="og:description" content="' +
      intro +
      '"><meta property="og:image" content="' +
      PUBLIC_SITE +
      'purrgress-share.jpg">',
    '<meta name="twitter:card" content="summary_large_image"><link rel="icon" href="' +
      root +
      'icon.svg">',
    '<link rel="stylesheet" href="' +
      root +
      guideSheet +
      '"><link rel="stylesheet" href="' +
      root +
      sheet +
      '">',
    '<script type="application/ld+json">' + graph + '</script>',
    ...(main
      ? [
          '<link rel="alternate" type="text/plain" href="./tools.txt">',
          '<script defer src="' + root + shareScript + '"></script>',
        ]
      : []),
    interactive ? '<script type="module" src="' + root + script + '"></script>' : '',
    '</head><body class="tool-page">',
    header,
    '<main>' + content + '</main>',
    '<footer><a href="' +
      home +
      '">' +
      t('Open Purrgress', 'Mở Purrgress') +
      ' ' +
      arrow +
      '</a><a href="' +
      goHub +
      '">' +
      t('Templates', 'Thư viện mẫu') +
      '</a><a href="' +
      REPOSITORY_URL +
      '">GitHub</a></footer>',
    '</body></html>',
    '',
  ].join('\n')
}
export async function buildTools(options) {
  const css = [
    await readFile('web/tools.css', 'utf8'),
    await readFile('app/pickers.css', 'utf8'),
    await readFile('app/list-links.css', 'utf8'),
  ].join('\n')
  const sheet = 'tools-' + options.digest(css) + '.css'
  await options.emit(sheet, css)
  const js = await readFile('web/tool-links.js', 'utf8')
  const shareScript = 'tool-links-' + options.digest(js) + '.js'
  await options.emit(shareScript, js)
  for (const lang of ['en', 'vi']) {
    const groups = directory(lang)
    for (const page of pages) {
      const name = path(page, lang) + '.html'
      await mkdir(dirname(join(options.output, name)), { recursive: true })
      await options.emit(name, render(page, lang, { ...options, sheet, shareScript, groups }))
    }
    await options.emit(path(index, lang) + '.txt', textDirectory(groups))
  }
}
