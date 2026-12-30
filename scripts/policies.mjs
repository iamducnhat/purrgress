import { readFile, mkdir } from 'node:fs/promises'
import { homeHash } from './canonical-home.mjs'
import { svgFile } from '../brand/purrgress/artwork.mjs'
import { policyHref } from '../lib/policy.ts'
import { tabHref } from '../lib/browser-storage.ts'
import vi from '../web/policies/vi.mjs'
import en from '../web/policies/en.mjs'
const escape = (s) =>
  s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
const pages = ['terms', 'privacy', 'security', 'refunds', 'help']
export const policies = pages.flatMap((page) =>
  ['en', 'vi'].map((lang) => policyHref(page, lang).slice(1)),
)
const root = 'https://www.purrgress.app'
function paragraph(text, lang) {
  return escape(text).replace(
    /\[([^\]]+)\]\((https:\/\/[-a-z./]+|\/[a-zA-Z.]+(?:\?topic=[a-z]+)?)\)/gi,
    (_, label, path) => {
      const [base, ...rest] = path.split('?')
      const href = pages.includes(base.slice(1))
        ? [policyHref(base.slice(1), lang), ...rest].join('?')
        : path
      return '<a href="' + href + '" rel="noreferrer">' + label + '</a>'
    },
  )
}
// Keep the reading pages script-free. A temporary guest following Help
// from a policy must never load the regular tab's support identity. Only
// local navigation changes. Canonical links and external contacts stay public.
function forTemporaryTab(html, lang) {
  return html
    .replace('<head>', '<head><meta name="robots" content="noindex,nofollow">')
    .replace(/(<a\b[^>]*\bhref=")(\/[^"]*)"/g, (match, prefix, raw) => {
      const [path, query] = raw.split('?')
      if (path === '/') {
        const home = query ? raw : '/?lang=' + lang
        return prefix + escape(tabHref(home, true)) + '"'
      }
      if (!policies.includes(path.slice(1))) return match
      return prefix + path + '-tab' + (query ? '?' + query : '') + '"'
    })
}
export async function buildPolicies(emit, out, digest, help, accounts) {
  const sheet = [await readFile('web/policies/style.css', 'utf8'), await readFile('app/pickers.css', 'utf8')].join('\n')
  const css = 'policy-' + digest(sheet) + '.css'
  const logo = svgFile({ theme: 'calico-cat', format: 'logo' })
  const mark = 'wordmark-' + digest(logo) + '.svg'
  await emit(css, sheet)
  await emit(mark, logo)
  for (const [lang, dict] of [
    ['en', en],
    ['vi', vi],
  ]) {
    const link = (page) => policyHref(page, lang)
    const other = lang === 'vi' ? 'en' : 'vi'
    for (const page of pages) {
      const { title, intro, sections } = dict[page]
      const doc =
        '<!doctype html>\n<html lang="' +
        lang +
        '"><head>' +
        '<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
        '<meta name="referrer" content="no-referrer"><title>' +
        escape(title) +
        ' · Purrgress</title>' +
        '<meta name="description" content="' +
        escape(intro) +
        '">' +
        '<link rel="icon" href="/icon.svg"><link rel="stylesheet" href="/' +
        css +
        '">' +
        '<link rel="canonical" href="' +
        root +
        link(page) +
        '">' +
        ['en', 'vi','x-default']
          .map(
            (l) =>
              '<link rel="alternate" hreflang="' +
              l +
              '" href="' +
              root +
              policyHref(page, l) +
              '">',
          )
          .join('') +
        '</head><body id="top"><header><div class="shell"><a href="/" class="logo"><img alt="Purrgress" src="/' +
        mark +
        '"></a>' +
        '<div class="actions"><a href="/?lang=' +
        lang +
        '">' +
        dict.home +
        '</a><a lang="' +
        other +
        '" href="' +
        policyHref(page, other) +
        '">' +
        dict.language +
        '</a></div></div></header>' +
        '<div class="shell"><nav aria-label="' +
        dict.nav +
        '">' +
        pages
          .map(
            (p) =>
              '<a href="' +
              link(p) +
              '"' +
              (page === p ? ' aria-current="page"' : '') +
              '>' +
              dict[p].title +
              '</a>',
          )
          .join('') +
        '</nav>' +
        '<main' +
        (!sections ? ' class="support"' : '') +
        '><article><h1>' +
        title +
        '</h1>' +
        '<p class="intro">' +
        intro +
        '</p>' +
        (sections
          ? '<p class="stamp">' +
            (dict[page].updated ?? dict.updated) +
            '</p>' +
            sections
              .map(
                ([head, ...content], i) =>
                  '<section id="section-' +
                  (i + 1) +
                  '"><h2>' +
                  head +
                  '</h2>' +
                  content.map((p) => '<p>' + paragraph(p, lang) + '</p>').join('') +
                  '</section>',
              )
              .join('')
          : '<div id="help"><noscript>' +
            (lang === 'vi'
              ? 'Bật JavaScript để gửi yêu cầu. Bạn cũng có thể báo lỗi bảo mật riêng qua GitHub.'
              : 'Enable JavaScript to send a request. You can also report security issues privately on GitHub.') +
            ' <a href="https://github.com/iamducnhat/purrgress/security/advisories/new">GitHub</a></noscript></div><script type="module" src="/' +
            help +
            '"></script>') +
        '</article>' +
        (sections
          ? '<aside><h2>' +
            dict.contents +
            '</h2>' +
            sections
              .map(([head], i) => '<a href="#section-' + (i + 1) + '">' + head + '</a>')
              .join('') +
            '</aside>'
          : '') +
        '</main><footer><span>' +
        dict.operator +
        '</span><a href="#top">' +
        dict.top +
        ' ↑</a></footer></div></body></html>\n'
      if (/\]\(https?:|\]\(\//.test(doc)) throw Error('Unresolved link in ' + page)
      await emit(link(page).slice(1) + '.html', doc)
      await emit(policyHref(page, lang, true).slice(1) + '.html', forTemporaryTab(doc, lang))
    }
  }
  await mkdir(out + '/.well-known', { recursive: true })
  await emit(
    '.well-known/security.txt',
    [
      'Contact: https://github.com/iamducnhat/purrgress/security/advisories/new',
      'Contact: https://www.purrgress.app/help?topic=report',
      'Expires: 2027-11-30T23:59:59Z',
      'Preferred-Languages: en, vi',
      'Canonical: https://www.purrgress.app/.well-known/security.txt',
      'Policy: https://www.purrgress.app/security',
      '',
    ].join('\n'),
  )
  const rules = await readFile('hosted/headers.txt', 'utf8')
  const csp =
    "default-src 'none'; base-uri 'none'; frame-ancestors 'none'; object-src 'none'; script-src 'self' " + homeHash + "; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self'; worker-src 'self' blob:; connect-src 'self' blob:" +
    (accounts ? ' ' + accounts : '') +
    "; form-action 'none'"
  await emit('_headers', rules.replace('/*\n', '/*\n  Content-Security-Policy: ' + csp + '\n'))
}
