import { useLanguage } from '@/components/Language'
import { pct } from './board/view'

export function ProgressDial({ done, total, label,units=done }: { done: number; total: number; label?: string;units?:number }) {
  const tr = useLanguage()
  const progress = pct(units, total)
  const explanation=units!==done ? tr('Tính cả phần đã làm trong từng việc. Mỗi việc có trọng số như nhau.') : undefined
  return (
    <span
      className="pt-dial"
      role="progressbar"
      aria-label={label ?? tr('Tiến độ dự án')}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={progress}
      title={explanation}
      aria-valuetext={total ? (units!==done?progress+'% · ':'') + tr('{0} / {1} việc', done, total) : tr('Chưa có việc')}
    >
      <svg viewBox="0 0 80 80" aria-hidden="true">
        <circle
          className="pt-dial-base"
          cx="40"
          cy="40"
          r="36"
          pathLength="100"
          stroke="var(--pt-track)"
          strokeWidth="5"
          fill="none"
        />
        <circle
          className="pt-dial-fill"
          opacity={progress ? 1 : 0}
          cx="40"
          cy="40"
          r="36"
          pathLength="100"
          stroke="currentColor"
          strokeWidth="5"
          fill="none"
          strokeDasharray="100 100"
          strokeDashoffset={100 - progress}
          transform="rotate(-90 40 40)"
        />
        <circle
          className="tb-dial-marks"
          cx="40" cy="40" r="36"
          pathLength="120"
          strokeDasharray="0.8 2.2"
          strokeWidth="10"
          stroke="var(--tb-dial-cut)"
          fill="none"
          transform="rotate(-90 40 40)"
        />
      </svg>
      <strong>
        {progress}
        <small>%</small>
      </strong>
    </span>
  )
}

export function ProgressLine({ done, total, label }: { done: number; total: number; label?: string }) {
  const n = total ? Math.min(total, 40) : 1
  return (
    <span
      className="pt-line"
      role={label ? 'progressbar' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      aria-valuemin={label ? 0 : undefined}
      aria-valuemax={label ? 100 : undefined}
      aria-valuenow={label ? pct(done, total) : undefined}
    >
      {Array.from({ length: n }, (_, i) => (
        <span key={i}>
          <i
            style={{
              width: Math.min(100, Math.max(0, ((total ? done / total : 0) * n - i) * 100)) + '%',
            }}
          />
        </span>
      ))}
    </span>
  )
}
