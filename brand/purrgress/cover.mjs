// The GitHub cover uses the same bridge and Bézier paths as the app.
import { spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, rmSync, mkdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { pathToFileURL } from 'node:url'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { build } from 'esbuild'
import { artwork } from './artwork.mjs'
import { bindMotion, pose } from './motion.mjs'

const dest = 'docs/assets'
const modulePath = resolve('dist/brand/night.mjs')
mkdirSync(dest, { recursive: true })
await build({
  entryPoints: ['components/NightCover.tsx'],
  outfile: modulePath,
  format: 'esm',
  jsx: 'automatic',
  platform: 'node',
  packages: 'external',
})
const { default: NightCover } = await import(pathToFileURL(modulePath))
const extract = (s) => s.slice(s.indexOf('>') + 1, s.lastIndexOf('</svg>'))
const inside = extract(artwork({ live: true, theme: 'calico-cat', scheme: 'dark' }))
const art = extract(renderToStaticMarkup(createElement(NightCover)))
  .replaceAll('var(--night)', '#171927')
  .replaceAll('var(--haze)', '#f59a63')
  .replaceAll('var(--moon)', '#fff1ce')
  .replaceAll('var(--ink)', '#17131f')
  .replaceAll('href="#hn-', 'xlink:href="#hn-')
  .replace('<rect width="600" height="160"', '<rect y="-43" width="600" height="203"')
  .replace('<rect width="600" height="232"', '<rect y="-43" width="600" height="275"')
  .replace('<stop offset="1" stop-color="#f59a63"', '<stop offset=".36" stop-color="#343047"/><stop offset="1" stop-color="#f59a63"')
  .replace('<g class="pt-train"', '<g transform="translate(TRAIN 0)"')
const stars = Array.from({ length: 168 }, (_, i) =>
  'M' + (i * 137 % 601) + ' ' + (-42 + (i * i * 13 % 43)) + 'h' + (i % 7 === 0 ? 1.1 : 0.5),
).join('')
const plate = (content, x) =>
  '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1200" height="484" viewBox="0 -42 600 242" role="img" aria-label="Purrgress at dusk over the Red River">' +
  '<g fill="none">' + art.replace('TRAIN', x.toFixed(2)) + '</g>' +
  '<path d="' + stars + '" stroke="#ffefcf" opacity=".48" stroke-width=".8"/>' +
  '<g transform="translate(246 -22) scale(.60)">' + content + '</g></svg>'
function run(tool, args, input) {
  const fn = spawnSync(tool, args, { input, maxBuffer: 16 * 1024 * 1024 })
  if (fn.error || fn.status !== 0) throw fn.error || Error(fn.stderr.toString())
  return fn.stdout
}
// Minimal attribute adapter for the named SVG paths. No user markup is read.
const nodes = Array.from(
  inside.matchAll(/<(?:g|path) [^>]*class="(pg-[^"]+)"[^>]*>/g),
  ([tag, cls]) => {
    const attrs = Object.fromEntries(
      Array.from(tag.matchAll(/([a-z-]+)="([^"]*)"/g), ([, k, v]) => [k, v]),
    )
    return {
      tag,
      selector: '.' + cls.split(' ').at(-1),
      getAttribute: (k) => attrs[k],
      setAttribute: (key, value) => {
        attrs[key] = value
      },
      code: () =>
        '<' +
        tag.match(/^<(\w+)/)[1] +
        Object.entries(attrs)
          .map(([k, v]) => ' ' + k + '="' + v + '"')
          .join('') +
        (tag.endsWith('/>') ? '/>' : '>'),
    }
  },
)
const paint = bindMotion({
  querySelector: (name) => nodes.find((n) => n.selector === name),
  querySelectorAll: (name) => nodes.filter((n) => n.selector.startsWith(name + '-')),
})
function frame(ms) {
  paint(ms < 3475 ? pose(Math.max(0, ms - 1100), 'period') : pose(ms - 3475, 'project'))
  const mark = nodes.reduce((raw, n) => raw.replace(n.tag, n.code()), inside)
  return plate(mark, ((ms / 8000) * 720 + 233) % 720 - 6)
}

writeFileSync(join(dest, 'bridge.svg'), frame(0) + '\n')
if (!process.argv.includes('--still')) {
  const temp = mkdtempSync(join(tmpdir(), 'purrgress-sky-'))
  try {
    const fps = 20
    for (let i = 0; i < fps * 8; ++i) {
      const png = run('rsvg-convert', [], frame((i * 1000) / fps))
      writeFileSync(join(temp, i.toString().padStart(4, '0') + '.png'), png)
    }
    run('ffmpeg', [
      '-hide_banner', '-loglevel', 'error', '-y', '-framerate', String(fps), '-i', join(temp, '%04d.png'),
      '-filter_complex',
      'split[a][b];[a]palettegen=stats_mode=full:max_colors=256[p];[b][p]paletteuse=dither=none:diff_mode=rectangle',
      '-loop', '0', join(dest, 'bridge.gif'),
    ])
  } finally {
    rmSync(temp, { recursive: true, force: true })
  }
}
