import { useId, useState, type CSSProperties } from 'react'
import { CircleHelp, ArrowRight } from 'lucide-react'
import { quadrant, score, setUrgency, type Quadrant } from '@/lib/priority'
import type { PlanTask } from '@/lib/types'
import type { Message } from '@/lib/i18n'
import { useLanguage } from '../Language'

export const quadrantLabels = {
  now: 'Cần xử lý trước',
  plan: 'Lên lịch',
  help: 'Nhờ giúp',
  later: 'Để sau',
} as const satisfies Record<Quadrant, Message>
export const rule =
  'Từ 50 điểm là quan trọng. Khi chọn “Theo hạn”, việc quá hạn hoặc đến hạn hôm nay hay ngày mai được xem là gấp.'

export function PriorityControls({
  task,
  today,
  change,
}: {
  task: PlanTask
  today: string
  change: (task: PlanTask) => void
}) {
  const tr = useLanguage()
  const id = useId()
  const points = score(task.priority)
  const [help, setHelp] = useState(false)
  const [input, setInput] = useState<string | null>(null)
  const group = quadrant(task, today)
  const current = tr(quadrantLabels[group])
  function setScore(value: number) {
    if (Number.isInteger(value) && value >= 0 && value <= 100) change({ ...task, priority: value })
  }
  return (
    <div className="pg-priority" style={{ '--pg-score': points + '%' } as CSSProperties}>
      <div className="pg-priority-head">
        <label htmlFor={id}>{tr('Ưu tiên')}</label>
        <button
          type="button"
          className="pt-ghost"
          aria-label={tr('Cách xếp việc')}
          title={tr('Cách xếp việc')}
          aria-expanded={help}
          aria-controls={id + '-rules'}
          onClick={() => setHelp(!help)}
        >
          <CircleHelp size={15} />
        </button>
        <span aria-live="polite">
          <ArrowRight size={13} />
          {current}
        </span>
      </div>
      <p className="pt-hint" id={id + '-rules'} hidden={!help}>
        {tr(rule)}
      </p>
      <div className="pg-priority-value">
        <input
          type="range"
          id={id}
          data-task-priority
          min={0}
          max={100}
          step={1}
          value={points}
          aria-valuetext={points + '/100 · ' + current}
          aria-describedby={id + '-rules'}
          onChange={(e) => {
            setInput(null)
            setScore(e.target.valueAsNumber)
          }}
        />
        <label className="pg-score-value">
          <input
            type="number"
            min={0}
            max={100}
            required
            step={1}
            inputMode="numeric"
            aria-label={tr('Điểm ưu tiên')}
            value={input ?? points}
            onFocus={(e) => e.currentTarget.select()}
            onChange={(e) => {
              setInput(e.target.value)
              setScore(e.target.valueAsNumber)
            }}
            onBlur={(e) => {
              if (e.target.validity.valid || e.target.value === '') setInput(null)
            }}
          />
          <span>/100</span>
        </label>
      </div>
      <div className="pg-priority-urgency" role="group" aria-label={tr('Độ gấp')}>
        <span>{tr('Độ gấp')}</span>
        <div>
          {(['auto', 'urgent', 'later'] as const).map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={(task.urgency ?? 'auto') === option}
              onClick={() => change(setUrgency(task, option))}
            >
              {option === 'auto'
                ? tr('Theo hạn')
                : option === 'urgent'
                  ? tr('Gấp')
                  : tr('Chưa gấp')}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
