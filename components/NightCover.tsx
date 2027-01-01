import { memo, useId } from 'react'

// A small two-ink book cover for the photo project. Seeded marks stay still
// between renders and are batched into paths rather than thousands of nodes.
function riverPrint() {
  let seed = 7241
  const rand = (n: number) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return Math.floor((seed / 4294967296) * n)
  }
  let stars = '',
    spark = '',
    windows = '',
    river = '',
    lights = '',
    roofs = '',
    city = '',
    shade = '',
    etch = ''
  for (let i = 0; i < 336; i++) {
    const x = rand(600),
      y = rand(127)
    stars += 'M' + x + ' ' + y + 'h' + (i % 6 === 0 ? 1.4 : 0.45)
  }
  for (let i = 0; i < 12; i++) {
    const x = rand(590),
      y = 8 + rand(86)
    spark += 'M' + x + ' ' + y + 'v4m-2-2h4'
  }
  for (let x = -6; x < 604; ) {
    const w = 6 + rand(16)
    const h = 11 + rand(22) + Math.floor((1 - Math.sin((x / 600) * Math.PI)) * 22)
    const y = 144 - h
    city += 'M' + x + ' 148V' + y + 'h' + w + 'V148z'
    if (rand(3) === 0) city += 'M' + (x + 2) + ' ' + y + 'v-6h' + (w - 4) + 'v6z'
    if (rand(5) === 0) shade += 'M' + (x + 3) + ' ' + y + 'v-' + (5 + rand(14))
    for (let j = 0; j < h; j += 5)
      for (let k = 1; k < w - 3; k += 4)
        if (!rand(3)) windows += 'M' + (x + k) + ' ' + (y + 3 + j) + 'h2'
    x += w + 1
  }
  for (let x = -6; x < 600; ) {
    const w = 7 + rand(18),
      y = 130 + rand(14)
    roofs += 'M' + x + ' 153V' + y + 'l' + w / 2 + ' -' + (3 + rand(5)) + 'l' + w / 2 + ' 6V153z'
    for (let j = 0; j < 3; j++)
      lights += 'M' + (x + rand(w)) + ' ' + (y + rand(10)) + 'h' + (1 + rand(2))
    x += w
  }
  for (let i = 0; i < 650; i++) {
    const x = rand(610) - 10,
      y = 153 + rand(90)
    if ((x > 135 && x < 206 && rand(3) !== 0) || (x % 130 < 13 && rand(2)))
      lights += 'M' + x + ' ' + y + 'h' + (1 + rand(9))
    else river += 'M' + x + ' ' + y + 'h' + (3 + rand(16))
  }
  for (let i = 0; i < 1700; i++) {
    const x = rand(600),
      y = rand(245)
    etch += 'M' + x + ' ' + y + 'h' + (rand(2) + 0.6)
  }
  return { stars, spark, city, shade, windows, river, roofs, lights, etch }
}
const print = riverPrint()
const spans = [-98, 62, 222, 382, 542]
function girders() {
  const h = [118, 116, 114, 110, 104, 96, 85, 72, 56, 72, 85, 96, 104, 110, 114, 116, 118]
  let result = ''
  for (let j = 0; j < 16; j++) {
    const x = j * 10
    result += 'M' + x + ' ' + h[j] + 'L' + (x + 10) + ' 128V' + h[j + 1] + 'L' + x + ' 128Z'
  }
  return result
}
const beams = girders()

