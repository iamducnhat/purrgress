import { pct } from './board/view'

export function ProgressDial({
  done,
  total,
  label = 'Tiến độ dự án',
}: {
  done: number
  total: number
  label?: string
}) {
  const progress = pct(done, total)
  return (
    <span
      className="pt-dial"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={progress}
      aria-valuetext={total ? done + ' / ' + total + ' việc' : 'Chưa có việc'}
    >
      <svg viewBox="0 0 80 80" aria-hidden="true">
        <circle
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
