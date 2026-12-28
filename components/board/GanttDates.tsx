import { useState, type Ref } from 'react'
import { ArrowLeft, CalendarDays, TriangleAlert, X } from 'lucide-react'
import { useLanguage } from '../Language'
import { reschedule } from '@/lib/ripple'
import { remainingSteps, type PaceTrial } from '@/lib/pace'
import { dateConflicts, dayNumber, dayStamp } from '@/lib/timeline'
import type { PlanTask, ProjectPlan } from '@/lib/types'
import { keepSchedule, taskWindow } from '@/lib/task-dates'
import ScheduleChange, { reviewSchedule } from './ScheduleChange'
import BoardDialog from './BoardDialog'
import { timeLabel } from './board-logic'

export type EditSpan = {
  task: PlanTask
  start: number
  end: number
  forecast?: PaceTrial
}
export type SaveSpan = (task: PlanTask, cascade?: boolean) => Promise<string | null>

export type DateEditorProps = {
  plan: ProjectPlan
  initial: EditSpan
  commit: SaveSpan
  close: () => void
}

export default function GanttDates({
  plan,
  initial,
  commit,
  close,
  back,
}: DateEditorProps & { back?: Ref<HTMLButtonElement> }) {
  const t = useLanguage()
  const { task, forecast } = initial
  const step = forecast?.step
  // A forecast changes the deadline. Do not silently save the Gantt chart's
  // inferred start as an actual start date just because the deadline moved.
  const optionalStart = !!forecast && !task.startDate
  const [start, from] = useState(optionalStart ? '' : dayStamp(initial.start))
  const [end, setEnd] = useState(dayStamp(initial.end))
  const [budget, setBudget] = useState<{ value: string; invalid: boolean }>()
  function to(date: string) {
    setBudget(undefined)
    setEnd(date)
  }
  const [error, fail] = useState('')
  const [pending, lock] = useState(false)
  const [source] = useState(plan)
  const stale = source !== plan
  const originalStart = task.startDate ?? ''
  const unchanged = start === originalStart && end === task.dueDate
  const change = { ...task, ...(start && { startDate: start }), dueDate: end }
  const window = taskWindow(plan, change)
  const missing = (!start && !optionalStart) || !end
  const invalid = missing || budget?.invalid || window.invalid || window.reversed
  const [choice, select] = useState('')
  const key = start + '/' + end
  const scenario =
    invalid || stale || unchanged
      ? null
      : reschedule(source, change)
  const cascade = !!scenario?.changes.length && choice === key && !scenario.outside
  const range = cascade ? taskWindow(plan, { startDate: start, dueDate: scenario.end }) : window
  const [pinned, pin] = useState<{
    start: string
    end: string
    cascade: boolean
    count: number
    finish: string
  }>()
  const risk = dateConflicts(source, task.id, start || end, end)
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
  const rest = step && remainingSteps(task, step.part)
  const daysAfter = step && end ? dayNumber(end) - dayNumber(step.finish) : -1
  const maxDays = step ? dayNumber('9999-12-31') - dayNumber(step.finish) : 0
  const showChange = !invalid && !unchanged
  const title = step || back ? t('Thử dời lịch') : t('Chỉnh ngày')
  function leave() {
    if (!pending) close()
  }
  async function apply() {
    if (pending || invalid || unchanged || stale) return
    lock(true)
    fail('')
    try {
      const problem = await commit(change, cascade)
      if (problem) fail(problem)
      else close()
    } catch {
      fail(t('Không thể lưu kế hoạch.'))
    } finally {
      lock(false)
    }
  }
  const body = (
    <>
      <p className="pt-confirm-title">{task.title}</p>
      <div className="gt-before" aria-live="polite">
        <CalendarDays size={15} />
        <div>
          <div>
            {task.dueDate ? t('Hạn {0}', nice(task.dueDate)) : t('Chưa đặt hạn')}
            {showChange && task.dueDate !== end && <> → <strong>{nice(end)}</strong></>}
          </div>
          {(task.startDate || (showChange && start !== originalStart)) && (
            <div>
              {t('Bắt đầu {0}', nice(task.startDate ?? start))}
              {task.startDate && showChange && start !== originalStart && <> → <strong>{nice(start)}</strong></>}
            </div>
          )}
        </div>
      </div>
      {step && (
        <div className="gt-step-estimate">
          <strong>{t('Phần “{0}” có thể xong ngày {1}.', step.title, nice(step.finish))}</strong>
          {rest?.length ? (
            <>
              <span>{t('Còn lại')} · {rest.map(({ title, conditional }) =>
                conditional ? t('{0} (nếu cần)', title) : title).join(' · ')}</span>
              <label className="field gt-budget">
                <span>{t('Số ngày cho các bước còn lại')}</span>
                <input
                  type="number"
                  min={0}
                  max={maxDays}
                  step={1}
                  aria-invalid={budget?.invalid || undefined}
                  inputMode="numeric"
                  placeholder="…"
                  disabled={pending || stale}
                  value={budget?.value ?? (daysAfter >= 0 ? daysAfter : '')}
                  onChange={({ currentTarget: input }) => {
                    const valid = input.validity.valid
                    setBudget({ value: input.value, invalid: !valid })
                    setEnd(valid && input.value ? dayStamp(dayNumber(step.finish) + input.valueAsNumber) : dayStamp(initial.end))
                    select('')
                    fail('')
                  }}
                />
              </label>
              {budget?.invalid && (
                <span role="alert" className="form-error">
                  {Number(budget.value) > maxDays
                    ? t('Nhập số nguyên từ 0 đến {0}.', maxDays)
                    : t('Số ngày phải là số nguyên từ 0 trở lên.')}
                </span>
              )}
            </>
          ) : <span>{t('Chọn hạn cho cả công việc, tính cả thời gian cho các bước còn lại.')}</span>}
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
          <span>{optionalStart ? t('Ngày bắt đầu (tùy chọn)') : t('Ngày bắt đầu')}</span>
          <input
            required={!optionalStart}
            type="date"
            value={start}
            min="0001-01-01"
            max="9999-12-31"
            disabled={pending}
            onChange={(e) => from(e.target.value)}
          />
        </label>
        <label className="field">
          <span>{step ? t('Hạn của cả công việc') : t('Hạn')}</span>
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
                  {t('Hạn {0}', nice(pinned.end))} · {pinned.start && <>{t('Bắt đầu {0}', nice(pinned.start))} · </>}{t('{0} việc', pinned.count)} ·{' '}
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
                    {t('Hạn {0}', nice(end))} · {start && <>{t('Bắt đầu {0}', nice(start))} · </>}{t('{0} việc', 1 + (cascade ? scenario!.changes.length : 0))} ·{' '}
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
                startDate: optionalStart ? undefined : task.startDate ?? dayStamp(initial.start),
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
        {(error || missing || stale) && (
          <p className="form-error" role="alert">
            {error ||
              (stale
                ? t('Bảng vừa thay đổi. Mở lại lịch để chọn ngày.')
                : optionalStart ? t('Chọn ngày hợp lệ.') : t('Chọn ngày bắt đầu và hạn.'))}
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
    </>
  )
  if (back) return (
    <>
      <div className="pt-sheet-head">
        <button type="button" ref={back} className="pt-prev" disabled={pending} onClick={leave}>
          <ArrowLeft size={16} />{t('Quay lại')}
        </button>
        <h3>{title}</h3>
      </div>
      <div className="gt-sheet-dates">{body}</div>
    </>
  )
  return (
    <BoardDialog title={title} onClose={leave}>
      <div className="pt-modal-head">
        <h2>{title}</h2>
        <button type="button" className="pt-ghost" aria-label={t('Đóng')} disabled={pending} onClick={leave}>
          <X size={18} />
        </button>
      </div>
      {body}
    </BoardDialog>
  )
}
