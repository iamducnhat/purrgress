import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  artwork,
  colors,
  nightColors,
  palette,
  formats,
  svgFile,
  letterPoses,
  tailPath,
  tickPath,
} from './artwork.mjs'
import { pose, duration, bindMotion } from './motion.mjs'
import { sample, completion, targetPeriod } from './sample.mjs'

const sharedFixture = new URL('../../contracts/examples/tracking.json', import.meta.url)
const plan = JSON.parse(readFileSync(sharedFixture, 'utf8'))

test('Six themes, three lockups and both states use self-contained paths', () => {
  assert.equal(Object.keys(colors).length, 6)
  assert.deepEqual(formats, ['logo', 'wordmark', 'symbol'])
  for (const theme of Object.keys(colors)) {
    for (const format of formats) {
      for (const perfect of [true, false]) {
        const output = svgFile({ theme, format, perfect })
        assert.match(output, /<svg .*viewBox=/)
        assert.ok(output.includes('aria-label="' + (perfect ? 'Purrfect.' : 'Purrgress') + '"'))
        assert.match(output, /<path /)
        assert.doesNotMatch(
          output,
          /<(?:image|script|text|use|style|foreignObject)|\shref=|\b(?:undefined|NaN|Infinity)\b|font-|@import|class=/,
        )
        assert.equal(output, svgFile({ theme, format, perfect, live: true }))
        assert.match(output, /<\/svg>\n$/)
      }
    }
  }
})

