import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs'
import { join } from 'node:path'
import postcss from 'postcss'
import sharp from 'sharp'

const read = (p) => readFileSync(join('out', p), 'utf8')
const files = readdirSync('out', { recursive: true, encoding: 'utf8' })
const entries = files.filter(f => f.endsWith('.js'))
const html = read('index.html')
const repository = 'https://github.com/iamducnhat/purrgress'

test('public entry pages start in Calico before any scripts run', () => {
  for (const name of ['index', 'projects', 'pricing', 'tour']) {
    assert.match(read(name + '.html'), /<html [^>]*data-theme="calico-cat" data-scheme="light"/, name)
  }
})

test('the built stylesheet keeps a standard backdrop filter for sheet edges', () => {
  const sheet = postcss.parse(read(html.match(/href="([^"]+\.css)"/)[1]))
  const fallbacks = []
  sheet.walkDecls('-webkit-backdrop-filter', decl => {
    const standard = decl.parent.nodes.find(d => d.prop === 'backdrop-filter')
    assert.equal(standard?.value, decl.value, decl.parent.selector)
    fallbacks.push(decl.parent.selector)
  })
  assert.ok(fallbacks.includes('.board-dialog-layer .task-editor-backdrop'))
})

test('the navbar leaves the page pattern visible immediately below it', () => {
  const sheet = read(html.match(/href="([^"]+\.css)"/)[1])
  const patterns = new Map()
  postcss.parse(sheet).walkRules(/\bbody$/, rule => {
    rule.walkDecls(/^background(-image)?$/, decl => {
      if (decl.value.includes('var(--app-grid)')) patterns.set(rule.selector, postcss.list.comma(decl.value))
    })
  })
  assert.ok(patterns.has('body'))
  for (const [selector, layers] of patterns) {
    // A fixed-height fill above the pattern used to hide the first several rows.
    assert.ok(layers[0].includes('var(--app-grid)'), selector)
  }
})

test('a single-select reserves space for its arrow across themes and keeps native forced colors', () => {
  const sheet = postcss.parse(read(html.match(/href="([^"]+\.css)"/)[1]))
  const arrows = []
  sheet.walkDecls('background-image', decl => {
    if (decl.value.includes('var(--pg-picker-arrow)')) arrows.push(decl.parent)
  })
  assert.equal(arrows.length, 1)
  const [rule] = arrows
  assert.match(rule.selector, /select:not\(/)
  for (const exempt of ['[multiple]', '[size]', '.pg-language', '.pg-sort', '.pg-ov-select', '.pt-select-period', '.pt-status-select'])
    assert.ok(rule.selector.includes(exempt), exempt)
  assert.match(rule.parent.params, /not .*forced-colors:\s*active/)
  const css = Object.fromEntries(rule.nodes.map(d => [d.prop, d]))
  const inset = Number.parseFloat(css['background-position'].value.match(/right\s+([\d.]+)px/)?.[1])
  const icon = Number.parseFloat(css['background-size'].value)
  const reserved = Number.parseFloat(css['padding-inline-end'].value)
  assert.equal(css.appearance.value, 'none')
  assert.ok(inset >= 8 && icon >= 12 && reserved >= inset + icon + 6)
  // Focus and hover rules in older themes reset the entire background.
  for (const key of ['background-image', 'background-position', 'background-size', 'padding-inline-end'])
    assert.ok(css[key].important, key)
})

test('no mobile account or theme rule squeezes the visible theme arrow against its edge', () => {
  const sheet = postcss.parse(read(html.match(/href="([^"]+\.css)"/)[1]))
  let compact = false
  sheet.walkRules(/\.choose-theme$/, rule => {
    const media = rule.parent.params ?? ''
    // The compact Home button shows only the cat. There is no arrow to pad.
    if (rule.selector.includes('data-stage=home') && media.includes('420px')) return
    rule.walkDecls(/^padding(?:-right|-inline(?:-end)?)?$/, decl => {
      const values = postcss.list.space(decl.value)
      const end = values[1] ?? values[0]
      assert.ok(end.endsWith('px') && Number.parseFloat(end) >= 8, rule.selector + ' ' + decl.value)
      if (media.includes('max-width')) compact = true
    })
  })
  assert.ok(compact)
})

test('plan columns share rows and remain full width at every breakpoint', () => {
  const sheet = postcss.parse(read(html.match(/href="([^"]+\.css)"/)[1]))
  const found = new Set()
  sheet.walkRules(rule=>{
    if(!rule.selector.includes('.pg-compare'))return
    rule.walkDecls(decl=>{
      if(rule.selector==='.pg-compare') found.add(decl.prop+'='+decl.value)
      if(/\b(?:td|th|tr)\b/.test(rule.selector))assert.notEqual(decl.prop,'display',rule.selector)
    })
  })
  assert.ok(found.has('table-layout=fixed'))
  assert.ok(found.has('width=100%'))
})

test('the public home links to the repository with and without JavaScript', () => {
  assert.equal(html.split(`href="${repository}"`).length - 1, 1)
  assert.ok(html.includes(`<a href="${repository}" target="_blank" rel="noopener noreferrer">`))
  const script = html.match(/<script type="module" src="([^"]+)"/)[1]
  // Code splitting can place a shared constant in an imported module.
  const imports = [...read(script).matchAll(/from\s*["']\.\/([^"']+\.js)["']/g)].map(m => m[1])
  assert.ok([script, ...imports].some(path => read(path).includes(repository)))
  assert.ok(read('llms.txt').includes(`[Purrgress on GitHub](${repository})`))
  assert.ok(!read('tour.html').includes(repository))
})

const publicShell = (page, path = '') => {
  const official = process.env.GITHUB_ACTIONS === 'true' && process.env.GITHUB_REPOSITORY === 'iamducnhat/purrgress'
  const canonical = '<link rel="canonical" href="https://www.purrgress.app/' + path + '">'
  const links = [...page.matchAll(/<link rel="canonical"[^>]*>/g)].map(m => m[0])
  assert.deepEqual(links, official ? [canonical] : [])
  // The canonical identifies the publisher. All render dependencies still
  // have to resolve from the current archive or Pages repository prefix.
  return page.replace(canonical, '')
}

test('both root and project subpaths load relative resources including fonts', () => {
  publicShell(read('pricing.html'), 'pricing')
  assert.doesNotMatch(read('projects.html'), /rel="canonical"/)
  const local = publicShell(html).replace(`<a href="${repository}"`, '<a')
  const refs = [...local.matchAll(/(?:src|href)="([^"]+)"/g)].map(m => m[1])
  assert.ok(refs.length >= 4)
  const sheet = read(refs.find(ref => ref.endsWith('.css')))
  for (const m of sheet.matchAll(/url\((?:"([^"]+)"|'([^']+)'|([^)]*))\)/g)) {
    const address = m[1] ?? m[2] ?? m[3]
    if (!address.startsWith('data:')) refs.push(address)
  }
  assert.ok(refs.filter(ref => ref.endsWith('.woff2')).length >= 7)
  for (const prefix of ['/', '/purrgress/', '/team/board/']) {
    for (const ref of refs) {
      const url = new URL(ref, 'https://example.org' + prefix)
      assert.equal(url.origin, 'https://example.org')
      assert.ok(url.pathname.startsWith(prefix), ref)
      assert.ok(existsSync(join('out', url.pathname.slice(prefix.length))), ref)
    }
  }
})

test('home and tour load their palette before rendering and share the local pearl artwork', () => {
  const files = [html, read('tour.html')]
  const boot = files.map(page => page.match(/<script[^>]+src="\.\/(color-[a-z0-9]+\.js)"/)?.[1])
  assert.ok(boot[0])
  assert.equal(boot[0], boot[1])
  assert.match(read(boot[0]), /dataset\.scheme/)
  for (const page of files) {
    assert.ok(page.indexOf(boot[0]) < page.indexOf('<body'))
    const sheet = read(page.match(/href="([^"]+\.css)"/)[1])
    assert.match(sheet, /\.\/pearl\.svg/)
  }
  assert.deepEqual(readFileSync('public/pearl.svg'), readFileSync('out/pearl.svg'))
  assert.ok(files[1].includes('data-page="tour"'))
  assert.match(files[1],/Home Screen widgets/)
})

test('public package excludes private configuration, API calls, service client and source maps', () => {
  assert.ok(entries.length >= 2)
  for (const f of files) {
    assert.doesNotMatch(f, /(?:^|\/)(?:\.env|\.git|\.local|reference|api|node_modules|supabase|\.next)|\.map$/)
    assert.ok(!statSync(join('out', f)).isSymbolicLink())
  }
  for (const f of entries) {
    assert.doesNotMatch(read(f), /purrgress:usage|\/api\/(?:events|review|selection|billing|plan|proposals|platform-plan|reports|help|action-suggestions)|TRACKER_PLATFORM_|process\.env\b|sb_publishable_|@supabase\/|\.supabase\.co\b|\/Users\/[^/]+\//)
  }
  assert.match(html, /Content-Security-Policy/)
  assert.match(html, /no-referrer/)
  assert.match(html, /<html lang="en"/)
  assert.match(html, /<noscript><p>Enable JavaScript to edit a board\./)
  assert.ok(read('NOTICE.txt').includes('lucide-react'))
  assert.doesNotMatch(read('NOTICE.txt'), /@supabase\//)
  assert.equal(read('LICENSE.txt'), readFileSync('LICENSE', 'utf8'))
  assert.match(read('LICENSE.txt'), /Apache License\s+Version 2\.0, January 2004/)
  assert.ok(read('NOTICE.txt').startsWith(readFileSync('NOTICE', 'utf8').trim()))
  assert.ok(read('NOTICE.txt').includes('Copyright 2026 Nguyen Duc Nhat'))
  for (const subdir of ['', 'hosted']) {
    const manifest = JSON.parse(readFileSync(join(subdir, 'package.json'), 'utf8'))
    const lock = JSON.parse(readFileSync(join(subdir, 'package-lock.json'), 'utf8'))
    assert.equal(manifest.license, 'Apache-2.0')
    assert.equal(lock.packages[''].license, manifest.license)
  }
  assert.deepEqual(readFileSync('out/pdf.worker.min.mjs'), readFileSync('node_modules/pdfjs-dist/build/pdf.worker.min.mjs'))
  assert.deepEqual(readFileSync('app/icon.svg'), readFileSync('out/icon.svg'))
  const originals = files.filter(f => /^theme-cats\/[^/]+\.webp$/.test(f))
  assert.equal(originals.length, 6)
  for (const file of originals) assert.deepEqual(readFileSync('out/'+file),readFileSync('public/'+file))
})

test('the tour preloads only small transparent versions of the six menu cats', async () => {
  const thumbs = files.filter(f => /^theme-cats\/menu\/[a-z-]+\.webp$/.test(f))
  assert.equal(thumbs.length, 6)
  assert.equal(files.filter(f => f.endsWith('.webp')).length, 12)
  const tour = read('tour.html')
  let bytes = 0
  for (const path of thumbs) {
    const data = await sharp(join('out', path)).metadata()
    assert.deepEqual([data.format, data.width, data.height, data.hasAlpha], ['webp', 224, 224, true])
    assert.ok(tour.includes('<link rel="preload" as="image" href="./' + path + '">'))
    bytes += statSync(join('out', path)).size
  }
  assert.ok(bytes < 72 * 1024, 'combined picker size was ' + bytes + ' bytes')
  assert.doesNotMatch(html, /rel="preload" as="image"/)
})

test('the old tour address uses the home styles and all assets resolve under any site prefix', () => {
  const tour = read('tour.html')
  const meta = /<meta http-equiv="Content-Security-Policy"[^>]+>/
  assert.equal(tour.match(meta)[0], html.match(meta)[0])
  assert.match(tour, /no-referrer/)
  const script = source => source.match(/<script type="module" src="([^"]+)"/)[1]
  assert.notEqual(script(tour), script(html))
  assert.match(html, /href="\.\/#features"/)
  assert.match(html, /href="\.\/pricing\.html"/)
  assert.match(read(script(tour)), /location\.replace/)
  for (const route of ['projects.html','pricing.html']) {
    const text = read(route)
    assert.equal(text.match(meta)[0], html.match(meta)[0])
    assert.equal(script(text), script(html))
    assert.equal(text.match(/href="([^"]+\.css)"/)[1], html.match(/href="([^"]+\.css)"/)[1])
  }
  assert.match(read('projects.html'),/noindex,nofollow,noarchive/)
  const pricing = read('pricing.html')
  assert.match(pricing, /Free · \$0 · 3 projects · up to 4 people in one project, 2 in each of the others/)
  assert.match(pricing, /Pro · \$4 USD per month/)
  assert.match(pricing, /Team · \$10 USD per month/)
  assert.match(pricing, /Full and redacted reports are free on all plans/)
  assert.doesNotMatch(pricing, /\$1\b|unlock|one.time purchase/i)
  assert.match(html, /id="roadmap"/)
  assert.doesNotMatch(html, /invitation\.jpg|notifications\.jpg/)
  const refs = [...publicShell(tour).matchAll(/(?:src|href)="([^"]+)"/g)].map(m => m[1])
  assert.equal(refs.filter(path => path.endsWith('.css')).length, 1)
  for (const ref of refs) {
    assert.ok(ref.startsWith('./') && !ref.includes('..'), ref)
    for (const prefix of ['/', '/purrgress/', '/team/board/']) {
      const target = new URL(ref, 'https://example.org' + prefix + 'tour.html')
      assert.equal(target.origin, 'https://example.org')
      assert.ok(target.pathname.startsWith(prefix), ref)
      const file = target.pathname.slice(prefix.length) || 'index.html'
      assert.ok(statSync(join('out', file)).isFile(), ref)
      if (target.hash === '#templates') assert.equal(file, 'index.html')
    }
  }
  for (const name of ['invitation.jpg','notifications.jpg']) {
    assert.ok(entries.some(f=>read(f).includes('./'+name)))
    assert.deepEqual(readFileSync('out/'+name),readFileSync('docs/assets/'+name))
  }
})

test('public HTML explains the app, storage and plan format without running JavaScript', () => {
  for (const page of [html, read('tour.html')]) {
    const body = page.split('<body>')[1].split('</body>')[0]
    assert.match(body, /<main class="public-guide">/)
    assert.match(body, /<h1>Purrgress/)
    assert.match(body, /free project tracker/)
    assert.match(body, /href="\.\/LICENSE\.txt">Purrgress license \(Apache 2\.0\)/)
    assert.match(body, /Sharing the app link does not share your board/)
    assert.match(body, /Import JSON/)
    assert.match(body, /schemaVersion "1\.0".*"1\.1"/)
    assert.match(body, /href="\.\/llms\.txt"/)
    assert.deepEqual(JSON.parse(body.match(/<pre><code>([\s\S]+?)<\/code>/)[1]),
      JSON.parse(readFileSync('contracts/examples/solo.json', 'utf8')))
    assert.doesNotMatch(body, /<script|<form|localStorage|sessionStorage|sb_publishable_|\/Users\//)
  }
  const tour = read('tour.html')
  assert.match(tour, /id="roadmap"/)
  assert.match(tour, /Undo a deletion/)
  assert.match(tour, /Today across projects/)
  assert.match(tour, /Sharing and local AI/)
  const roadmap = tour.split('<section id="roadmap">').at(-1).split('</section>')[0]
  assert.doesNotMatch(roadmap, /Undo a deletion|Today across projects|Sync across devices/)
  assert.doesNotMatch(roadmap, /Revise a plan with AI|Check deadlines against your brief|Try a different assignment/)
  for (const feature of ['Revise a plan with AI', 'Check deadlines against your brief', 'Try a different assignment'])
    assert.ok(tour.split('<section id="roadmap">')[0].includes(feature))
  const ideas = [
    'Forecast the handoff date', 'Ways to get back on schedule', 'Templates from repeated work',
    'Task handoff requests', 'iOS and Android apps', 'Reminders for stalled work',
    'Workload across projects', 'Daily targets', 'Follow-up questions in action search',
    'Evidence from GitHub and Google Drive', 'Scheduled reports', 'Google Calendar and Outlook',
    'GitHub issues and pull requests', 'Slack and Discord', 'Google Drive and Notion',
  ]
  const text = read('llms.txt').split('## Roadmap').at(-1)
  for (const source of [roadmap, text, html.split('<section id="roadmap">').at(-1).split('</section>')[0]]) {
    let prior = -1
    for (const proposal of ideas) {
      const position = source.indexOf(proposal)
      assert.ok(position > prior, proposal)
      prior = position
    }
  }
  assert.match(roadmap,/no release dates yet/)
})

test('every direct planning link contains the matching public prompt, schema or example', () => {
  assert.equal(read('ra-mat-ban-cap-nhat.vi.json'), readFileSync('docs/examples/ra-mat-ban-cap-nhat.vi.json', 'utf8'))
  const index = read('llms.txt')
  assert.ok(index.includes('[Purrgress license (Apache 2.0)](https://www.purrgress.app/LICENSE.txt)'))
  const links = [
    ...html.matchAll(/href="\.\/plan\.([a-zA-Z-]+)\.txt"/g),
  ].map((match) => match[1])
  assert.deepEqual(links, ['en', 'vi', 'ja', 'ko', 'zh-Hans', 'fr', 'es', 'pt'])
  for (const lang of links) {
    const file = 'plan.' + lang + '.txt'
    const source = 'docs/ai/EXTERNAL-PROMPT' + (lang === 'vi' ? '' : '.' + lang) + '.txt'
    assert.equal(read(file), readFileSync(source, 'utf8'))
    assert.ok(index.includes('/' + file + ')'))
    assert.ok(read('tour.html').includes('href="./' + file + '"'))
  }
  for (const file of ['project-plan.v1.schema.json', 'project-plan.v1.1.schema.json', 'tracking.json']) {
    const source = file === 'tracking.json' ? 'contracts/examples/' + file : 'contracts/' + file
    assert.equal(read(file), readFileSync(source, 'utf8'))
    assert.ok(index.includes('/' + file + ')'))
    assert.ok(html.includes('href="./' + file + '"'))
  }
})

test('the four Rethink themes share variable upright and italic fonts with an OFL notice', () => {
  const sheet = read(html.match(/href="([^"]+\.css)"/)[1])
  const faces = new Map()
  postcss.parse(sheet).walkAtRules('font-face', rule => {
    const d = Object.fromEntries(rule.nodes.filter(n => n.type === 'decl').map(n => [n.prop, n.value]))
    if (d['font-family'].replace(/['"]/g, '') !== 'Rethink Sans VN') return
    const style = d['font-style'] ?? 'normal'
    assert.ok(!faces.has(style))
    assert.equal(d['font-weight'], '400 800')
    assert.equal(d['font-display'], 'swap')
    assert.doesNotMatch(d.src, /local\(/)
    const file = 'fonts/rethink-sans-vn-2.000' + (style === 'italic' ? '-italic' : '') + '.woff2'
    assert.ok(d.src.includes('./' + file))
    const bytes = readFileSync(join('out', file))
    assert.equal(bytes.toString('ascii', 0, 4), 'wOF2')
    assert.deepEqual(bytes, readFileSync(join('public', file)))
    faces.set(style, file)
  })
  assert.deepEqual([...faces.keys()].sort(), ['italic', 'normal'])
  assert.match(sheet, /--font-tabby:\s*system-ui,/)
  const license = read('fonts/licenses/rethink-sans-vn.txt')
  assert.match(license, /Rethink Sans VN 2/)
  assert.match(license, /SIL OPEN FONT LICENSE Version 1\.1/)
})
