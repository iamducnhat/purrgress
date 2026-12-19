import { test } from 'node:test'
import { runInNewContext } from 'node:vm'
import { readFileSync } from 'node:fs'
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
import { saveThemeChoice, themeBootScript } from '../lib/theme-settings.ts'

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
function boot(localStorage, prefersDark, search = '', hash = '') {
  const dataset = {}
  runInNewContext(themeBootScript, {
    document: { documentElement: { dataset } },
    window: {
      matchMedia: (query) => ({ matches: query === '(prefers-color-scheme: dark)' && prefersDark }),
    },
    localStorage,
    location: { search, hash },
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
test('Direct samples do not modify a user preference or recolor another route', () => {
  const p = settings('tabby-cat', 'light')
  const q = '?theme=calico-cat&mode=dark'
  assert.deepEqual(boot(p, false, q, '#demo'), { theme: 'calico-cat', scheme: 'dark' })
  assert.deepEqual(boot(p, true, q, '#board'), { theme: 'tabby-cat', scheme: 'light' })
  assert.equal(p.getItem(THEME_KEY), 'tabby-cat')
  assert.equal(p.getItem(APPEARANCE_KEY), 'light')
  assert.deepEqual(boot(settings('tabby-cat'), true), { theme: 'tabby-cat', scheme: 'light' })
  assert.deepEqual(boot(settings('bad', 'not-dark'), true), { theme: 'tabby-cat', scheme: 'light' })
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
function luminance(color) {
  const [r, g, b] = color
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
