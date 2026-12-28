import { useState } from 'react'
import { CalendarDays, TriangleAlert, X } from 'lucide-react'
import { useLanguage } from '../Language'
import { reschedule } from '@/lib/ripple'
import type { PaceTrial } from '@/lib/pace'
import { dateConflicts, dayStamp } from '@/lib/timeline'
import type { PlanTask, ProjectPlan } from '@/lib/types'
import { keepSchedule, taskWindow } from '@/lib/task-dates'
import ScheduleChange, { reviewSchedule } from './ScheduleChange'
import BoardDialog from './BoardDialog'
import { periodLabel, timeLabel } from './board-logic'

export type EditSpan = { task: PlanTask; start: number; end: number; stepEstimate?: PaceTrial['step'] }
export type SaveSpan = (task: PlanTask, cascade?: boolean) => Promise<string | null>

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
  const { task, stepEstimate: step } = initial
  const [start, from] = useState(dayStamp(initial.start))
  const [end, to] = useState(dayStamp(initial.end))
  const [error, fail] = useState('')
  const [pending, lock] = useState(false)
  const [source] = useState(plan)
  const stale = source !== plan
  const originalStart = task.startDate ?? (step ? dayStamp(initial.start) : undefined)
  const unchanged = start === originalStart && end === task.dueDate
  const window = taskWindow(plan, { startDate: start, dueDate: end })
  const invalid = !start || !end || window.invalid || window.reversed
  const [choice, select] = useState('')
  const key = start + '/' + end
  const scenario =
    invalid || stale || unchanged
      ? null
      : reschedule(source, { ...task, startDate: start, dueDate: end })
  const cascade = !!scenario?.changes.length && choice === key && !scenario.outside
  const range = cascade ? taskWindow(plan, { startDate: start, dueDate: scenario.end }) : window
  const [pinned, pin] = useState<{
    start: string
    end: string
    cascade: boolean
    count: number
    finish: string
  }>()
  const risk = dateConflicts(source, task.id, start, end)
  const groups = [
    { title: t('Trùng lịch với việc cần xong trước'), items: risk.waitingOn.map((a) => a.title) },
    {
      title: t('Ảnh hưởng đến việc sau'),
      items: (cascade ? scenario!.pinned : risk.blocking).map((a) => a.title),
    },
    {
      title: t('Quá mốc bàn giao'),
      items: (cascade ? scenario!.milestones : risk.milestones).map((m) => m.name),
    },
  ].filter((g) => g.items.length)
  const nice = (s?: string | null) => (s ? timeLabel(s, t.language, true) : '…')
  const title = step ? t('Thử dời lịch') : t('Chỉnh ngày')
  function leave() {
    if (!pending) close()
  }
  async function apply() {
    if (pending || invalid || unchanged || stale) return
    lock(true)
    fail('')
    try {
      const problem = await commit({ ...task, startDate: start, dueDate: end }, cascade)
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
          {task.startDate && task.dueDate
            ? periodLabel(task.startDate, task.dueDate, t.language)
            : task.startDate
              ? t('Bắt đầu {0}', nice(task.startDate))
              : task.dueDate
                ? t('Hạn {0}', nice(task.dueDate))
                : t('Chưa đặt ngày')}
          {!unchanged && !invalid && !range.extended && (
            <>
              {' '}
              → <strong>{periodLabel(start, end, t.language)}</strong>
            </>
          )}
        </span>
      </p>
      {step && (
        <div className="gt-step-estimate">
          <strong>{t('Phần “{0}” có thể xong ngày {1}.', step.title, nice(step.finish))}</strong>
          <span>{t('Chọn hạn cho cả công việc, tính cả thời gian cho các bước còn lại.')}</span>
          {step.finish !== task.dueDate && (
            <button type="button" className="pt-link" disabled={pending || stale || end === step.finish}
              onClick={() => to(step.finish)}>
              {t('Thử hạn {0}', nice(step.finish))}
            </button>
          )}
        </div>
      )}
      <form
        className="gt-dates"
        onKeyDown={range.extended || cascade ? reviewSchedule : undefined}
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
            min="0001-01-01"
            max="9999-12-31"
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
            min="0001-01-01"
            max="9999-12-31"
            disabled={pending}
            onChange={(e) => to(e.target.value)}
          />
        </label>
        {scenario && !!scenario.changes.length && (
          <div className="pg-ripple">
            <label>
              <input
                type="checkbox"
                checked={cascade}
                disabled={pending || scenario.outside}
                onChange={(e) => select(e.target.checked ? key : '')}
              />
              <span>
                <b>{t('Dời cả {0} việc phụ thuộc', scenario.changes.length)}</b>
                <small>
                  {t(
                    'Giữ nguyên thời lượng. Việc đang làm, đã xong và mốc bàn giao vẫn giữ ngày cũ.',
                  )}
                </small>
              </span>
            </label>
            {scenario.outside && <p role="alert">{t('Chọn ngày hợp lệ.')}</p>}
            {cascade && (
              <ul>
                {scenario.changes.map(({ before, after, by }) => (
                  <li key={before.id}>
                    <span>{before.title}</span>
                    <small>
                      {nice(before.dueDate)} → {nice(after.dueDate)} · {t('Thêm {0} ngày', by)}
                    </small>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        {scenario && !!scenario.pinned.length && !cascade && (
          <p className="pg-no-shift">
            {t('Cần kiểm tra riêng')} · {scenario.pinned.map((t) => t.title).join(' · ')}
          </p>
        )}
        {!invalid && (!unchanged || pinned) && (
          <div className="pg-compare-days">
            {pinned && (
              <div>
                <small>{t('Đã ghim để so sánh')}</small>
                <span>
                  {nice(pinned.start)} → {nice(pinned.end)} · {t('{0} việc', pinned.count)} ·{' '}
                  {t('Hạn dự án {0}', nice(pinned.finish))}
                </span>
                <button
                  type="button"
                  className="pt-link"
                  disabled={pending}
                  onClick={() => {
                    from(pinned.start)
                    to(pinned.end)
                    select(pinned.cascade ? pinned.start + '/' + pinned.end : '')
                    fail('')
                  }}
                >
                  {t('Dùng phương án này')}
                </button>
              </div>
            )}
            {!unchanged && (
              <div>
                {pinned && (
                  <span>
                    {t('{0} việc', 1 + (cascade ? scenario!.changes.length : 0))} ·{' '}
                    {t('Hạn dự án {0}', nice(range.end))}
                  </span>
                )}
                <button
                  className="pt-link"
                  type="button"
                  disabled={pending}
                  onClick={() =>
                    pinned
                      ? pin(undefined)
                      : pin({
                          start,
                          end,
                          cascade,
                          count: 1 + (cascade ? scenario!.changes.length : 0),
                          finish: range.end,
                        })
                  }
                >
                  {pinned ? t('Bỏ ghim') : t('Ghim để so sánh ngày khác')}
                </button>
              </div>
            )}
          </div>
        )}
        <ScheduleChange
          plan={plan}
          range={range}
          reset={() => {
            const dates = keepSchedule(
              plan,
              { startDate: start, dueDate: end },
              {
                startDate: task.startDate ?? dayStamp(initial.start),
                dueDate: task.dueDate ?? dayStamp(initial.end),
              },
            )
            from(dates.startDate ?? '')
            to(dates.dueDate ?? '')
            fail('')
          }}
        />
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
            {!cascade && <small>{t('Các việc và mốc khác vẫn giữ ngày cũ.')}</small>}
          </div>
        )}
        {(error || !start || !end || stale) && (
          <p className="form-error" role="alert">
            {error ||
              (stale
                ? t('Bảng vừa thay đổi. Mở lại lịch để chọn ngày.')
                : t('Chọn ngày bắt đầu và hạn.'))}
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
            {range.extended ? t('Mở rộng lịch và lưu') : t('Lưu thay đổi')}
          </button>
        </div>
      </form>
    </BoardDialog>
  )
}
