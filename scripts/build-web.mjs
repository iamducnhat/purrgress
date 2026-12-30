import { build } from 'esbuild'
import { createHash } from 'node:crypto'
import { readFile, writeFile, mkdir, cp, rm } from 'node:fs/promises'
import { resolve, basename } from 'node:path'
import postcss from 'postcss'
import tailwind from '@tailwindcss/postcss'
import { buildGuides, guideRoutes, imageSitemap } from './guide-pages.mjs'
import { canonicalHome, homeHash } from './canonical-home.mjs'
import { svgFile } from '../brand/purrgress/artwork.mjs'
import { pageMeta, structuredPage } from '../lib/page-meta.ts'
import { buildTools, toolRoutes } from './tool-pages.mjs'
import { includeIndexKey } from './indexnow.mjs'
import { PUBLIC_SITE } from '../lib/public-links.ts'
import { humans } from './field-guide.mjs'
import { publicGuide, summary, guideText } from './public-guide.mjs'
import {buildPolicies,policies} from './policies.mjs'
import { LANGUAGES } from '../lib/languages.ts'
import sharp from 'sharp'
import { DEFAULT_THEME, THEMES, menuPortrait } from '../lib/themes.ts'
import { themeBootScript } from '../lib/theme-settings.ts'

const hosted = process.argv.includes('--hosted')
// Only the official GitHub Pages mirror points its app shell at our domain.
// A standalone checkout, a fork or a local preview keeps its own homepage.
const mirror = !hosted && process.env.GITHUB_ACTIONS === 'true' &&
  process.env.GITHUB_REPOSITORY === 'iamducnhat/purrgress'
const output = hosted ? 'dist/hosted' : 'out'
const read = (file) => readFile(file, 'utf8')
// Both values are public client settings. Accept only a project URL and a
// publishable key. Never load .env or server credentials into a release.
let identity = {}
if (hosted) {
  if (process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) {
    identity = {
      url: process.env.NEXT_PUBLIC_SUPABASE_URL,
      key: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    }
  } else {
    try {
      identity = JSON.parse(await read('hosted/identity.local.json'))
    } catch (error) {
      if (error.code !== 'ENOENT') throw error
    }
  }
}
const accounts = hosted && Object.keys(identity).length > 0
if (
  accounts &&
  (!/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(identity.url) ||
    !/^sb_publishable_[A-Za-z0-9_-]{24,90}$/.test(identity.key))
) {
  throw new Error('Hosted accounts need a valid Supabase project URL and publishable key')
}
const emit = (file, data) => writeFile(output + '/' + file, data)
const digest = (data) => createHash('sha256').update(data).digest('hex').slice(0, 14)

// Only these entry points feed the public site. No .env loading, route handlers,
// hosted model, session client, or development server is needed to run it.
await rm(output, { force: true, recursive: true })
await mkdir(output, { recursive: true })
const browserBuild = {
  entryPoints: ['web/entry.tsx', 'web/tour.tsx',...(hosted?['web/report.tsx','web/help.tsx']:[])],
  outdir: output,
  entryNames: 'purrgress-[hash]',
  chunkNames: '[name]-[hash]',
  bundle: true,
  splitting: true,
  platform: 'browser',
  format: 'esm',
  target: ['es2022', 'safari17.4'],
  jsx: 'automatic',
  charset: 'utf8',
  minify: true,
  metafile: true,
  legalComments: 'eof',
  define: {
    'process.env.NODE_ENV': '"production"',
    'process.env.NEXT_PUBLIC_PURRGRESS_STATIC': '"1"',
    'process.env.NEXT_PUBLIC_PURRGRESS_HOSTED': hosted ? '"1"' : 'undefined',
    'process.env.NEXT_PUBLIC_SUPABASE_URL': accounts ? JSON.stringify(identity.url) : 'undefined',
    'process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY': accounts
      ? JSON.stringify(identity.key)
      : 'undefined',
    'process.env.NEXT_PUBLIC_TRACKER_SANDBOX': 'undefined',
  },
  loader: { '.txt': 'text' },
}
// Only the English and Vietnamese editors use this entrypoint. Vietnamese
// strings are the source keys. Avoid loading six unrelated app dictionaries
// and the account client when somebody just wants to convert a checklist.
const [result, utilities] = await Promise.all([
  build(browserBuild),
  build({
    ...browserBuild,
    entryPoints: ['web/tools.tsx'],
    splitting: false,
    plugins: [{
      name: 'public-tool-locales',
      setup(ctx) {
        ctx.onResolve({ filter: /^\.\/locales\/[^/]+\.json$/ }, ({ importer }) =>
          importer === resolve('lib/i18n.ts') ? { path: resolve('lib/locales/en.json') } : null
        )
      },
    }],
  }),
])
if (Object.keys(utilities.metafile.inputs).some(name =>
  name.startsWith('node_modules/@supabase/') ||
  (name.startsWith('lib/locales/') && name !== 'lib/locales/en.json')
)) throw new Error('Unexpected tool dependency')
const files = Object.entries({ ...result.metafile.outputs, ...utilities.metafile.outputs })
const entry = (path) => files.find(([, item]) => item.entryPoint === path)
const app = basename(entry('web/entry.tsx')[0])
const [tour] = entry('web/tour.tsx')
for (const [file, item] of files) {
  if (
    Object.keys(item.inputs).some(
      (input) =>
        input.startsWith('app/api/') || (!accounts && input.startsWith('node_modules/@supabase/')),
    )
  ) {
    throw new Error('Unexpected server or account module in ' + file)
  }
}

