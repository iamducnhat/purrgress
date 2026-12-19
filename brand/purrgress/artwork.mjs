/**
 * Purrgress · original SVG artwork.
 * The p, u, r, e and s follow the proportions of Rethink Sans VN Bold and
 * ExtraBold, with new contours, 14-unit corner radii and optical spacing.
 * The single-storey g and its tail are drawn as ONE contour. All counters
 * use even-odd fill, so the files work on transparent surfaces and in print.
 * Coordinates use a 500-unit x-height. No text nodes or runtime font files.
 */
export const colors = {
  'calico-cat': {
    paper: '#fcf7ee',
    ink: '#292329',
    head: '#292329',
    bar: '#fffaf0',
    high: '#ff693a',
    accent: '#ad3d17',
  },
  'ginger-cat': {
    paper: '#fff1d8',
    ink: '#522d1b',
    head: '#d7581b',
    bar: '#fff6db',
    high: '#fff6db',
    accent: '#914114',
  },
  'white-pearl': {
    paper: '#f5f2ff',
    ink: '#30285a',
    head: '#6950c5',
    bar: '#fffaff',
    high: '#d4c5ff',
    accent: '#6045b5',
  },
  'russian-blue': {
    paper: '#142235',
    ink: '#eff5ff',
    head: '#b7d7fa',
    bar: '#16263a',
    high: '#16263a',
    accent: '#bce9c1',
  },
  'tabby-cat': {
    paper: '#fdfdfc',
    ink: '#17171a',
    head: '#17171a',
    bar: '#ffffff',
    high: '#ffffff',
    accent: '#17171a',
  },
  'black-cat': {
    paper: '#0c0c0e',
    ink: '#f8f8f4',
    head: '#f8f8f4',
    bar: '#0c0c0e',
    high: '#0c0c0e',
    accent: '#f8f8f4',
  },
}

// The light checkpoints stay unchanged. The orange bar and the terminal
// dot share a more saturated colour on the cream silhouette after dark.
export const nightColors = {
  'calico-cat': {
    paper: '#211b1c',
    ink: '#fff2df',
    head: '#fff2df',
    bar: '#352325',
    high: '#e65b2c',
    accent: '#ffa477',
  },
  'tabby-cat': {
    paper: '#141517',
    ink: '#f3f3f4',
    head: '#f3f3f4',
    bar: '#18191c',
    high: '#18191c',
    accent: '#f3f3f4',
  },
}

export function palette(theme, scheme = 'light') {
  if (!Object.hasOwn(colors, theme)) throw new TypeError('Unknown artwork')
  return scheme === 'dark' && Object.hasOwn(nightColors, theme) ? nightColors[theme] : colors[theme]
}

const letter = {
  p: 'M4 720 Q-10 720 -10 706 V18 Q-10 4 4 4 H118 Q132 4 132 18 V71 C168 18 226 -9 294 -9 C430 -9 520 101 520 249 C520 395 431 511 293 511 C227 511 170 484 132 435 V706 Q132 720 118 720 Z M254 391 C326 391 376 331 376 250 C376 164 322 112 254 112 C186 112 131 167 131 251 C131 334 184 391 254 391 Z',
  u: 'M193 512 C71 512 0 422 0 297 V18 Q0 4 14 4 H127 Q141 4 141 18 V277 C141 345 176 394 242 394 C311 394 347 350 347 277 V18 Q347 4 361 4 H474 Q488 4 488 18 V486 Q488 500 474 500 H361 Q347 500 347 486 V441 C313 489 254 512 193 512Z',
  r: 'M14 500 Q0 500 0 486 V18 Q0 4 14 4 H127 Q141 4 141 18 V82 C174 27 225 -7 285 -8 Q298 -8 298 6 V120 Q298 134 284 134 H262 C179 134 141 174 141 256 V486 Q141 500 127 500 Z',
  e: 'M256 512 C103 512 0 401 0 251 C0 100 103 -9 256 -9 C405 -9 504 100 504 245 Q504 265 501 281 Q499 291 490 291 H141 C150 362 196 399 255 399 Q329 399 358 350 Q361 344 369 344 H484 Q495 344 491 355 C455 456 366 512 256 512Z M141 201 H363 C359 138 316 102 254 102 C198 102 153 137 141 201 Z',
  s: 'M218 512 C104 512 17 451 2 358 Q0 345 13 345 H126 Q139 345 143 356 C152 387 184 406 221 406 C260 406 291 393 291 363 C291 329 242 322 186 307 C100 285 15 261 15 150 C15 51 104 -9 217 -9 C327 -9 405 49 420 146 Q422 158 409 158 H302 Q291 158 288 149 C279 114 249 98 215 98 C182 98 152 110 152 139 C152 171 198 182 257 197 C349 221 430 248 430 353 C430 453 336 512 218 512 Z',
}

