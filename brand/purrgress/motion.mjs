import { tailPath, tickPath, letterPoses } from './artwork.mjs'

// Evaluate the illustration from elapsed time. This also lets the specimen
// hold an exact pose for print, for slower playback and for reduced motion.
const clamp = (x) => Math.max(0, Math.min(1, x))
const ease = (x) => {
  const r = clamp(x)
  return r * r * (3 - 2 * r)
}
export const duration = { period: 800, project: 2900, return: 500 }

export function pose(elapsed, kind, reduced = false) {
  if (kind === 'return') {
    return reduced ? pose(0, 'period') : pose(duration.project - duration.return + elapsed, 'project')
  }
  const win = kind === 'project',
    durationMs = duration[kind]
  const t = clamp(elapsed / durationMs)
  if (t >= 1 || t <= 0) return { eyes: 0, turn: 0, tail: 0, finish: 0 }
  if (reduced) return { eyes: 1, turn: 0, tail: 0, finish: win ? 1 : 0 }
  const eyes = ease(elapsed / 165) * (1 - ease((elapsed - durationMs + 200) / 168))
  // Dip, purr, release. The ear and the tail settle at slightly different times.
  const turn =
    -10 * ease(elapsed / 275) +
    3.4 * ease((elapsed - 265) / 165) +
    7.9 * ease((elapsed - durationMs + 276) / 175) -
    1.3 * ease((elapsed - durationMs + 101) / 101)
  const tail = ease(elapsed / 227) * (1 - ease((elapsed - 333) / 362))
  const finish = win ? clamp((elapsed - 55) / 460) * (1 - clamp((elapsed - durationMs + 500) / 425)) : 0
  return { eyes, turn, tail, finish }
}
export function bindMotion(root) {
  const one = (s) => root.querySelector(s)
  const head = one('.pg-head'),
    smile = one('.pg-purr')
  const ticks = Array.from(root.querySelectorAll('.pg-tick'))
  const word = one('.pg-name')
  const pairs = letterPoses(Boolean(head))
  const letters = word ? pairs.map((_, i) => one('.pg-char-' + i)) : []
  const ink = word?.getAttribute('data-ink'),
    dot = word?.getAttribute('data-dot')
  function changeType(amount, curl) {
    const mix = ease((amount - 0.13) / 0.74)
    const tween = (a, b) => a + (b - a) * mix
    letters.forEach((el, i) => {
      const [a, b] = pairs[i]
      // Keep the u and both r's solid while the other six glyphs roll over.
      const fixed = a.ch === b.ch
      const delay = i === 0 ? 0 : 0.107 * (i - 3)
      const t = fixed ? 0 : ease((amount - delay) / 0.444)
      const front = t < 0.5,
        glyph = front ? a : b
      const yScale = Math.abs(Math.cos(t * Math.PI))
      // Fit the available space as the two wide s shapes become a t and a dot.
      const widthFit = tween(a.cx * a.scale, b.cx * b.scale) / glyph.cx
      const sx = Math.min(widthFit, tween(a.scale, b.scale)) * (0.68 + 0.32 * yScale)
      const sy = tween(a.scale, b.scale) * yScale
      const x = tween(a.x, b.x) - glyph.cx * sx
      // Fold the descender at the baseline. A centre hinge lifts the tail
      // through the two r stems just before the f appears.
      const hinge = i === 4 ? tween(535, 535 * b.scale + b.y - b.cy * b.scale) : tween(a.y, b.y)
      const y = hinge + (tween(a.y, b.y) - hinge) * yScale - glyph.cy * sy
      const d = glyph.ch === 'g' ? tailPath(curl) : glyph.d
      if (el.getAttribute('d') !== d) el.setAttribute('d', d)
      if (i === 8) el.setAttribute('fill', front ? ink : dot)
      el.setAttribute(
        'transform',
        'translate(' +
          x.toFixed(2) +
          ' ' +
          y.toFixed(2) +
          ') scale(' +
          sx.toFixed(4) +
          ' ' +
          sy.toFixed(4) +
          ')',
      )
    })
  }
  const width = [6.7, 5.6, 6.7]
  const original = ticks.map((el) => el.getAttribute('stroke'))
  function draw({ eyes, turn, tail: curl, finish: amount }) {
    if (head) {
      head.setAttribute('transform', 'rotate(' + turn.toFixed(2) + ' 50 54)')
      smile.setAttribute('opacity', ease((eyes - 0.52) / 0.48))
      ticks.forEach((el, i) => {
        el.setAttribute('d', tickPath(i, eyes))
        el.setAttribute('stroke-width', 13 + (width[i] - 13) * eyes)
        if (original[0] !== original[2]) {
          el.setAttribute('stroke', eyes < 0.5 ? original[i] : original[i === 1 ? 2 : 0])
        }
      })
    }
    if (word) changeType(amount, curl)
  }
  return draw
}

export function play(root, kind, hold = false) {
  const draw = bindMotion(root)
  const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
  let id, handle
  const initial = pose(0, 'period')
  draw(pose(0, kind, preference.matches))
  const start = performance.now()
  const frame = (now) => {
    const time = Math.max(0, now - start)
    if (time >= duration[kind]) {
      draw(hold ? pose(770, kind) : initial)
      return
    }
    if (hold && preference.matches) {
      draw(pose(770, kind))
      return
    }
    draw(pose(hold ? Math.min(time, 780) : time, kind, preference.matches))
    if (preference.matches && time > 0) {
      if (!hold) handle = setTimeout(() => draw(initial), duration[kind] - time)
    } else if (!hold || time < 780) {
      id = requestAnimationFrame(frame)
    }
  }
  id = requestAnimationFrame(frame)
  return () => {
    cancelAnimationFrame(id)
    clearTimeout(handle)
    draw(initial)
  }
}
