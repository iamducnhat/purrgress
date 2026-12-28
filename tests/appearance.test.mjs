import { test } from 'node:test'
import { parse } from 'postcss'
import { runInNewContext } from 'node:vm'
import { readFileSync, readdirSync } from 'node:fs'
import assert from 'node:assert/strict'
import {
  THEMES,
  APPEARANCE_KEY,
  APPEARANCES,
  isAppearance,
  colorScheme,
  dualCoat,
  DARK_SWATCHES,
} from '../lib/themes.ts'
import { THEME_KEY } from '../lib/library.ts'
import { carriesTourTheme, saveThemeChoice, themeBootScript } from '../lib/theme-settings.ts'

function settings(theme, mode) {
  const data = new Map()
  if (theme) data.set(THEME_KEY, theme)
  if (mode) data.set(APPEARANCE_KEY, mode)
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: (key) => data.delete(key),
  }
}
function boot(localStorage, prefersDark, search = '', hash = '', page, pathname = '/') {
  const dataset = {}
  if (page) Object.defineProperty(dataset,'page',{value:page})
  runInNewContext(themeBootScript, {
    document: { documentElement: { dataset } },
    window: {
      matchMedia: (query) => ({ matches: query === '(prefers-color-scheme: dark)' && prefersDark }),
    },
    localStorage,
    location: { search, hash, pathname },
    URLSearchParams,
  })
  return dataset
}
test('Only Calico and Tabby adapt to device appearance, and manual choices override it', () => {
  assert.deepEqual(
    THEMES.map((t) => t.id)
      .filter(dualCoat)
      .sort(),
    ['calico-cat', 'tabby-cat'],
  )
  for (const { id } of THEMES) {
    for (const mode of APPEARANCES)
      for (const dark of [false, true]) {
        const fixed = ['russian-blue', 'black-cat'].includes(id)
        const night = dualCoat(id) ? (mode === 'system' ? dark : mode === 'dark') : fixed
        const scheme = night ? 'dark' : 'light'
        assert.equal(colorScheme(id, mode, dark), scheme)
        assert.deepEqual(boot(settings(id, mode), dark), { theme: id, scheme })
      }
  }
  for (const value of [null, undefined, 'Dark', 'lightx', 'toString', '__proto__', ''])
    assert.equal(isAppearance(value), false)
})
test('A fresh or unavailable browser store starts in Calico without saving a choice', () => {
  const empty = settings()
  const blocked = { getItem() { throw Error('blocked') } }
  for (const store of [empty, blocked, settings('bad', 'not-dark')]) {
    assert.deepEqual(boot(store, true), { theme: 'calico-cat', scheme: 'light' })
  }
  assert.equal(empty.getItem(THEME_KEY), null)
  assert.equal(empty.getItem(APPEARANCE_KEY), null)
})
test('Direct samples do not modify a user preference or recolor another route', () => {
  const p = settings('tabby-cat', 'light')
  const q = '?theme=calico-cat&mode=dark'
  assert.deepEqual(boot(p, false, q, '#demo'), { theme: 'calico-cat', scheme: 'dark' })
  assert.deepEqual(boot(p, true, q, '#board'), { theme: 'tabby-cat', scheme: 'light' })
  assert.equal(p.getItem(THEME_KEY), 'tabby-cat')
  assert.equal(p.getItem(APPEARANCE_KEY), 'light')
  assert.deepEqual(boot(settings('tabby-cat'), true), { theme: 'tabby-cat', scheme: 'light' })
  assert.deepEqual(
    boot(
      {
        getItem() {
          throw Error('blocked')
        },
      },
      false,
      q,
      '#demo',
    ),
    { theme: 'calico-cat', scheme: 'dark' },
  )
})
test('the first paint of a tour follows the trial URL even if local preferences differ',()=>{
  const p = settings('russian-blue','dark')
  assert.deepEqual(boot(p,true,'','','tour'),{theme:'calico-cat',scheme:'light'})
  assert.deepEqual(boot(p,true,'?theme=white-pearl','','tour'),{theme:'white-pearl',scheme:'light'})
  assert.deepEqual(boot(p,false,'?theme=tabby-cat&mode=dark','#roadmap','tour'),{theme:'tabby-cat',scheme:'dark'})
  assert.deepEqual(boot(p,true,'?theme=tabby-cat&mode=system','','tour'),{theme:'tabby-cat',scheme:'dark'})
})
test('the tour can carry a trial to project creation without overwriting a preference',()=>{
  const p=settings('tabby-cat','light')
  const query='?theme=calico-cat&mode=dark'
  assert.deepEqual(boot(p,false,query,'#home'),{theme:'tabby-cat',scheme:'light'})
  assert.deepEqual(boot(p,false,query+'&start=1','#home'),{theme:'calico-cat',scheme:'dark'})
  assert.deepEqual(boot(p,false,query+'&start=1','#board'),{theme:'tabby-cat',scheme:'light'})
  assert.deepEqual(boot(p,false,'?theme=bad&mode=dark&start=1','#home'),{theme:'tabby-cat',scheme:'light'})
  assert.deepEqual(boot(p,false),{theme:'tabby-cat',scheme:'light'})
})
test('a trial carries across the tour’s setup links, never into a board or a private landing', () => {
  const p = settings('calico-cat', 'light')
  const q = '?trial=1&theme=tabby-cat&mode=dark'
  const tried = { theme: 'tabby-cat', scheme:'dark' }
  for (const hash of ['#brief','#import','#templates','#template=release-check','#home']) {
    assert.deepEqual(boot(p,false,q,hash),tried,hash)
  }
  for (const pathname of ['/templates','/templates.html','/purrgress/templates']) {
    assert.deepEqual(boot(p,false,q,'',undefined,pathname),tried,pathname)
  }
  for (const hash of ['', '#board','#account','#review','#review='+'a'.repeat(43),'#template=']) {
    assert.deepEqual(boot(p,false,q,hash),{theme:'calico-cat',scheme:'light'},hash)
  }
  assert.deepEqual(boot(p,false,'?trial=1&theme=other&mode=dark','#import'),{theme:'calico-cat',scheme:'light'})
  assert.deepEqual(boot(p,false),{theme:'calico-cat',scheme:'light'})
})