// Coordinates are relative to the leftmost edge of the bowl of the g.
const g =
  'M402 4 H516 Q530 4 530 18 V466 C530 664 412 770 233 770 C87 770 -14 663 -142 697 C-231 720 -285 790 -418 790 C-487 790 -554 765 -593 722 C-649 660 -567 569 -499 620 C-405 690 -348 613 -236 579 C-47 520 93 638 233 638 C326 638 388 579 388 466 V434 C344 486 289 511 226 511 C88 511 0 396 0 250 C0 102 91 -9 227 -9 C295 -9 353 18 388 71 V18 Q388 4 402 4 Z M266 390 C337 390 390 335 390 251 C390 167 334 112 266 112 C198 112 144 165 144 250 C144 332 194 390 266 390Z'
const face =
  'M6.4 39 C6.1 26 7.7 15 10.1 8.2 C11.5 4.2 14 3.6 17.8 5.4 C24.6 8.5 30.3 13.4 35.5 18.5 C44.5 16.3 55.5 16.3 64.5 18.5 C69.7 13.4 75.4 8.5 82.2 5.4 C86 3.6 88.5 4.2 89.9 8.2 C92.3 15 93.9 26 93.6 39 C105 70 88 94 50 94 C12 94 -5 70 6.4 39Z'

const specials = {
  P: 'M12 500Q0 500 0 488V-187Q0 -200 13 -200H268C427 -200 525 -121 525 19C525 160 427 235 268 235H144V488Q144 500 132 500Z M144 114H257C343 114 378 77 378 19C378 -41 343 -78 257 -78H144Z',
  f: 'M72 500Q60 500 60 488V124H11Q0 124 0 113V15Q0 4 11 4H60V-19C60 -152 137 -200 248 -200H279Q293 -200 293 -186V-90Q293 -78 279 -78H263Q201 -78 201 -18V4H279Q293 4 293 18V112Q293 124 279 124H201V488Q201 500 189 500Z',
  c: 'M256 512C103 512 0 401 0 251C0 100 103 -9 256 -9C377 -9 469 58 497 170Q500 181 488 181H363Q353 181 350 173C332 131 301 111 254 111C185 111 143 169 143 251C143 335 185 392 254 392C301 392 332 372 350 330Q353 322 363 322H488Q500 322 497 333C469 446 377 512 256 512Z',
  t: 'M237 500Q55 500 55 328V123H11Q0 123 0 112V15Q0 4 11 4H55V-108Q55 -119 66 -119H185Q196 -119 196 -108V4H286Q298 4 298 15V112Q298 123 286 123H196V314Q196 379 255 379H286Q298 379 298 391V488Q298 500 286 500Z',
  '.': 'M0 421a90 90 0 1 0 180 0a90 90 0 1 0 -180 0Z',
}
const glyph = { ...letter, g, ...specials }
const name = ['purrgress', [0, 568, 1118, 1466, 1788, 2375, 2691, 3237, 3705]]
const cheer = ['Purrfect.', [0, 570, 1118, 1466, 1799, 2122, 2666, 3196, 3560]]
export const formats = ['logo', 'wordmark', 'symbol']

// Letter centres for the motion drawing, measured in x-height units.
const extents = {
  p: [255, 355],
  u: [244, 250],
  r: [149, 250],
  g: [265, 378],
  e: [252, 251],
  s: [216, 251],
  P: [262, 150],
  f: [146, 150],
  c: [249, 251],
  t: [149, 191],
  '.': [90, 421],
}
export function letterPoses(combined) {
  const targetScale = combined ? 0.0955 / 0.087 : 1.103
  const dx = combined ? 2 / 0.087 : 0,
    dy = combined ? 12.8 / 0.087 : 214
  function locate(ch, x, offsetX, offsetY, scale) {
    const [cx, cy] = extents[ch]
    return { ch, cx, cy, x: offsetX + (x + cx) * scale, y: offsetY + cy * scale, scale, d: glyph[ch] }
  }
  return Array.from(name[0], (ch, i) => [
    locate(ch, name[1][i], 0, 0, 1),
    locate(cheer[0][i], cheer[1][i], dx, dy, targetScale),
  ])
}