export default memo(function NightCover({ spread = false }: { spread?: boolean }) {
  // A cover in the player can sit over another in the page below it.
  // SVG fragment references are document-wide, even inside a modal.
  const prefix = useId()
  return (
    <svg
      className="pt-night"
      aria-hidden="true"
      viewBox="0 0 600 232"
      preserveAspectRatio={spread ? 'xMinYMid slice' : 'xMidYMid slice'}
      fill="none"
    >
      <defs>
        <linearGradient id={prefix+'-sky'} x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="var(--night)" />
          <stop offset="1" stopColor="var(--haze)" />
        </linearGradient>
        <linearGradient id={prefix+'-water'} x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="var(--haze)" />
          <stop offset=".95" stopColor="var(--night)" />
        </linearGradient>
        <pattern id={prefix+'-screen'} width="3" height="3" patternUnits="userSpaceOnUse">
          <circle cx="1" cy="1" r=".57" fill="var(--moon)" />
        </pattern>
        <pattern
          id={prefix+'-grain'}
          width="3"
          height="5"
          patternTransform="rotate(24)"
          patternUnits="userSpaceOnUse"
        >
          <path d="M0 0V5" stroke="var(--ink)" strokeWidth="1" />
        </pattern>
        <g id={prefix+'-span'}>
          <path d="M0 118Q49 114 80 56Q110 114 160 118" strokeWidth="3.4" />
          <path d={beams} strokeWidth="1.25" />
          <path d="M0 129H160M77 62L80 128L83 62" strokeWidth="2" />
          <path d="M78 56V128H82V56M2 120V129M158 120V129M80 133V170" strokeWidth="2" />
          <path d="M72 134H88V139H86L88 172H72L74 139H72Z" fill="var(--ink)" strokeWidth=".7" />
          <path
            d="M76 140L74 168M78 140L77 165M71 134H86"
            stroke="var(--moon)"
            opacity=".38"
            strokeWidth=".65"
          />
        </g>
      </defs>
      <rect width="600" height="160" fill={'url(#'+prefix+'-sky)'} />
      <path
        d={print.stars}
        stroke="var(--moon)"
        strokeWidth="1.15"
        strokeLinecap="round"
        opacity=".65"
      />
      <path d={print.spark} stroke="var(--moon)" strokeWidth=".8" />
      <circle cx="178" cy="75" r="46" fill="var(--moon)" />
      <circle cx="178" cy="75" r="46" fill={'url(#'+prefix+'-grain)'} opacity=".15" />
      <g stroke="var(--moon)" opacity=".32" strokeWidth=".8">
        <path d="M52 74h104m-85 3h54m-26 3h46M195 53h83m-70 3h86m-67 3h33M319 83h96m-70 3h88M8 33h49m-66 3h53" />
        <circle cx="178" cy="75" r="50" />
        <circle cx="178" cy="75" r="55" opacity=".6" />
      </g>
      <path
        d="M-5 119L42 103L66 110L118 93L168 113L216 82L268 95L325 80L384 107L444 87L514 92L602 70V160H-5Z"
        fill="var(--ink)"
        opacity=".2"
      />
      <path d={print.city} fill="var(--ink)" opacity=".52" />
      <path d={print.shade} stroke="var(--ink)" />
      <path d={print.windows} stroke="var(--moon)" strokeWidth="1.1" opacity=".64" />
      <path d={print.roofs} fill="var(--ink)" />
      <rect y="150" width="600" height="86" fill={'url(#'+prefix+'-water)'} />
      <path d={print.river} stroke="var(--ink)" strokeWidth="1" opacity=".6" />
      <g stroke="var(--ink)">
        {spans.map((x) => (
          <use key={x} href={'#'+prefix+'-span'} x={x} />
        ))}
        <path d="M-1 131H601" strokeWidth="6" />
        <path d="M-1 121H601M-1 124H601" strokeWidth="1" />
        <path d="M0 135H600M0 126H600" stroke="var(--moon)" opacity=".64" strokeWidth=".7" />
        <path d="M0 123H600" strokeWidth="5" strokeDasharray="1 4" />
      </g>
      <g className="pt-train" fill="var(--ink)" stroke="var(--moon)">
        <path d="M-103 128V118H-12L-6 119L0 126V128Z" strokeWidth=".6" />
        <path d="M-100 122H-11" strokeDasharray="4 4" strokeWidth="3" />
        <circle cx="-3" cy="125" r="1.2" fill="var(--moon)" />
      </g>
      <path d={print.lights} stroke="var(--moon)" strokeWidth="1.05" opacity=".86" />
      <path
        d="M0 198L37 186L65 189L108 209L130 211L206 232H0ZM326 234L377 211L412 203L462 203L512 189L600 166V233Z"
        fill="var(--ink)"
      />
      <path d="M265 193h65l-6 4h-52z M288 192v-6l4-2h19l5 8z" fill="var(--ink)" />
      <path d="M291 189h20" stroke="var(--moon)" strokeWidth="2" strokeDasharray="3 2" />
      <g opacity=".17">
        <rect width="600" height="232" fill={'url(#'+prefix+'-screen)'} />
        <path d={print.etch} stroke="var(--moon)" strokeWidth=".8" />
      </g>
    </svg>
  )
})
