import { memo, type CSSProperties } from 'react'
import type { TrialFrame } from '@/lib/rehearsal'
import NightCover from '../NightCover'

// The sample is a photo book. The same bridge appears as an annotated
// proof, an approval date, then a short print run. The illustration is
// driven by the controls, so it stays in sync when the film is paused.
export default memo(
  function PhotoPrint({ frame }: { frame: TrialFrame }) {
    const writing = frame.scene === 'write'
    const text = writing ? frame.count / 12 : 0
    const day = frame.scene === 'move' ? Number(frame.day) : 5
    const copies = frame.scene === 'print' ? frame.paid : 0
    return (
      <div
        className="pr-print"
        aria-hidden
        style={
          {
            '--pencil-x': 13 + text * 67 + '%',
            '--stroke': 100 - text * 100 + '%',
            '--slip': (day - 5) * 1.6 + 'deg',
            '--pile': copies > 10 ? 1 : copies > 0 ? 0.5 : 0,
          } as CSSProperties
        }
      >
        <div className="pr-stock">
          <div className="pr-proof-back" />
          <div className="pr-proof-back" />
          <div className="pr-sheet">
            <NightCover />
            <svg className="pr-ink" viewBox="0 0 270 36" preserveAspectRatio="none">
              <g
                fill="none"
                stroke="#554039"
                strokeWidth="1.55"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M4 16q12 -8 20 -6M14 22q6 -22 7 -13t-4 11q-3 3 10 -4t6 3 11 -4q0 6 5 2t12 0q4 2 10 -3l-5 6 14 -4 8 -8q-9 19 -9 12t12 -3 16 -2l-4 6q7 -6 12 -5l8 2q8 2 19 -4m7 2q9 -11 10 -9t-6 12q17 -7 16 0t13 -3 10 1 7 0l13 -3q-2 8 11 2l9 -1q4 -3 10 1l14 -5" />
                <path d="M4 25q65 4 118 0m12 0h23" opacity=".45" strokeWidth=".9" />
              </g>
            </svg>
            <svg
              className="pr-correction"
              viewBox="0 0 132 44"
              fill="none"
              stroke="#b34324"
              strokeLinecap="round"
              strokeWidth="2.4"
              data-review={writing && frame.review}
            >
              <path pathLength="1" d="M106 10C82 2 6 7 6 24S124 43 126 19C128 3 51 4 24 14" />
            </svg>
            <div className="pr-cloth" />
          </div>
          <svg className="pr-pencil" viewBox="0 0 235 20">
            <path d="M4 10 35 1h160v18H35z" fill="#f0c586" />
            <path d="M4 10 35 12h160v7H35z" fill="#cf9352" />
            <path d="M2 10 15 6.3v7.4z" fill="#332d30" />
            <path d="M35 1h163v18H35l-4-4 4-5-3-5z" fill="#c74e2f" />
            <path d="M35 1h162v5H32l-1-2z" fill="#fa9760" />
            <path d="M31 15h167v4H35z" fill="#902d1c" />
            <path d="M186 1h18v18h-18z" fill="#c2aa80" />
            <path d="M186 2h18m-18 3h18" stroke="#fff3bc" strokeWidth="2" />
            <path d="M189 0v20m12-20v20" stroke="#81664e" />
            <path d="M204 1h23q5 0 5 5v8q0 5-5 5h-23z" fill="#3c3530" />
          </svg>
          <svg className="pr-dates" viewBox="0 0 132 142">
            <rect x="5" y="10" width="122" height="124" rx="5" fill="#b69777" />
            <rect x="3" y="7" width="125" height="120" rx="5" fill="#fff6de" />
            <path d="M3 39V11q0-4 5-4h115q5 0 5 5v27" fill="#b64a29" />
            {[22, 44, 66, 88, 110].map((x) => (
              <g key={x}>
                <circle cx={x} cy="20" r="5" fill="#623327" />
                <path d={`M${x} 20V4`} stroke="#292328" strokeWidth="5" strokeLinecap="round" />
              </g>
            ))}
            <text
              x="66"
              y="103"
              textAnchor="middle"
              fontWeight="700"
              fontSize="67"
              fill="#30272d"
              key={day}
            >
              {String(day).padStart(2, '0')}
            </text>
            <path d="M20 113H112" stroke="#ccab89" />
          </svg>
        </div>
      </div>
    )
  },
  (was, now) => {
    const a = was.frame,
      b = now.frame
    return a.scene === 'write' && b.scene === 'write'
      ? a.count === b.count && a.review === b.review
      : a.scene === 'move' && b.scene === 'move'
        ? a.day === b.day
        : a.scene === 'print' && b.scene === 'print' && a.paid === b.paid
  },
)