// All three letters in "rrg" have different side bearings at display size.
function letters(ink, high, live, end = false) {
  const [text, offsets] = end ? cheer : name
  return (
    '<g fill-rule="evenodd" fill="' +
    ink +
    '">' +
    [...text]
      .map(
        (ch, i) =>
          '<path transform="translate(' +
          offsets[i] +
          ' 0)"' +
          (live ? ' class="pg-char-' + i + '"' : '') +
          (ch === '.' ? ' fill="' + high + '"' : '') +
          ' d="' +
          glyph[ch] +
          '"/>',
      )
      .join('') +
    '</g>'
  )
}

function capsule(cx, top, w = 13, bottom = 73) {
  const r = w / 2
  return (
    'M' +
    (cx - r) +
    ' ' +
    (top + r) +
    'a' +
    r +
    ' ' +
    r +
    ' 0 0 1 ' +
    w +
    ' 0V' +
    (bottom - r) +
    'a' +
    r +
    ' ' +
    r +
    ' 0 0 1 -' +
    w +
    ' 0Z'
  )
}

function cat(p, mono, live, small) {
  // Overdraw only while moving. The static one-ink file has true knockouts.
  const bars = small
    ? [capsule(28, 49, 14, 74), capsule(50, 39, 14, 74), capsule(72, 29, 14, 74)]
    : [capsule(29, 50), capsule(50, 40), capsule(71, 30)]
  if (mono && !live)
    return '<path fill="' + p.ink + '" fill-rule="evenodd" d="' + face + bars.join('') + '"/>'
  return (
    '<g' +
    (live ? ' class="pg-head"' : '') +
    '><path fill="' +
    p.head +
    '" d="' +
    face +
    '"/>' +
    (live
      ? bars
          .map(
            (_, i) =>
              '<path class="pg-tick pg-tick-' +
              i +
              '" stroke-linecap="round" fill="none" stroke="' +
              (i === 2 ? p.high : p.bar) +
              '" stroke-width="13" d="' +
              tickPath(i, 0) +
              '"/>',
          )
          .join('')
      : bars
          .map((d, i) => '<path d="' + d + '" fill="' + (i === 2 ? p.high : p.bar) + '"/>')
          .join('')) +
    (live
      ? '<g class="pg-purr" opacity="0" fill="none" stroke="' +
        p.bar +
        '" stroke-width="4.8" stroke-linecap="round"><path d="M40 64C40 70 50 70 50 63C50 70 60 70 60 64"/></g>'
      : '') +
    '</g>'
  )
}

const ticks = [
  [
    [29, 56.5, 29, 61.5, 29, 66.5],
    [19, 52, 27, 43, 35, 52],
  ],
  [
    [50, 46.5, 50, 56.5, 50, 66.5],
    [48, 59.3, 50, 61.5, 52, 59.3],
  ],
  [
    [71, 36.5, 71, 51.5, 71, 66.5],
    [65, 52, 73, 43, 81, 52],
  ],
]
export function tickPath(i, t) {
  const [a, b] = ticks[i]
  const mid = a.map((n, k) => Math.round((n + (b[k] - n) * t) * 100) / 100)
  return 'M' + mid[0] + ' ' + mid[1] + 'Q' + mid.slice(2).join(' ')
}

// A second pose curls the tip higher, without moving the bowl or its counter.
const curl = g.replace(
  'C-231 720 -285 790 -418 790 C-487 790 -554 765 -593 722 C-649 660 -567 569 -499 620 C-405 690 -348 613 -236 579',
  'C-231 720 -279 797 -411 797 C-529 797 -602 757 -651 665 C-686 595 -569 547 -530 608 C-472 704 -354 611 -236 579',
)
const digits = /-?[0-9]+(?:[.][0-9]+)?/g
const poses = curl.match(digits).map(Number)
const base = g.match(digits).map(Number)
const commands = g.split(digits)
export function tailPath(t) {
  if (!t) return g
  return base.reduce(
    (s, n, i) => s + (n === poses[i] ? n : Math.round(n + (poses[i] - n) * t)) + commands[i + 1],
    commands[0],
  )
}

