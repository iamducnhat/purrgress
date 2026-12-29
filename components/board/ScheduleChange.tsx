import type { KeyboardEvent } from 'react'
import { useLanguage } from '../Language'
import { timeLabel } from './board-logic'
import type { ProjectPlan } from '@/lib/types'
import type { taskWindow } from '@/lib/task-dates'

// Enter in an input would implicitly press the primary button. When that
// button would also change the project's schedule, move focus to it first.
export function reviewSchedule(event: KeyboardEvent<HTMLFormElement>) {
  if (
    event.key !== 'Enter' ||
    event.nativeEvent.isComposing ||
    !(event.target instanceof HTMLInputElement) ||
    event.defaultPrevented
  )
    return
  const button = event.currentTarget.querySelector<HTMLButtonElement>(
    'button[type="submit"]:enabled',
  )
  if (!button) return
  event.preventDefault()
  button.focus()
}

// Inline, so that declining a date change never discards the rest of a task.
export default function ScheduleChange({
  plan,
  range,
  reset,
  disabled = false,
}: {
  plan: ProjectPlan
  range: ReturnType<typeof taskWindow>
  reset: () => void
  disabled?: boolean
}) {
  const tr = useLanguage()
  const label = (value: string) => timeLabel(value, tr.language, true)
  if (range.invalid || range.reversed)
    return (
      <p role="alert" className="pg-date-issue form-error">
        {range.invalid ? tr('Chọn ngày hợp lệ.') : tr('Hạn không thể sớm hơn ngày bắt đầu.')}
      </p>
    )
  if (!range.extended) return null
  const earlier = range.start !== plan.project.startDate
  const later = range.end !== plan.project.endDate
  return (
    <div className="pg-extend" role="status">
      <span>
        {earlier && later
          ? tr('Đổi lịch dự án thành {0} – {1}?', label(range.start), label(range.end))
          : earlier
            ? tr(
                'Bắt đầu dự án từ {0} thay vì {1}?',
                label(range.start),
                label(plan.project.startDate),
              )
            : tr(
                'Kéo dài dự án đến {0} thay vì {1}?',
                label(range.end),
                label(plan.project.endDate),
              )}
      </span>
      <button type="button" className="pt-quiet" onClick={reset} disabled={disabled}>
        {tr('Giữ lịch cũ')}
      </button>
    </div>
  )
}