test('Choosing a fixed coat does not forget the shared mode, and partial writes roll back', () => {
  const p = settings('tabby-cat')
  saveThemeChoice(p, { theme: 'calico-cat', mode: 'dark' })
  assert.equal(p.getItem(THEME_KEY), 'calico-cat')
  assert.equal(p.getItem(APPEARANCE_KEY), 'dark')
  saveThemeChoice(p, { theme: 'ginger-cat', mode: 'light' })
  assert.equal(p.getItem(APPEARANCE_KEY), 'dark')
  assert.deepEqual(boot(p, true), { theme: 'ginger-cat', scheme: 'light' })
  for (const before of [null, 'system']) {
    const d = settings('calico-cat', before)
    const fail = {
      ...d,
      setItem(key, value) {
        if (key === THEME_KEY) throw Error('quota')
        d.setItem(key, value)
      },
    }
    assert.throws(() => saveThemeChoice(fail, { theme: 'tabby-cat', mode: 'dark' }), /quota/)
    assert.equal(d.getItem(APPEARANCE_KEY), before)
    assert.equal(d.getItem(THEME_KEY), 'calico-cat')
  }
})
function expandHex(color) {
  return /^#[a-f0-9]{3}$/i.test(color) ? color.replace(/[a-f0-9]/gi, '$&$&') : color
}
function luminance(color) {
  const [r, g, b] = expandHex(color)
    .slice(1)
    .match(/../g)
    .map((v) => parseInt(v, 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return r * 0.2126 + g * 0.7152 + b * 0.0722
}
function contrast(a, b) {
  const [lo, hi] = [luminance(a), luminance(b)].sort((x, y) => x - y)
  return (hi + 0.05) / (lo + 0.05)
}
test('Night swatches and text colors remain legible on the working surfaces', () => {
  const css = readFileSync(new URL('../app/appearance.css', import.meta.url), 'utf8')
  for (const [theme, swatches] of Object.entries(DARK_SWATCHES)) {
    const rule = css.split(":root[data-theme='" + theme + "'][data-scheme='dark'] {")[1].split('}')[0]
    const c = Object.fromEntries(
      Array.from(rule.matchAll(/--([\w-]+):\s*(#[\da-f]{6});/g), ([, prop, val]) => [prop, val]),
    )
    for (const swatch of swatches) assert.ok(Object.values(c).includes(swatch), swatch)
    for (const background of [
      'app-bg',
      'page-band',
      'surface',
      'surface-raised',
      'surface-sunken',
      'surface-muted',
    ]) {
      for (const fg of [
        'text-primary',
        'text-secondary',
        'text-tertiary',
        'accent-strong',
        'status-active',
        'success',
        'warning',
        'danger',
      ]) {
        assert.ok(
          contrast(c[fg], c[background]) >= 4.5,
          [theme, fg, background, contrast(c[fg], c[background])].join(' '),
        )
      }
    }
    assert.ok(contrast(c['accent-strong'], c['accent-contrast']) >= 4.5)
  }
})

function flatProperties(css, selector) {
  const values = {}
  css.walkRules((rule) => {
    if (!rule.selectors.includes(selector) || rule.parent.type !== 'root') return
    for (const node of rule.nodes) {
      if (node.type === 'decl' && node.prop.startsWith('--'))
        values[node.prop.slice(2)] = node.value
    }
  })
  return values
}

test('shared UI variables have a definition or a fallback in every build', () => {
  const defined = new Set()
  const required = new Set()
  for (const directory of ['app', 'components/board', 'web']) {
    const path = new URL('../' + directory + '/', import.meta.url)
    for (const file of readdirSync(path).filter((name) => name.endsWith('.css'))) {
      parse(readFileSync(new URL(file, path), 'utf8')).walkDecls(({ prop, value }) => {
        if (prop.startsWith('--pt-')) defined.add(prop)
        for (const [, name] of value.matchAll(/var\(\s*(--pt-[\w-]+)\s*\)/g)) required.add(name)
      })
    }
    if (directory !== 'app') assert.deepEqual([...required].filter((name) => !defined.has(name)), [])
  }
})

test('activity levels move away from the paper, with legible counts and ticks in every coat', () => {
  const css = parse(readFileSync(new URL('../components/board/overview.css', import.meta.url), 'utf8'))
  for (const { id } of THEMES) {
    const theme = ":root[data-theme='" + id + "']"
    const schemes = new Set(['light', 'dark'].map((mode) => colorScheme(id, mode, false)))
    for (const scheme of schemes) {
      const colors = {
        ...flatProperties(css, ':root'),
        ...flatProperties(css, theme),
        ...flatProperties(css, theme + "[data-scheme='" + scheme + "']"),
      }
      let previous = scheme === 'dark' ? 0 : 1
      for (const level of ['low', 'mid', 'high']) {
        const ink = colors['activity-on-' + level]
        const fill = colors['activity-' + level]
        const label = [id, scheme, level, ink, fill].join(' ')
        assert.ok(contrast(ink, fill) >= 4.5, label)
        const current = luminance(fill)
        assert.ok(scheme === 'dark' ? current > previous : current < previous, label)
        previous = current
      }
    }
  }
})

const baseCss = parse(readFileSync(new URL('../app/globals.css', import.meta.url), 'utf8'))
const lightTokens = (theme) => flatProperties(baseCss, ":root[data-theme='" + theme + "']")

test('The everyday theme uses the system font and the original backgrounds stay quiet', () => {
  assert.match(flatProperties(baseCss, ':root')['font-tabby'], /^system-ui,/)
  assert.equal(lightTokens('tabby-cat')['font-body'], 'var(--font-tabby)')
  for (const theme of ['tabby-cat', 'white-pearl']) {
    assert.equal(lightTokens(theme)['app-grid'], 'transparent')
  }
  for (const theme of ['black-cat', 'ginger-cat']) {
    const value = lightTokens(theme)['app-grid']
    const opacity = value === 'transparent' ? 0 : Number(value.match(/,\s*([\d.]+)\)$/)?.[1])
    assert.ok(opacity >= 0 && opacity <= 0.04, theme + ' grid ' + value)
  }
})

test('Original theme swatches and status text stay legible on the working surfaces', () => {
  for (const { id, swatches } of THEMES) {
    if (['calico-cat', 'russian-blue'].includes(id)) continue
    const props = lightTokens(id)
    const palette = Object.values(props).map(expandHex)
    for (const color of swatches) assert.ok(palette.includes(color), id + ' ' + color)
    const backgrounds = [
      'app-bg',
      'page-band',
      'surface',
      'surface-raised',
      'surface-muted',
      'surface-sunken',
    ].flatMap((key) => props[key].match(/#[a-f0-9]{3,6}\b/gi) ?? [])
    // Check gradient stops underneath Pearl's translucent white sheets, too.
    assert.ok(backgrounds.length >= 3)
    for (const key of [
      'text-primary',
      'text-secondary',
      'text-tertiary',
      'status-active',
      'status-wait',
      'success',
      'warning',
      'danger',
      'accent-strong',
    ]) {
      const fg = props[key].replace(/^var\(--(.+)\)$/, (_, alias) => props[alias])
      for (const bg of backgrounds) {
        const ratio = contrast(fg, bg)
        assert.ok(ratio >= 4.5, [id, key, fg, bg, ratio].join(' '))
      }
    }
    assert.ok(contrast(props['accent-strong'], props['accent-contrast']) >= 4.5)
  }
})

test('a tour selection follows the sample into setup, shared demo links stay temporary', () => {
  const q = new URLSearchParams('theme=white-pearl&mode=light')
  assert.equal(carriesTourTheme('demo', q), false)
  q.set('trial', '1')
  for (const path of ['demo', 'home', 'brief', 'import', 'templates']) {
    assert.equal(carriesTourTheme(path, q), true, path)
  }
  for (const path of ['board', 'account', 'review', 'cloud', null]) {
    assert.equal(carriesTourTheme(path, q), false)
  }
  q.set('show', 'product-hunt')
  assert.equal(carriesTourTheme('demo', q), false)
  const start = new URLSearchParams('start=1')
  assert.equal(carriesTourTheme('home', start), true)
  assert.equal(carriesTourTheme('board', start), false)
})