// Use the layout's real cascade. Explicit Tailwind sources keep guides, tests
// and untracked developer notes out of the stylesheet.
const paths = [...(await read('app/layout.tsx')).matchAll(/^import ['"](.+?\.css)['"]/gm)]
const sheets = await Promise.all(paths.map(([, file]) => read(resolve('app', file))))
sheets.push(await read('web/public-guide.css'))
if (hosted) sheets.push(await read('web/hosted.css'))
const styles = sheets
  .join('\n')
  .replaceAll('url(/fonts/', 'url(./fonts/')
  .replaceAll('url(/pearl.svg)', 'url(./pearl.svg)')
  .replace(
    '@import "tailwindcss";',
    '@import "tailwindcss" source(none);\n@source "../components";\n@source "./*.tsx";',
  )
const { css } = await postcss([tailwind({ optimize: { minify: true } })]).process(styles, {
  from: resolve('app/combined.css'),
})
const sheet = 'purrgress-' + digest(css) + '.css'
const boot = 'color-' + digest(themeBootScript) + '.js'
await emit(boot, themeBootScript)
await emit(sheet, css)
// Never copy a whole public directory. Local extras or a retired portrait must
// not hitch a ride in the release bundle.
const fonts = new Set([...styles.matchAll(/url\(\.\/fonts\/([-\w~.]+\.woff2)\)/g)].map((m) => m[1]))
const licenses = ['inter', 'jetbrainsmono', 'spacemono', 'rethink-sans-vn']
await mkdir(output + '/fonts/licenses', { recursive: true })
await mkdir(output + '/theme-cats/menu', { recursive: true })
await cp('public/pearl.svg', output + '/pearl.svg')
for (const name of fonts) await cp('public/fonts/' + name, output + '/fonts/' + name)
for (const name of licenses) {
  const path = '/fonts/licenses/' + name + '.txt'
  await cp('public' + path, output + path)
}
for (const { avatarSrc, id } of THEMES) {
  if (!/^\/theme-cats\/[a-z_]+\.webp$/.test(avatarSrc)) throw Error('Bad portrait path')
  await cp('public' + avatarSrc, output + avatarSrc)
  // The tour displays portraits at up to 104px. Keep them sharp at 2x density.
  await sharp('public' + avatarSrc)
    .resize(224, 224, { fit: 'contain', background: '#00000000' })
    .webp({ quality: 88 })
    .toFile(output + menuPortrait(id))
}
for (const name of ['invitation.jpg', 'notifications.jpg']) {
  await cp('docs/assets/' + name, output + '/' + name)
}
await cp('app/icon.svg', output + '/icon.svg')
await cp('node_modules/pdfjs-dist/build/pdf.worker.min.mjs', output + '/pdf.worker.min.mjs')
if (!hosted) await emit('.nojekyll', '')
else {
  await includeIndexKey(emit)
  await buildPolicies(emit,output,digest,basename(entry('web/help.tsx')[0]),accounts?identity.url:'')
  await emit(
    'robots.txt',
    'User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: https://www.purrgress.app/sitemap.xml\n',
  )
  await emit(
    'sitemap.xml',
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n' +
      ['', 'pricing', 'templates', ...guideRoutes, ...toolRoutes, ...policies]
        .map((page) => '<url><loc>' + PUBLIC_SITE + page + '</loc>' + imageSitemap(page) + '</url>')
        .join('\n') +
      '\n</urlset>\n',
  )
}
await emit('LICENSE.txt', await read('LICENSE'))
// Keep license texts with the client that actually ships. Include code-split
// modules such as the optional account SDK, along with the separate PDF worker and CSS.
const libraries = new Set([
  'react',
  'react-dom',
  'scheduler',
  'lucide-react',
  'pdfjs-dist',
  'tailwindcss',
])
for (const [, item] of files) {
  for (const [input, source] of Object.entries(item.inputs)) {
    if (!source.bytesInOutput) continue
    const name = input.match(/(?:^|\/)node_modules\/((?:@[\w.-]+\/)?[\w.-]+)\//)?.[1]
    if (name) libraries.add(name)
  }
}
const notices = await Promise.all(
  [...libraries].sort().map(async (name) => {
    const texts =
      name === 'tslib'
        ? ['LICENSE.txt', 'CopyrightNotice.txt']
        : name === '@supabase/phoenix'
          ? ['LICENSE.md']
          : ['LICENSE']
    const licenses = await Promise.all(
      texts.map((file) => read('node_modules/' + name + '/' + file)),
    )
    return [name, ...licenses.map((text) => text.trim())].join('\n\n')
  }),
)
await emit(
  'NOTICE.txt',
  [
    (await read('NOTICE')).trim(),
    'Font licenses are in fonts/licenses/',
    'The six cat portraits were generated for Purrgress with OpenAI ImageGen. Prompts and font sources are in the source package (THIRD_PARTY.md).',
    ...notices,
  ].join('\n\n---\n\n'),
)
// Publish only the empty planning templates and synthetic public examples.
const example = await read('contracts/examples/solo.json')
for (const lang of LANGUAGES) {
  const suffix = lang === 'vi' ? '' : '.' + lang
  await emit(
    'plan.' + lang + '.txt',
    (hosted ? '\ufeff' : '') + (await read('docs/ai/EXTERNAL-PROMPT' + suffix + '.txt')),
  )
}
for (const schema of ['project-plan.v1.schema.json', 'project-plan.v1.1.schema.json']) {
  await cp('contracts/' + schema, output + '/' + schema)
}
await cp('contracts/examples/tracking.json', output + '/tracking.json')
// This is a public example from the README, never a capture of a user's board.
const board = await sharp('docs/assets/day.jpg').resize({ width: 1080 }).png().toBuffer()
const preview = await sharp(board).resize(1080, 437, { position: 'top' }).png().toBuffer()
const logo = await sharp(Buffer.from(svgFile({}))).resize(478).png().toBuffer()
await sharp({ create: { width: 1200, height: 630, channels: 3, background: '#fcf7ee' } })
  .composite([{ input: logo, top: 40, left: 361 }, { input: preview, top: 176, left: 60 }])
  .jpeg({ quality: 89 }).toFile(output + '/purrgress-share.jpg')
const guideSheet = await buildGuides({ hosted, emit, output, digest })
await buildTools({ hosted, emit, output, digest, guideSheet, script: basename(entry('web/tools.tsx')[0]) })
await emit('llms.txt', guideText(example, hosted))
await emit('humans.txt', humans)

function page(title, script, guide = false, templates = false, report=false, section='') {
  const home = hosted && !guide && !report && !templates && !section
  const route = templates ? 'templates' : section === 'pricing' ? 'pricing' : 'home'
  const meta = pageMeta(route, 'en')
  const pageTitle = guide || report || section === 'projects' ? title : meta.title
  const canonical = meta.url
  const description = report || section === 'projects' ? summary : meta.description
  return [
    '<!doctype html>',
    '<html lang="en" data-theme="' +
      DEFAULT_THEME +
      '" data-scheme="light"' +
      (guide ? ' data-page="tour"' : '') +
      '>',
    '<head>',
    '  <meta charset="utf-8">',
    '  <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">',
    '  <meta name="referrer" content="no-referrer">',
    "  <meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; script-src 'self'" + (home ? ' ' + homeHash : '') + "; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self'; worker-src 'self' blob:; connect-src 'self' blob:" +
      (accounts ? ' ' + identity.url : '') +
      "; base-uri 'none'; object-src 'none'; form-action 'none'\">",
    ...(hosted && !report && !guide ? ['  <meta name="purrgress-hosted" content="1">'] : []),
    ...(hosted && !report && !guide && section !== 'projects' ? [
      '  <script type="application/ld+json" data-page-graph>' + structuredPage({ ...meta, language: 'en',
        kind: home ? 'home' : templates ? 'collection' : 'page' }) + '</script>',
    ] : []),
    ...(report || section === 'projects' ? ['  <meta name="robots" content="noindex,nofollow,noarchive">'] : []),
    ...(mirror && !guide ? ['  <meta name="purrgress-mirror" content="1">'] : []),
    ...((hosted||mirror)&&!report&&section!=='projects'
      ? [
          '  <link rel="canonical" href="' + canonical + '">',
          '  <meta property="og:url" content="' + canonical + '">',
          '  <meta property="og:type" content="website">',
          '  <meta property="og:site_name" content="Purrgress">',
          '  <meta property="og:title" content="' + pageTitle + '">',
          '  <meta property="og:description" content="' + description + '">',
          '  <meta property="og:image" content="' + PUBLIC_SITE + 'purrgress-share.jpg">',
          '  <meta property="og:image:alt" content="Purrgress and its sample photo book project">',
          '  <meta name="twitter:card" content="summary_large_image">',
        ]
      : []),
    ...(!report && !section && !templates ? [
      '  <link rel="alternate" type="text/plain" title="Purrgress feature guide" href="./llms.txt">',
      '  <link rel="author" type="text/plain" href="./humans.txt">',
    ] : []),
    '  <title>' + pageTitle + '</title>',
    '  <meta name="description" content="' + description + '">',
    '  <link rel="icon" href="./icon.svg" type="image/svg+xml">',
    ...(home ? ['  <script>' + canonicalHome + '</script>'] : []),
    '  <script src="./' + boot + '"></script>',
    '  <link rel="stylesheet" href="./' + sheet + '">',
    ...(guide
      ? THEMES.map(({ id }) => '  <link rel="preload" as="image" href=".' + menuPortrait(id) + '">')
      : []),
    '  <script type="module" src="./' + script + '"></script>',
    '</head>',
    '<body><div id="purrgress">',
    section==='pricing'
      ? '<main><h1>Purrgress pricing</h1><p>You can keep projects in your browser for free. Account plans count active projects and distinct members, including you. Free and Pro each allow 4 people in total. Team allows 12.</p><ul><li>Free · $0 · 3 projects · up to 4 people in one project, 2 in each of the others · 1 report link per project</li><li>Pro · $4 USD per month · 15 projects · 4 members</li><li>Team · $10 USD per month · 40 projects · 12 members</li></ul><p>Full and redacted reports are free on all plans. Pro and Team include up to 10 active report links per project. Paid plans renew monthly until canceled. Open this page with JavaScript to manage a subscription.</p><a href="./">Purrgress</a></main>'
      : section==='projects'
      ? '<main><h1>Your projects</h1><p>Enable JavaScript to open projects in this browser.</p><a href="./">Purrgress</a></main>'
      : report?'<main><h1>Purrgress</h1><noscript>Enable JavaScript to load this report.</noscript></main>':templates
      ? '<main><h1>Purrgress Template Hub</h1><p>Find a project plan or attach a workflow to one task. Fill in the variables and check the preview. You can use the copy in this browser without an account.</p><p>Publish your own templates, send someone a private link, or review a template you have used.</p><a href="./tools#templates">Try a project template</a> · <a href="./projects">Projects</a> · <a href="./#tour">Explore Purrgress</a></main>'
      : publicGuide(guide, example, hosted),
    '</div></body>',
    '</html>',
    '',
  ].join('\n')
}
await emit('index.html', page('Purrgress', app))
await emit('pricing.html', page('Purrgress · Pricing', app, false, false, false, 'pricing'))
await emit('projects.html', page('Purrgress · Your projects', app, false, false, false, 'projects'))
if(hosted)await emit('report.html',page('Purrgress · Project report',basename(entry('web/report.tsx')[0]),false,false,true))
if (hosted) await emit('templates.html', page('Purrgress · Template Hub', app, false, true))
await cp('contracts/project-plan.v1.2.schema.json', output + '/project-plan.v1.2.schema.json')
await cp('contracts/project-plan.v1.3.schema.json', output + '/project-plan.v1.3.schema.json')
await cp('contracts/project-plan.v1.4.schema.json', output + '/project-plan.v1.4.schema.json')
await cp('contracts/examples/decisions.json', output + '/decisions.json')
await cp('contracts/template.v1.1.schema.json', output + '/template.v1.1.schema.json')
await cp('contracts/template.v1.schema.json', output + '/template.v1.schema.json')
await cp('contracts/changes.v1.schema.json', output + '/changes.v1.schema.json')
await cp('contracts/examples/workflow.json', output + '/workflow.json')
await cp('docs/examples/ra-mat-ban-cap-nhat.vi.json', output + '/ra-mat-ban-cap-nhat.vi.json')
await emit('tour.html', page('Purrgress · Product tour', basename(tour), true))
console.log('Built the browser app in ' + output + '/ · ' + app + ' · ' + sheet)
