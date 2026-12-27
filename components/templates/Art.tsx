import { useId } from 'react'
import type { Summary } from '@/lib/hub'

// The originals have their own small, screen-printed scenes. Derive a
// stable cover for a community item without asking its author for an image.
const covers = [
  'photo-book',
  'launch-week',
  'study-plan',
  'proof-pages',
  'field-notes',
  'release-check',
  'print-run',
]
const palettes = [
  ['#c7d2fa', '#26386b', '#ff9564', '#fff2d6'],
  ['#ffce9f', '#642722', '#eb5f37', '#fff2cd'],
  ['#cedfbe', '#284c3f', '#77a680', '#fff8dc'],
  ['#fff0bd', '#653934', '#f78a53', '#fffbe6'],
  ['#e8d4f7', '#3e3162', '#b084cb', '#fff4db'],
  ['#b4dedf', '#133e4c', '#429aa0', '#fff3c9'],
  ['#ecb5ab', '#3e2544', '#e56c49', '#fff2d7'],
]
const range = (n: number) => Array.from({ length: n }, (_, i) => i)
export function Cover({ item }: { item: Pick<Summary, 'id' | 'kind' | 'category'> }) {
  const id = useId().replaceAll(':', '')
  const k = covers.indexOf(item.id)
  const variant =
    k < 0
      ? item.kind === 'bundle'
        ? 5
        : item.kind === 'workflow'
          ? 3
          : item.category === 'creative'
            ? 0
            : item.category === 'study'
              ? 2
              : 1
      : k
  const tint = k < 0 ? [...item.id].reduce((n, c) => n + c.charCodeAt(0), 0) % palettes.length : k
  const [sky, ink, spot, paper] = palettes[tint]
  const dots = 'd' + id
  const stripes = 's' + id
  const stroke = {
    stroke: ink,
    strokeWidth: 2.6,
    strokeLinejoin: 'round' as const,
    strokeLinecap: 'round' as const,
  }
  return (
    <svg
      className="hub-art"
      viewBox="0 0 460 180"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      style={{ background: sky }}
    >
      <defs>
        <pattern id={dots} patternUnits="userSpaceOnUse" width="5" height="5">
          <circle fill={ink} cx="1.5" cy="1.5" r=".87" />
        </pattern>
        <pattern
          id={stripes}
          width="4"
          height="4"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(30)"
        >
          <path d="M0 0v4" stroke={ink} strokeWidth="1.4" />
        </pattern>
      </defs>
      <rect width="460" height="180" fill={'url(#' + dots + ')'} opacity=".14" />
      {variant === 0 && (
        <>
          <circle cx="286" cy="77" r="52" fill={paper} />
          <circle cx="286" cy="77" r="43" fill={spot} />
          {range(20).map((i) => (
            <path
              key={i}
              d={
                'M0 ' +
                (35 + i * 6) +
                ' Q80 ' +
                (8 + i * 7) +
                ' 179 ' +
                (65 + i * 4) +
                ' T460 ' +
                (40 + i * 7)
              }
              stroke={ink}
              strokeWidth=".9"
              fill="none"
              opacity=".31"
            />
          ))}
          <path
            fill={ink}
            d="M0 80L39 57 69 76 92 63 135 90 173 68 213 82 248 113 310 96 371 55 397 66 443 47 460 65V180H0Z"
          />
          <path fill={sky} d="M0 143Q72 123 120 131L191 124 248 126 330 121 460 127V180H0Z" />
          {range(52).map((i) => (
            <rect
              key={i}
              x={(i * 41) % 464}
              y={130 + ((i * 19) % 50)}
              width={5 + ((i * 7) % 22)}
              height={i % 4 ? 1.8 : 3.8}
              fill={i % 4 === 0 ? paper : ink}
            />
          ))}
          <g transform="translate(137 97) rotate(-8)" {...stroke}>
            <rect
              x="-55"
              y="-50"
              width="125"
              height="112"
              fill={spot}
              rx="3"
              transform="rotate(-7)"
            />
            <rect x="-49" y="-54" width="125" height="112" fill={paper} rx="3" />
            <rect x="-39" y="-43" width="105" height="76" fill={sky} stroke="none" />
            <circle cx="31" cy="-19" r="15" fill={spot} stroke="none" />
            <path d="M-39 3L-17 -15 20 11 44 -7 66 12V33H-39Z" fill={ink} stroke="none" />
            <path
              d="M-24 9L3 5 52 27H-30Z"
              fill={'url(#' + dots + ')'}
              stroke={paper}
              strokeWidth="1.2"
            />
            <path d="M-13 43h51" strokeWidth="2" />
          </g>
        </>
      )}
      {variant === 1 && (
        <>
          <circle cx="237" cy="91" r="76" fill={spot} />
          {range(13).map((i) => (
            <path
              d={
                'M230 90L' +
                (230 + 240 * Math.cos(i * 0.48)) +
                ' ' +
                (90 + 150 * Math.sin(i * 0.48))
              }
              key={i}
              stroke={paper}
              strokeWidth="1.5"
              opacity=".68"
            />
          ))}
          <path
            d="M-20 139C110 195 129 48 52 76S91 186 201 110"
            fill="none"
            stroke={ink}
            strokeDasharray="7 5"
            strokeWidth="2.4"
          />
          <g {...stroke} transform="translate(2 0) rotate(-4 232 90)">
            <path d="M117 78 339 38 200 153 187 105Z" fill={paper} />
            <path d="M187 105 339 38 200 153Z" fill={ink} />
            <path d="M201 116 339 38 200 153Z" fill={sky} />
            <path d="M201 116 339 38 268 151Z" fill={paper} />
            <path d="M201 116 339 38 268 151Z" fill={'url(#' + stripes + ')'} opacity=".48" />
          </g>
          <path
            d="M352 66h35m-50 11h73M97 45h73m-97 8h52"
            stroke={ink}
            fill="none"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </>
      )}
      {variant === 2 && (
        <>
          <circle cx="219" cy="110" r="95" fill={spot} />
          <g {...stroke} transform="translate(228 102) rotate(6)">
            <path d="M-100 -30v67l87 14q15 10 29 0l93 -21v-69L0 -21Z" fill={ink} />
            <path d="M-99 -33v62l95 15 110 -22v-65L0 -21Z" fill={paper} />
            <path
              d="M0 -18Q-22 -41 -92 -42V21Q-21 22 0 40Q16 23 99 15V-47Q24 -47 0 -18Z"
              fill={paper}
            />
            {range(5).map((i) => (
              <path
                key={i}
                strokeWidth="1.7"
                fill="none"
                d={'M-78 ' + (-26 + i * 8) + 'q44 3 61 13M18 ' + (-11 + i * 8) + 'q17 -13 67 -17'}
              />
            ))}
            <path d="M0 -18V40" fill="none" />
            <path d="M49 -40v38l10 -11 10 6V-45Z" fill={spot} />
          </g>
          <path
            d="M178 70L181 26Q184 19 205 37Q224 32 241 36Q264 14 264 30L267 62Q267 85 243 89L201 87Q179 85 178 70"
            fill={ink}
          />
          <path
            d="M199 59l6 4 7 -4m21 0 7 4 6 -4"
            fill="none"
            stroke={paper}
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <path
            d="M131 128Q63 112 86 68Q99 49 112 69Q116 81 103 87Q100 103 140 104"
            fill="none"
            stroke={ink}
            strokeWidth="12"
            strokeLinecap="round"
          />
        </>
      )}
      {variant === 3 && (
        <>
          <g transform="translate(219 88) rotate(-9)" {...stroke}>
            <rect
              x="-82"
              y="-48"
              width="142"
              height="113"
              rx="4"
              fill={spot}
              transform="rotate(-5)"
            />
            <rect x="-74" y="-59" width="145" height="118" rx="4" fill={paper} />
            {range(8).map((i) => (
              <path
                key={i}
                d={'M-55 ' + (-39 + i * 10) + 'h' + (i % 3 === 0 ? 72 : 110)}
                strokeWidth={i === 0 ? 5 : 2}
              />
            ))}
          </g>
          <circle cx="268" cy="81" r="43" fill={ink} />
          <circle cx="268" cy="81" r="36" fill={sky} />
          <path d="M296 110l42 36" stroke={ink} strokeWidth="18" strokeLinecap="round" />
          <path
            d="M248 83l13 12 26 -31"
            fill="none"
            stroke={ink}
            strokeWidth="8"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          <path
            d="M249 80l13 12 26 -31"
            fill="none"
            stroke={spot}
            strokeWidth="6"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        </>
      )}
      {variant === 4 && (
        <>
          {range(61).map((i) => {
            const length = 4 + Math.abs(Math.sin(i * 0.29) * Math.cos(i * 0.107)) * 59
            return (
              <path
                key={i}
                d={'M' + i * 8 + ' ' + (92 - length) + 'v' + 2 * length}
                stroke={ink}
                opacity=".68"
                strokeWidth="3"
                strokeLinecap="round"
              />
            )
          })}
          <g {...stroke} transform="translate(230 90) rotate(8)">
            <rect x="-42" y="-58" rx="40" width="84" height="85" fill={spot} />
            <path
              d="M-41 -19v15a41 41 0 0 0 82 0v-15M0 39V60M-32 61h64"
              fill="none"
              strokeWidth="7"
            />
            <rect x="-29" y="-69" width="58" height="88" rx="29" fill={paper} />
            {range(6).map((i) => (
              <path key={i} d={'M-28 ' + (-45 + 9 * i) + 'h16m24 0h16'} strokeWidth="4" />
            ))}
          </g>
        </>
      )}
      {variant === 5 && (
        <>
          <path
            d="M-10 95H102Q128 95 128 68V60Q128 46 151 46H260Q281 46 281 65V69Q281 92 305 92H471M83 95Q128 95 128 122Q128 139 151 139H259Q281 139 281 117Q281 92 305 92"
            stroke={ink}
            strokeWidth="4"
            fill="none"
          />
          {[
            [90, 95],
            [194, 46],
            [194, 139],
            [332, 92],
          ].map(([x, y], i) => (
            <g key={i} transform={'translate(' + x + ' ' + y + ')'} {...stroke}>
              <rect x="-19" y="-18" width="46" height="46" rx="13" fill={ink} />
              <rect x="-23" y="-23" width="46" height="46" rx="13" fill={i === 3 ? ink : paper} />
              {i === 0 ? (
                <circle r="11" fill={spot} />
              ) : (
                <path
                  d="M-10 0l7 8 14 -17"
                  stroke={i === 3 ? paper : ink}
                  strokeWidth="4"
                  fill="none"
                />
              )}
            </g>
          ))}
        </>
      )}
      {variant === 6 && (
        <>
          <g transform="translate(216,91) rotate(-8)" {...stroke}>
            <path
              d="M-115 -53 Q-68 -66 0 -48 Q67 -68 115 -54 V67 Q68 52 0 71 Q-64 53 -115 67Z"
              fill={ink}
            />
            <path
              d="M-110 -65 Q-68 -80 0 -56 Q59 -78 110 -64 V56 Q53 45 0 63 Q-62 46 -110 57Z"
              fill={paper}
            />
            <path d="M0 -56V61" />
            <rect x="-93" y="-47" width="76" height="65" fill={sky} />
            <circle cx="-72" cy="-25" r="12" fill={spot} />
            <path d="M-93 7L-63 -9L-53 -3L-36 -28L-17 -8V18H-93Z" fill={ink} />
            <path d="M-93 31H-38M17 -37H88M17 -25H78M17 -13H89M17 -1H66M17 11H89M17 23H55" />
            <path d="M-91 42H-17" stroke={spot} />
          </g>
          <g {...stroke} transform="translate(319 99) rotate(9)">
            <path d="M24 24L67 67L55 78L12 34Z" fill={ink} />
            <circle r="44" fill={spot} />
            <circle r="36" fill={paper} />
            <path d="M-18 -2L-5 13L20 -15" strokeWidth="8" fill="none" />
          </g>
        </>
      )}
      {[
        [61, 41],
        [382, 112],
        [145, 26],
        [333, 151],
      ].map(([x, y], i) => (
        <path
          key={i}
          d={'M' + x + ' ' + y + 'q9 0 10 -10q0 10 10 10q-10 0 -10 10q-1 -10 -10 -10'}
          fill={i % 2 ? paper : ink}
          opacity=".74"
        />
      ))}
    </svg>
  )
}