test('One-ink marks have true knockouts on transparent backgrounds', () => {
  for (const oneInk of ['#ffffff', '#201e23']) {
    for (const perfect of [false, true]) {
      for (const format of formats) {
        const file = svgFile({ oneInk, format, mono: true, perfect })
        assert.deepEqual([...new Set(file.match(/#[a-f0-9]{6}/g))], [oneInk])
        assert.match(file, /fill-rule="evenodd"/)
        if (format === 'symbol') assert.equal(file.match(/<path /g).length, 1)
      }
    }
  }
  assert.throws(() => artwork({ theme: 'toString' }), TypeError)
  assert.throws(() => artwork({ format: 'bogus' }), TypeError)
  assert.throws(() => artwork({ mono: true, oneInk: '" onclick="alert(1)' }), TypeError)
})

test('The animated and print glyphs share a layout and the same three middle letters', () => {
  for (const combined of [false, true]) {
    const pairs = letterPoses(combined)
    assert.equal(pairs.map(([a]) => a.ch).join(''), 'purrgress')
    assert.equal(pairs.map(([, b]) => b.ch).join(''), 'Purrfect.')
    assert.equal(
      pairs
        .filter(([a, b]) => a.d === b.d)
        .map(([a]) => a.ch)
        .join(''),
      'urr',
    )
    for (const glyph of pairs.flat()) assert.ok([glyph.x, glyph.y, glyph.scale].every(Number.isFinite))
  }
  assert.notEqual(tailPath(1), tailPath(0))
  for (let i = 0; i < 3; i++) assert.notEqual(tickPath(i, 0), tickPath(i, 1))
})

test('Both timings, the held still, the reverse and reduced motion have explicit end frames', () => {
  const rest = { eyes: 0, turn: 0, tail: 0, finish: 0 }
  for (const kind of ['period', 'project']) {
    assert.deepEqual(pose(0, kind), rest)
    assert.deepEqual(pose(duration[kind], kind), rest)
    assert.deepEqual(pose(350, kind, true), {
      eyes: 1,
      turn: 0,
      tail: 0,
      finish: kind === 'project' ? 1 : 0,
    })
  }
  assert.equal(duration.period, 800)
  assert.equal(pose(360, 'period').finish, 0)
  assert.equal(pose(770, 'project').finish, 1)
  assert.deepEqual(pose(0, 'return'), pose(770, 'project'))
  assert.deepEqual(pose(duration.return, 'return'), rest)
  assert.deepEqual(pose(80, 'return', true), rest)
})

test('Every intermediate frame keeps valid transforms in the logo, header and icon', () => {
  for (const format of formats) {
    const live = artwork({ format, live: true })
    const elements = [...live.matchAll(/<(?:g|path) [^>]*class="(pg-[^"]+)"[^>]*>/g)].map(
      ([tag, classes]) => {
        const attrs = new Map(Array.from(tag.matchAll(/([a-z-]+)="([^"]*)"/g), ([, k, v]) => [k, v]))
        return {
          names: classes.split(' '),
          getAttribute: (k) => attrs.get(k),
          setAttribute(k, v) {
            assert.doesNotMatch(String(v), /NaN|Infinity|undefined|null/)
            attrs.set(k, String(v))
          },
        }
      },
    )
    const querySelectorAll = (q) => elements.filter((n) => n.names.includes(q.slice(1)))
    const draw = bindMotion({ querySelectorAll, querySelector: (q) => querySelectorAll(q)[0] })
    for (const [kind, limit] of Object.entries(duration)) {
      for (let t = 0; t <= limit; t += 5) draw(pose(t, kind))
    }
    if (format !== 'symbol') {
      const pairs = letterPoses(format === 'logo')
      for (const [scene, index] of [
        [pose(770, 'project'), 1],
        [pose(0, 'period'), 0],
      ]) {
        draw(scene)
        pairs.forEach((pair, i) =>
          assert.equal(querySelectorAll('.pg-char-' + i)[0].getAttribute('d'), pair[index].d),
        )
      }
    }
  }
})

test('A completion reacts once to the right task, with project taking precedence', () => {
  const reference = structuredClone(plan)
  for (const [mode, taskId, count] of [
    ['period', 'chot-anh', 3],
    ['project', 'tang', 10],
  ]) {
    const before = sample(plan, mode)
    assert.equal(before.tasks.filter((t) => t.status === 'done').length, count)
    assert.equal(before.tasks.find((t) => t.id === taskId).periodId, targetPeriod(before, mode))
    for (const t of before.tasks.filter((t) => t.status === 'done')) {
      for (const part of t.subtasks ?? []) assert.equal(part.value, part.steps)
    }
    const after = structuredClone(before)
    after.tasks.find((t) => t.id === taskId).status = 'done'
    assert.equal(completion(before, after, taskId), mode)
    assert.equal(completion(before, after), null)
    assert.equal(completion(before, after, 'unknown'), null)
    assert.equal(completion(after, after, taskId), null)
    assert.equal(completion(after, before, taskId), null)
    assert.equal(
      completion(before, { ...after, tasks: after.tasks.filter((t) => t.id !== taskId) }, taskId),
      null,
    )
  }
  const ordinary = structuredClone(plan)
  ordinary.tasks.find((t) => t.id === 'xac-nhan').status = 'done'
  assert.equal(completion(plan, ordinary, 'xac-nhan'), null)
  assert.deepEqual(plan, reference)
})

test('Dark variants change only the two dual-mode palettes and preserve all paths', () => {
  assert.deepEqual(Object.keys(nightColors).sort(), ['calico-cat', 'tabby-cat'])
  for (const theme of Object.keys(colors)) {
    const dual = Object.hasOwn(nightColors, theme)
    for (const perfect of [false, true])
      for (const format of formats) {
        const light = svgFile({ theme, perfect, format })
        const dark = svgFile({ theme, perfect, format, scheme: 'dark' })
        assert.equal(light !== dark, dual)
        assert.equal(light.replace(/#[a-f0-9]{6}/g, ''), dark.replace(/#[a-f0-9]{6}/g, ''))
        const p = palette(theme, 'dark')
        if (dual) assert.ok(dark.includes(p.ink))
        if (dual && format !== 'wordmark') assert.ok(dark.includes(p.high))
        if (dual) {
          const mono = svgFile({ theme, perfect, format, scheme: 'dark', mono: true })
          assert.deepEqual([...new Set(mono.match(/#[0-9a-f]{6}/g))], [p.ink])
        }
      }
  }
})
