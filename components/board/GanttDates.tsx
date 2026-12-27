import { useState } from 'react'
import { CalendarDays, TriangleAlert, X } from 'lucide-react'
import { useLanguage } from '../Language'
import { dateConflicts, dayStamp } from '@/lib/timeline'
import type { PlanTask, ProjectPlan } from '@/lib/types'
import BoardDialog from './BoardDialog'
import { timeLabel } from './board-logic'

export type EditSpan = { task: PlanTask; start: number; end: number }
export type SaveSpan = (task: PlanTask) => Promise<string | null>

export default function GanttDates({
  plan,
  initial,
  commit,
  close,
}: {
  plan: ProjectPlan
  initial: EditSpan
  commit: SaveSpan
  close: () => void
}) {
  const t = useLanguage()
  const { task } = initial
  const [start, from] = useState(dayStamp(initial.start))
  const [end, to] = useState(dayStamp(initial.end))
  const [error, fail] = useState('')
  const [pending, lock] = useState(false)
  const [source] = useState(plan)
  const stale = source !== plan
  const unchanged = start === task.startDate && end === task.dueDate
  const invalid =
    !start || !end || end < start || start < plan.project.startDate || end > plan.project.endDate
  const risk = dateConflicts(source, task.id, start, end)
  const groups = [
    { title: t('Trùng lịch với việc cần xong trước'), items: risk.waitingOn.map((a) => a.title) },
    { title: t('Ảnh hưởng đến việc sau'), items: risk.blocking.map((a) => a.title) },
    { title: t('Quá mốc bàn giao'), items: risk.milestones.map((m) => m.name) },
  ].filter((g) => g.items.length)
  const nice = (s?: string | null) => (s ? timeLabel(s, t.language, true) : '…')
  const title = t('Chỉnh ngày')
  function leave() {
    if (!pending) close()
  }
  async function apply() {
    if (pending || invalid || unchanged || stale) return
    lock(true)
    fail('')
    try {
      const problem = await commit({ ...task, startDate: start, dueDate: end })
      if (problem) fail(problem)
      else close()
    } catch {
      fail(t('Không thể lưu kế hoạch.'))
    } finally {
      lock(false)
    }
  }
  return (
    <BoardDialog title={title} onClose={leave}>
      <div className="pt-modal-head">
        <h2>{title}</h2>
        <button
          type="button"
          className="pt-ghost"
          aria-label={t('Đóng')}
          disabled={pending}
          onClick={leave}
        >
          <X size={18} />
        </button>
      </div>
      <p className="pt-confirm-title">{task.title}</p>
      <p className="gt-before" aria-live="polite">
        <CalendarDays size={15} />
        <span>
          {task.startDate || task.dueDate
            ? nice(task.startDate) + ' – ' + nice(task.dueDate)
            : t('Chưa đặt ngày')}
          {!unchanged && !invalid && (
            <>
              {' '}
              →{' '}
              <strong>
                {nice(start)} – {nice(end)}
              </strong>
            </>
          )}
        </span>
      </p>
      <form
        className="gt-dates"
        onSubmit={(e) => {
          e.preventDefault()
          void apply()
        }}
      >
        <label className="field">
          <span>{t('Ngày bắt đầu')}</span>
          <input
            required
            type="date"
            value={start}
            min={plan.project.startDate}
            max={plan.project.endDate}
            disabled={pending}
            onChange={(e) => from(e.target.value)}
          />
        </label>
        <label className="field">
          <span>{t('Hạn')}</span>
          <input
            required
            type="date"
            value={end}
            min={plan.project.startDate}
            max={plan.project.endDate}
            disabled={pending}
            onChange={(e) => to(e.target.value)}
          />
        </label>
        {!invalid && groups.length > 0 && (
          <div className="gt-risk" role="status">
            {groups.map((g) => (
              <div key={g.title}>
                <strong>
                  <TriangleAlert size={14} />
                  {g.title}
                </strong>
                <p>{g.items.join(' · ')}</p>
              </div>
            ))}
            <small>{t('Các việc và mốc khác vẫn giữ ngày cũ.')}</small>
          </div>
        )}
        {(error || invalid || stale) && (
          <p className="form-error" role="alert">
            {error ||
              (stale
                ? t('Bảng vừa thay đổi. Mở lại lịch để chọn ngày.')
                : t('Ngày bắt đầu phải nằm trong dự án và không muộn hơn hạn giao.'))}
          </p>
        )}
        <div className="pt-actions">
          <button type="button" className="pt-quiet" disabled={pending} onClick={leave}>
            {t('Hủy')}
          </button>
          <button
            type="submit"
            className="primary-action"
            disabled={pending || invalid || unchanged || stale}
          >
            {t('Lưu thay đổi')}
          </button>
        </div>
      </form>
    </BoardDialog>
  )
}
