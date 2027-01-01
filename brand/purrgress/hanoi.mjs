// Hà Nội sau 10 giờ. One set of printing plates for the project, the small
// reproductions in the examples and the landscape link preview. Each copy
// owns its SVG fragments, even when two open dialogs overlap the home page.
const palette = {
  sky: '#1c1931',
  blue: '#41335a',
  dusk: '#bb5551',
  apricot: '#ffab62',
  cream: '#fff0b9',
  ink: '#141122',
  shadow: '#271d33',
  water: '#49273e',
  train: '#ea5129',
  fire: '#ffbd56',
}
const repeat = (n, draw) => Array.from({ length: n }, (_, i) => draw(i)).join('')
const round = Math.round
const path = (d, fill, opacity = 1) => `<path d="${d}" fill="${fill}" opacity="${opacity}"/>`
const line = (d, stroke, w = 1, opacity = 1) =>
  `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${w}" opacity="${opacity}"/>`
const disk = (x, y, r, fill, opacity = 1) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" opacity="${opacity}"/>`

function print(id, staticInk) {
  const inks = Object.fromEntries(
    Object.keys(palette).map((k) => [k, staticInk ? palette[k] : `var(--hn-${k},${palette[k]})`]),
  )
  const { sky, blue, dusk, apricot, cream, ink, shadow, water, train, fire } = inks
  let seed = 751003
  const rand = (n) =>
    Math.floor(n * ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296))
  const ref = (k) => `url(#${id}${k})`
  const grad = (k, stops) =>
    `<linearGradient id="${id}${k}" x2="0" y2="1">${stops.map(([i, c, a = 1]) => `<stop offset="${i}" stop-color="${c}" stop-opacity="${a}"/>`).join('')}</linearGradient>`
  const imprint = (k, x, y = 0, s = 1) =>
    `<use xlink:href="#${id}${k}" transform="translate(${x} ${y}) scale(${s})"/>`
  const group = (k, child) => `<g id="${id}${k}">${child}</g>`
  const tile = (k, w, h, marks, angle = 0) =>
    `<pattern id="${id}${k}" width="${w}" height="${h}" patternUnits="userSpaceOnUse" patternTransform="rotate(${angle})">${marks}</pattern>`

  // Use a small repeat of dry marks rather than a raster noise filter.
  const tooth = tile(
    'tooth',
    139,
    137,
    line(
      repeat(332, () => `M${rand(139)} ${rand(137)}h${1 + rand(3)}`),
      cream,
      1.3,
      0.75,
    ) +
      line(
        repeat(397, () => `M${rand(139)} ${rand(137)}h${1 + rand(2)}`),
        ink,
        1.6,
        0.7,
      ),
    -14,
  )
  const sunLines = tile('shade', 6, 8, line('M2 0v8', ink, 1.7), 30)
  const paper = tile('screen', 7, 7, disk(1.5, 1.5, 1.15, cream) + disk(5, 5, 1.1, cream), -8)
  const glow = `<radialGradient id="${id}glow"><stop stop-color="${cream}"/><stop offset=".52" stop-color="${fire}" stop-opacity=".36"/><stop offset="1" stop-color="${fire}" stop-opacity="0"/></radialGradient>`
  const defs =
    tooth +
    sunLines +
    paper +
    glow +
    grad('sky', [
      [0, sky],
      [0.49, sky],
      [0.67, blue],
      [0.85, dusk],
      [1, apricot],
    ]) +
    grad('river', [
      [0, apricot],
      [0.21, dusk],
      [0.63, water],
      [1, blue],
    ]) +
    grad('light', [
      [0, cream],
      [1, apricot, 0.5],
    ]) +
    grad('tail', [
      [0, ink, 0.94],
      [1, ink, 0],
    ])
  const mx = 430,
    my = 156,
    r = 108
  const skyPlate = 'M0-224H1500V393H0Z'
  const stars =
    path(skyPlate, ref('sky')) +
    path(skyPlate, ref('screen'), 0.11) +
    line(
      repeat(366, () => `M${rand(1499)} ${rand(465) - 221}h${1 + rand(3)}`),
      cream,
      2,
      0.6,
    ) +
    path(
      repeat(22, () => `M${rand(1480)} ${rand(216)}l1 5 5 1-5 1-1 5-1-5-5-1 5-1Z`),
      cream,
      0.94,
    )
  const moon =
    disk(mx, my, 266, ref('glow'), 0.69) +
    `<circle cx="${mx}" cy="${my}" r="121" fill="none" stroke="${cream}" stroke-width="1.2" opacity=".39"/>` +
    disk(mx, my, r, cream) +
    disk(mx, my, r, ref('shade'), 0.12) +
    path('M324 137Q331 231 431 232Q510 231 534 127Q552 235 445 263Q311 270 324 137', apricot, 0.3)
  // Narrow clouds, with light left on the lower edges.
  const drifts = repeat(22, (i) => {
    const x = rand(1775) - 257,
      y = 94 + rand(155),
      w = 44 + rand(252),
      h = 3 + rand(15)
    const crest = `M${x} ${y}q${round(w * 0.28)} -1 ${round(w * 0.37)} -${round(h * 0.5)}t${round(w * 0.28)} -1l${round(w * 0.35)} ${round(h * 0.42)}z`
    return (
      path(crest, i % 2 ? apricot : dusk, 0.24) +
      line(`M${x + 30} ${y + 1}h${round(w * 0.82)}m-44 4h82`, cream, 1.3, 0.31)
    )
  })
  function bank(y0, near) {
    let buildings = '',
      facing = '',
      aerials = '',
      lights = '',
      hatch = ''
    for (let x = -10; x < 1512; ) {
      const w = near ? 12 + rand(27) : 13 + rand(42)
      const y = y0 - rand(near ? 47 : 65) - round(39 * Math.cos(x * 0.0046 + 1.8) ** 6)
      const corner = rand(5),
        right = x + w
      buildings +=
        `M${x} 387V${y}` +
        (near && corner < 3 ? `l${w / 2} -${rand(9) + 6}L${right} ${y}` : `h${w}`) +
        'V387Z'
      if (corner === 4) buildings += `M${x + 3} ${y}v-7h${w - 6}v7Z`
      if (!rand(3)) aerials += `M${x + 5} ${y}v-${rand(20) + 7}m-6 4h13`
      facing += `M${x + 2} ${y}v${381 - y}h${round(w * 0.22)}V${y}z`
      if (!rand(3)) hatch += `M${x + 2} ${y}h${w}V380h-${w}z`
      for (let j = y + 5; j < (near ? 381 : 348); j += 9) {
        for (let i = x + 3; i < right - 4; i += 7)
          if (!rand(4)) lights += `M${i} ${j}h${rand(3) + 2}`
      }
      x += w + rand(4)
    }
    const c = near ? shadow : blue
    return (
      path(buildings, c) +
      line(aerials, c, 1.7) +
      path(facing, dusk, 0.42) +
      path(hatch, ref('shade'), 0.53) +
      line(lights, near ? fire : cream, 3.3, near ? 0.76 : 0.63)
    )
  }
  // The tapered spine and crown, seen over the district to the west.
  const skyline =
    `<g opacity=".65">` +
    path(
      'M-1 228l93-13 45 12 27-2 26 13 83-17 78 28 207-7 76 10 82-18 150 32 97-36 51 14 58-25 54 2 83-8 115 25 36-17 73 18 77-11v167H-1Z',
      blue,
      0.62,
    ) +
    path(
      'M52 320V165H60V147H64V131H67V147H71V165H81L85 320ZM115 320V200L147 193V320ZM901 309V190H925V174H938V309ZM982 321L993 133 1024 124 1034 320ZM1087 316V207H1109V184H1128V316ZM1337 317V178H1380V317Z',
      blue,
    ) +
    line('M993 134l31-10 7 135M1003 133v120m7-121v119M1353 185v64M67 132V91', dusk, 2) +
    line(
      repeat(12, (k) => `M995 ${140 + k * 8}h28`),
      apricot,
      2,
      0.55,
    ) +
    line(
      repeat(
        11,
        (k) => `M57 ${172 + k * 7}h4m7 0h8M1351 ${187 + k * 6}h16M908 ${195 + k * 5}h4m7 0h12`,
      ),
      fire,
      1.8,
      0.96,
    ) +
    line('M20 301h145M392 302h73M912 298h162M1086 211h40M1341 181h37', apricot, 1, 0.85) +
    disk(67, 91, 2, train) +
    bank(302, false) +
    '</g>' +
    bank(363, true) +
    path('M0 369l62 1 104-5 65 10 78-2 312 7 153-6 114-1 262-7 91-6 259 6v29H0Z', ink) +
    line(
      repeat(105, () => `M${rand(1500)} ${377 + rand(10)}h${1 + rand(4)}`),
      apricot,
      2,
    )

  const piers = [-66, 336, 738, 1140, 1542]
  const surface = 'M0 388H1500V566H0Z'
  const riverPlate =
    path(surface, ref('river')) +
    path(surface, ref('screen'), 0.23) +
    line(
      repeat(606, () => `M${rand(1550) - 48} ${389 + rand(180)}h${rand(55) + 5}`),
      ink,
      2.5,
      0.42,
    ) +
    line(
      repeat(196, () => `M${rand(1500)} ${389 + rand(155)}h${rand(18) + 2}`),
      cream,
      1.8,
      0.54,
    ) +
    repeat(20, () => {
      const x = rand(1480)
      return line(
        repeat(16, () => `M${x + rand(26)} ${388 + rand(87)}h${rand(11) + 2}`),
        fire,
        2.7,
        0.57,
      )
    }) +
    path('M346 388H514L614 565H280Z', ref('light'), 0.2) +
    line(
      repeat(180, () => {
        const yy = rand(178),
          pp = round(124 + yy * 0.63)
        return `M${mx + rand(pp) - round(pp * 0.6) + round(yy * 0.14)} ${388 + yy}h${rand(30) + 4}`
      }),
      cream,
      3.4,
      0.84,
    ) +
    piers
      .map(
        (x) =>
          path(`M${x - 19} 420l38-2 23 147h-80Z`, ref('tail')) +
          line(
            repeat(35, () => `M${x - 41 + rand(40)} ${421 + rand(128)}h${14 + rand(48)}`),
            shadow,
            3,
            0.76,
          ),
      )
      .join('')

  // Twin trusses. The near and far chords are offset by the width of the
  // railway. Rivets and lamp posts keep their scale as the spans repeat.
  const heights = [107, 148, 182, 211, 234, 251, 264, 275, 282, 286, 288]
  const roof = Array.from({ length: 21 }, (_, i) => [
    round((i - 10) * 20.1),
    heights[Math.abs(10 - i)],
  ])
  const web = roof
    .slice(1)
    .map(([x, y], i) => {
      const [a, b] = roof[i]
      return `M${a} ${b}V312` + (i >= 10 ? `M${a} ${b}L${x} 312` : `L${x} ${y}`)
    })
    .join('')
  const chord = 'M' + roof.map((p) => p.join(' ')).join('L')
  const iron = group(
    'arch',
    line(chord, ink, 8) +
      line(web, ink, 2.75) +
      line('M-4 113L-8 315H8L4 113M0 111V313', ink, 4.6) +
      line('M-200 291H200M-200 304H200', ink, 2.7) +
      line(chord, apricot, 1.3, 0.86) +
      line(roof.map(([x, y]) => `M${x - 2} ${y + 1}h4`).join(''), cream, 1.8, 0.79),
  )
  const pier = group(
    'pier',
    path('M-25 334H25V344H18L23 419H29V428H-29V419H-23L-18 344H-25Z', ink) +
      path('M-16 348H-4L-7 419H-20Z', water) +
      path('M-15 351H15L20 418H-20Z', ref('screen'), 0.21) +
      line('M-20 341h35M-11 350l-5 65M-29 424h51', apricot, 2, 0.74),
  )
  const rail = group(
    'rail',
    line('M0 317H1500M0 332H1500', ink, 11) +
      line('M0 316H1500M0 337H1500', fire, 1.4, 0.71) +
      line('M0 310H1500M0 306H1500', ink, 2) +
      line(
        repeat(90, (i) => `M${17 * i} 333l16-13M${17 * i} 320l16 13`),
        ink,
        4,
      ),
  )
  const coach = group(
    'coach',
    path('M0 0H100V30H0Z', shadow) +
      path('M0 0h100v5H0ZM0 21h100v6H0Z', train) +
      line('M1 1H99M3 21H98', cream, 1.8) +
      line(
        repeat(7, (i) => `M${7 + 13 * i} 13h8`),
        cream,
        8.3,
      ) +
      line('M46 13h8M85 13h8', fire, 8.3),
  )
  const trainHead =
    imprint('coach', -315, 281) +
    imprint('coach', -213, 281) +
    path('M-111 281h47l7-8h25l10 9 15 2 7 12v15h-111Z', train) +
    path('M-111 286h54l4-9h18l10 9h15l8 13h-109Z', ink) +
    line('M-108 283h49l7-9h19l11 10h15l8 13M-110 303h72l22-9H-3', cream, 2.4) +
    line('M-51 284h6m3 0h8M-105 293h10m4 0h10m4 0h10', fire, 6) +
    disk(-3, 296, 29, ref('glow')) +
    disk(-3, 296, 4.3, cream)
  const trusses = piers
    .map(
      (x) =>
        imprint('pier', x) +
        '<g opacity=".77">' +
        imprint('arch', x + 14, 6) +
        '</g>' +
        imprint('arch', x),
    )
    .join('')
  const bridge =
    trusses +
    imprint('rail', 0) +
    `<g transform="translate(594)"><g class="pt-train">${trainHead}</g></g>` +
    line(
      repeat(189, (i) => `M${i * 8} 309v9`),
      ink,
      2.1,
    ) +
    line('M0 309H1500', cream, 1.2, 0.87) +
    repeat(14, (i) => {
      const x = i * 115 + 6
      return (
        line(`M${x} 318v-41h6`, ink, 2.7) +
        disk(x + 6, 278, 21, ref('glow')) +
        disk(x + 6, 278, 3.4, cream)
      )
    })
  const barge = group(
    'barge',
    path('M0 0Q80 6 171-2L146 12H20ZM38 2v-16l22-8h51l17 23Z', ink) +
      path('M46-12l15-5h48l10 12H46Z', train) +
      line('M51-10h9m3 0h8m3 0h9m4 0h8m4 0h9', cream, 7) +
      line('M120-2v-32l18 21M100-1V-28', ink, 2.6) +
      line('M-13 16h148m-49 6h60m-101 3h40', ink, 3, 0.75) +
      disk(119, -31, 17, ref('glow')) +
      disk(119, -31, 2, cream),
  )
  const boats =
    imprint('barge', 127, 413, 0.56) +
    `<g transform="translate(934 468) scale(-1.04 1.04)">${imprint('barge', 0)}</g>` +
    line('M921 471h104m-76 5h50m-102 4h63m-22 7h25', cream, 2, 0.74)

  // The near bank. A small black cat faces the train instead of the viewer.
  const bankTop =
    'M0 449Q69 448 127 489T321 566H0ZM846 567Q913 542 989 530T1159 493Q1220 481 1301 449T1501 428V567Z'
  function reeds(x, y, n, h) {
    return path(
      repeat(n, () => {
        const a = rand(82) - 41,
          b = 18 + rand(h)
        return `M${x + rand(42)} ${y}q${round(a * 0.14)} -${round(b * 0.46)} ${a} -${b}q${round(-a * 0.64)} ${round(b * 0.54)} ${6 - a} ${b + 9}Z`
      }),
      ink,
    )
  }
  const foreground =
    path(bankTop, ink) +
    path(bankTop, ref('screen'), 0.13) +
    reeds(-16, 488, 21, 126) +
    reeds(53, 504, 26, 82) +
    reeds(87, 520, 18, 63) +
    reeds(1419, 480, 25, 126) +
    reeds(1340, 478, 21, 64) +
    reeds(1458, 470, 32, 134) +
    line('M58 461l74 35 72 29m859-16 211-47m-161 46 99-25m68-19 124-23', apricot, 2, 0.75)
  const cat =
    `<g transform="translate(1220 478)">` +
    path(
      'M-33 0q-6-18 5-48l-13-8 9-2q-6-9-5-22l-2-28 17 14q10-4 24-2l14-17 2 31q7 17-1 34Q54-8 31 6Q2 12-33 0Z',
      ink,
    ) +
    path('M24-22q15 26 46 8c28-16 57-2 38 20-6 6-14 3-11-3 7-12 3-19-18-6Q40 23 13-2Z', ink) +
    line('M-29-49l-11-6 8-2q-7-13-5-23l-2-27 16 14q9-5 23-2l16-16M-31-42l-3 25', fire, 2) +
    path('M-36-52q21 8 55-5l4 9q-21 13-55 6Z', train) +
    path('M18-56Q51-80 90-63t62-6l-13 16 14 2q-26 16-64 0T21-47Z', train) +
    line('M19-55Q52-78 88-63t64-6', apricot, 2.5) +
    '</g>'

  return (
    '<defs>' +
    defs +
    iron +
    pier +
    rail +
    coach +
    barge +
    '</defs>' +
    stars +
    moon +
    drifts +
    skyline +
    riverPlate +
    bridge +
    boats +
    foreground +
    cat +
    path('M0-224H1500V566H0Z', ref('tooth'), 0.26)
  )
}

// React supplies the prefix, never project or query text.
export function hanoiPlates(prefix) {
  return print('river' + prefix.replace(/[^a-zA-Z0-9_-]/g, '') + '-', false)
}

export function hanoiPoster(mark) {
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 -222.5 1500 787.5" width="1500" height="787.5">' +
    print('poster-', true) +
    '<g transform="translate(367.6 -145) scale(1.6)">' +
    mark.replace(/^<svg[^>]*>|<\/svg>\s*$/g, '') +
    '</g></svg>'
  )
}
