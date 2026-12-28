import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { THEMES, DEFAULT_THEME, isThemeId } from '../lib/themes.ts'

const load = (name) => readFileSync(new URL('../' + name, import.meta.url))
const colors = load('app/coats.css').toString('utf8')

test('the picker has six distinct local portraits and four Vietnamese display faces', () => {
  assert.equal(THEMES.length, 6)
  assert.equal(new Set(THEMES.map((t) => t.avatarSrc)).size, THEMES.length)
  assert.equal(new Set(THEMES.map((t) => t.id)).size, THEMES.length)
  assert.equal(DEFAULT_THEME, 'calico-cat')
  for (const theme of THEMES) {
    assert.equal(isThemeId(theme.id), true)
    assert.equal(theme.id, theme.name.toLowerCase().replaceAll(' ', '-'))
    assert.match(theme.avatarSrc, /^\/theme-cats\/[a-z_]+\.(png|webp)$/)
    assert.ok(load('public' + theme.avatarSrc).length)
    assert.equal(new Set(theme.swatches).size, 3)
    assert.ok(theme.swatches.every((color) => /^#[0-9a-f]{6}$/.test(color)))
    if (!['black-cat', 'tabby-cat'].includes(theme.id)) assert.equal(theme.font, 'Rethink Sans VN')
  }
  for (const other of ['', null, undefined, 'CAT', 'toString', '__proto__', 'calico-cat?']) {
    assert.equal(isThemeId(other), false)
  }
})

test('all six cutouts are compact transparent WebPs and the newer palettes match the app', () => {
  for (const theme of THEMES) {
    if (['calico-cat', 'russian-blue'].includes(theme.id)) {
      for (const color of theme.swatches) assert.ok(colors.includes(color), color)
    }
    const image = load('public' + theme.avatarSrc)
    assert.equal(image.toString('ascii', 0, 4), 'RIFF')
    assert.equal(image.readUInt32LE(4) + 8, image.length)
    assert.equal(image.toString('ascii', 8, 16), 'WEBPVP8X')
    assert.equal(image[20] & 16, 16, 'alpha flag')
    assert.equal(image.toString('ascii', 30, 34), 'ALPH')
    const width = 1 + image.readUIntLE(24, 3)
    const height = 1 + image.readUIntLE(27, 3)
    assert.equal(width, height)
    assert.ok(height >= 800)
    assert.ok(image.length < 320 * 1024)
  }
})