// The resting "Purrfect." pose also has a genuine one-ink cut. The bridge,
// mouth and nose are a single opening so that their overlap never fills in.
const eye =
  'M16.5 49.8 Q27 38 37.5 49.8 A3.34 3.34 0 0 1 32.5 54.2 Q27 48 21.5 54.2 A3.34 3.34 0 0 1 16.5 49.8Z'
const smile =
  'M37.6 64 C37.6 60.8 42.4 60.8 42.4 64 C42.4 67.1 47.6 67.1 47.6 63 C47.6 59.8 52.4 59.8 52.4 63 C52.4 67.1 57.6 67.1 57.6 64 C57.6 60.8 62.4 60.8 62.4 64 C62.4 70.6 54.6 73.2 50 69 C45.4 73.2 37.6 70.6 37.6 64Z'
const nose =
  'M46.1 61.35 C43.65 58.9 46.26 55.04 49.16 56.76 Q50 57.3 50.84 56.76 C53.74 55.04 56.35 58.9 53.9 61.35 Q50 65.12 46.1 61.35Z'
const stencilSnout = smile.replace(
  'C47.6 59.8 52.4 59.8 52.4 63',
  'L46.1 61.35 ' + nose.slice(nose.indexOf('C'), nose.lastIndexOf('Q')) + ' L52.4 63',
)
function happy(p, mono) {
  const both =
    eye +
    ' M62.5 49.8 Q73 38 83.5 49.8 A3.34 3.34 0 0 1 78.5 54.2 Q73 48 67.5 54.2 A3.34 3.34 0 0 1 62.5 49.8Z'
  const inner = mono
    ? '<path fill-rule="evenodd" fill="' + p.ink + '" d="' + face + both + stencilSnout + '"/>'
    : '<path fill="' +
      p.head +
      '" d="' +
      face +
      '"/><path fill="' +
      p.bar +
      '" d="' +
      both +
      smile +
      '"/><path fill="' +
      p.high +
      '" d="' +
      nose +
      '"/>'
  return '<g transform="rotate(-6.6 50 54)">' + inner + '</g>'
}

export function artwork({
  theme = 'calico-cat',
  scheme = 'light',
  format = 'logo',
  mono = false,
  live = false,
  small = false,
  oneInk,
  perfect = false,
} = {}) {
  if (!Object.hasOwn(colors, theme) || !formats.includes(format)) throw new TypeError('Unknown artwork')
  if (oneInk && !/^#[a-f0-9]{6}$/i.test(oneInk)) throw new TypeError('Use a six-digit hex colour')
  const swatch = palette(theme, scheme)
  const ink = oneInk || swatch.ink
  const p = mono ? { ...swatch, ink, head: ink, bar: swatch.paper, high: swatch.paper } : swatch
  // The alternate artwork is a held pose. Animated transitions use
  // the two original sets of paths and paint the resting frame at the end.
  if (perfect) live = false
  const symbol = format === 'symbol',
    type = format === 'wordmark'
  const box = symbol ? '0 0 100 100' : type ? '-16 -18 4166 822' : '0 0 478 100'
  const label = perfect ? 'Purrfect.' : 'Purrgress'
  const [width, height] = symbol ? (small ? [32, 32] : [512, 512]) : type ? [2083, 411] : [956, 200]
  const size = live ? '' : ' width="' + width + '" height="' + height + '"'
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' +
    box +
    '"' +
    size +
    (live
      ? ' class="pg-svg" aria-hidden="true" focusable="false"'
      : ' role="img" aria-label="' + label + '"') +
    '>'
  const mark = type ? '' : perfect ? happy(p, mono) : cat(p, mono, live, small)
  const place = type ? '' : ' transform="translate(116 24) scale(.087)"'
  const finish = type ? 'translate(0 214) scale(1.103)' : 'translate(118 36.8) scale(.0955)'
  const dot = mono || p.bar === p.high ? p.ink : p.high
  const main = perfect
    ? ''
    : '<g' +
      place +
      '>' +
      (live ? '<g class="pg-name" data-dot="' + dot + '" data-ink="' + p.ink + '">' : '') +
      letters(p.ink, p.ink, live) +
      (live ? '</g>' : '') +
      '</g>'
  const last = perfect
    ? '<g transform="' + finish + '">' + letters(p.ink, dot, false, true) + '</g>'
    : ''
  return svg + mark + (symbol ? '' : main + last) + '</svg>'
}

export function svgFile(options) {
  return artwork({ ...options, live: false }) + '\n'
}
