import { useState, useId, type Ref } from 'react'
import { BackButton } from '../Navigation'
import FocusPanel from './FocusPanel'
import { ChevronRight, CircleHelp, Pin, PinOff, TriangleAlert, X } from 'lucide-react'
import { useLanguage } from '../Language'
import { previewDates, type ScheduleOption } from '@/lib/ripple'
import { remainingSteps, type PaceTrial } from '@/lib/pace'
import { dateConflicts, dayNumber, dayStamp, type GanttGesture } from '@/lib/timeline'
import type { PlanTask, ProjectPlan } from '@/lib/types'
import { keepSchedule, taskWindow } from '@/lib/task-dates'
import ScheduleChange, { reviewSchedule } from './ScheduleChange'
import BoardDialog, { DiscardChanges } from './BoardDialog'
import { timeLabel, periodLabel } from './board-logic'

export type EditSpan = {
  task: PlanTask
  start: number
  end: number
  gesture?: GanttGesture
  forecast?: PaceTrial
  moveDependents?: boolean
}
export type SaveSpan = (task: PlanTask, cascade?: boolean) => Promise<string | null>

export type DateEditorProps = {
  plan: ProjectPlan
  initial: EditSpan
  commit: SaveSpan
  close: () => void
}

function CompareDates({
  current,
  pinned,
  disabled,
  pin,
  restore,
}: {
  current?: ScheduleOption
  pinned?: ScheduleOption
  disabled: boolean
  pin: (option?: ScheduleOption) => void
  restore: (option: ScheduleOption, modeOnly?: boolean) => void
}) {
  const t = useLanguage()
  const [opened, view] = useState(false)
  const years = new Set(
    [current?.start, current?.end, current?.finish, pinned?.start, pinned?.end, pinned?.finish]
      .filter(Boolean)
      .map((v) => v!.slice(0, 4)),
  )
  const date = (s: string) => (s ? timeLabel(s, t.language, years.size > 1) : '—')
  const policy = (s: ScheduleOption) => (s.moveDependents ? t('Dời theo') : t('Giữ ngày'))
  const differentMode = current && pinned && current.moveDependents !== pinned.moveDependents
  const same =
    current &&
    pinned &&
    !differentMode &&
    current.start === pinned.start &&
    current.end === pinned.end
  const comparing = current && pinned && !same
  return (
    <div className="pg-compare-days">
      <div className="pg-compare-actions">
        <button
          className="pt-link"
          type="button"
          disabled={disabled}
          aria-label={pinned ? t('Bỏ ghim') : t('Ghim để so sánh ngày khác')}
          title={pinned ? t('Bỏ ghim') : t('Ghim để so sánh ngày khác')}
          onClick={() => pin(pinned ? undefined : current)}
        >
          {pinned ? (
            <>
              <PinOff size={15} />
              {t('Bỏ ghim')} · {date(pinned.end)}
            </>
          ) : (
            <>
              <Pin size={15} />
              {t('Ghim lịch')}
            </>
          )}
        </button>
        {comparing && (
          <button
            type="button"
            className="pt-link"
            aria-haspopup="dialog"
            onClick={() => view(true)}
          >
            {differentMode && <TriangleAlert size={15} />}
            {differentMode ? t('Khác cách dời') : t('So sánh lịch')} <ChevronRight size={15} />
          </button>
        )}
        {pinned && !current && (
          <button
            type="button"
            className="pt-link"
            disabled={disabled}
            onClick={() => restore(pinned)}
          >
            {t('Dùng lịch đã ghim')}
          </button>
        )}
      </div>
      {same && <small role="status">{t('Đổi ngày để so sánh.')}</small>}
      {comparing && opened && (
        <FocusPanel title={t('So sánh lịch')} back={() => view(false)} close={() => view(false)}>
          <div className="pg-compare-days gt-options">
            <table aria-label={t('So sánh lịch')} aria-live="polite">
              <thead>
                <tr>
                  <th scope="col">{t('Hạn')}</th>
                  <th scope="col">
                    {t('Đã ghim')}
                    <b>{date(pinned.end)}</b>
                  </th>
                  <th scope="col">
                    {t('Đang thử')}
                    <b>{date(current.end)}</b>
                  </th>
                </tr>
              </thead>
              <tbody>
                {(current.start || pinned.start) && (
                  <tr>
                    <th scope="row">{t('Ngày đầu')}</th>
                    <td>{date(pinned.start)}</td>
                    <td>{date(current.start)}</td>
                  </tr>
                )}
                <tr data-different={differentMode || undefined}>
                  <th scope="row">{t('Việc phụ thuộc')}</th>
                  <td>{policy(pinned)}</td>
                  <td>{policy(current)}</td>
                </tr>
                <tr data-different={pinned.count !== current.count || undefined}>
                  <th scope="row" aria-label={t('Tổng số việc đổi lịch')}>
                    {t('Công việc')}
                  </th>
                  <td>{pinned.count}</td>
                  <td>{current.count}</td>
                </tr>
                <tr data-different={pinned.late !== current.late || undefined}>
                  <th scope="row">{t('Mốc có thể trễ')}</th>
                  <td>{pinned.late}</td>
                  <td>{current.late}</td>
                </tr>
                <tr data-different={pinned.finish !== current.finish || undefined}>
                  <th scope="row">{t('Hạn dự án')}</th>
                  <td>{date(pinned.finish)}</td>
                  <td>{date(current.finish)}</td>
                </tr>
              </tbody>
            </table>
            <div className="gt-match">
              {differentMode && (
                <button
                  type="button"
                  className="pt-link"
                  disabled={disabled}
                  title={t('Dùng cùng cách với lịch đã ghim')}
                  onClick={() => {
                    restore(pinned, true)
                    if (current.start === pinned.start && current.end === pinned.end) view(false)
                  }}
                >
                  {t('Dùng cùng cách dời')}
                </button>
              )}
              <button
                type="button"
                className="pt-quiet"
                disabled={disabled}
                aria-label={t('Khôi phục ngày và tùy chọn đã ghim')}
                onClick={() => {
                  view(false)
                  restore(pinned)
                }}
              >
                {t('Dùng lịch đã ghim')}
              </button>
            </div>
          </div>
        </FocusPanel>
      )}
    </div>
  )
}

export default function GanttDates({
  plan,
  initial,
  commit,
  close,
  back,
}: DateEditorProps & { back?: Ref<HTMLButtonElement> }) {
  const t = useLanguage()
  const policyId = useId()
  const { task, forecast } = initial
  const step = forecast?.step
  // Dashed ends of a bar are estimates for drawing. Moving a deadline must
  // not invent a start, or vice versa. A direct edge drag sets that edge.
  const optionalStart = !task.startDate
  const placed = initial.gesture === 'move' && !task.startDate && !task.dueDate
  const initialStart =
    task.startDate || initial.gesture === 'start' || placed ? dayStamp(initial.start) : ''
  const initialEnd =
    task.dueDate || forecast || initial.gesture === 'end' || placed ? dayStamp(initial.end) : ''
  const [start, from] = useState(initialStart)
  const [end, setEnd] = useState(initialEnd)
  const [leaving, askToLeave] = useState(false)
  const [budget, setBudget] = useState<{ value: string; invalid: boolean }>()
  function to(date: string) {
    setBudget(undefined)
    setEnd(date)
  }
  const [error, fail] = useState('')
  const [pending, lock] = useState(false)
  const [details, show] = useState<'rules' | 'impact' | 'changes' | 'pace'>()
  const [source] = useState(plan)
  const stale = source !== plan
  const originalStart = task.startDate ?? ''
  const unchanged = start === originalStart && end === (task.dueDate ?? '')
  const change = { ...task, ...(start && { startDate: start }), dueDate: end }
  const window = taskWindow(plan, change)
  const missing = (!start && !optionalStart) || !end
  const warnMissing = missing && (start !== initialStart || end !== initialEnd)
  const invalid = missing || budget?.invalid || window.invalid || window.reversed
  const [moveDependents, select] = useState(initial.moveDependents ?? false)
  const [pinned, pin] = useState<ScheduleOption>()
  const preview = invalid || stale ? null : previewDates(source, change, moveDependents)
  const scenario = preview?.shifts
  const cascade = preview?.cascade ?? false
  const range = preview?.range ?? window
  const current = preview?.option
  const risk = preview ?? dateConflicts(source, task.id, start || end, end)
  const groups = [
    { title: t('Trùng lịch với việc cần xong trước'), items: risk.waitingOn.map((a) => a.title) },
    {
      title: t('Ảnh hưởng đến việc sau'),
      items: risk.blocking.map((a) => a.title),
    },
    {
      title: t('Quá mốc bàn giao'),
      items: risk.milestones.map((m) => m.name),
    },
  ].filter((g) => g.items.length)
  const nice = (s?: string | null) => (s ? timeLabel(s, t.language, true) : '…')
  function windowLabel(item: PlanTask) {
    return item.startDate && item.dueDate
      ? periodLabel(item.startDate, item.dueDate, t.language, true)
      : nice(item.startDate || item.dueDate)
  }
  const conflicts = risk.waitingOn.length + risk.blocking.length
  const late = risk.milestones.length
  const policy = scenario?.outside
    ? t('Một số việc sẽ vượt quá năm 9999. Chọn ngày sớm hơn hoặc chỉ dời việc này.')
    : !scenario?.changes.length
      ? t('Với ngày này, không cần tự động dời việc nào khác.')
      : scenario.changes.some(({ before }) => !before.startDate)
        ? t('Việc chưa có ngày bắt đầu chỉ dời hạn. Mốc bàn giao giữ nguyên.')
        : t('Giữ nguyên thời lượng. Việc đang làm, đã xong và mốc bàn giao vẫn giữ ngày cũ.')
  const rest = step && remainingSteps(task, step.part)
  const daysAfter = step && end ? dayNumber(end) - dayNumber(step.finish) : -1
  const maxDays = step ? dayNumber('9999-12-31') - dayNumber(step.finish) : 0
  const showChange = !invalid && !unchanged
  const title = step || back ? t('Thử dời lịch') : t('Chỉnh ngày')
  function leave() {
    if (pending) return
    // Merely opening a time slot must never create an edit or a discard prompt.
    if (
      start !== initialStart ||
      end !== initialEnd ||
      budget?.invalid ||
      pinned ||
      moveDependents !== (initial.moveDependents ?? false)
    )
      askToLeave(true)
    else close()
  }
  async function apply() {
    if (pending || !current || unchanged) return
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
      {leaving && <DiscardChanges onKeep={() => askToLeave(false)} onDiscard={close} />}
      <p className="pt-confirm-title" data-user-content>
        {task.title}
      </p>
      {step && (
        <div className="gt-step-estimate">
          <strong>{step.title}</strong>
          <span>
            {t('Dự báo')} · {nice(step.finish)}
          </span>
          {rest?.length ? (
            <>
              <button
                type="button"
                className="pt-link"
                aria-haspopup="dialog"
                onClick={() => show('pace')}
              >
                {t('Còn lại')} · {rest.length}
                <ChevronRight size={14} />
              </button>
              <label className="field gt-budget">
                <span>{t('Số ngày sau bước này')}</span>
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
                    setEnd(
                      valid && input.value
                        ? dayStamp(dayNumber(step.finish) + input.valueAsNumber)
                        : dayStamp(initial.end),
                    )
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
          ) : (
            <span>{t('Chọn hạn cho cả công việc, tính cả thời gian cho các bước còn lại.')}</span>
          )}
        </div>
      )}
      <form
        className="gt-dates"
        onKeyDown={range.extended || cascade || pinned ? reviewSchedule : undefined}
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
            disabled={pending || stale}
            onChange={(e) => {
              from(e.target.value)
              fail('')
            }}
          />
          {showChange && task.startDate && start !== task.startDate && (
            <small>
              {t('Ngày cũ')} · {nice(task.startDate)}
            </small>
          )}
        </label>
        <label className="field">
          <span>{step ? t('Hạn công việc') : t('Hạn')}</span>
          <input
            required
            type="date"
            value={end}
            min="0001-01-01"
            max="9999-12-31"
            disabled={pending || stale}
            onChange={(e) => {
              to(e.target.value)
              fail('')
            }}
          />
          {showChange && task.dueDate && task.dueDate !== end && (
            <small>
              {t('Ngày cũ')} · {nice(task.dueDate)}
            </small>
          )}
        </label>
        {scenario &&
          (!!scenario.changes.length ||
            scenario.outside ||
            moveDependents ||
            pinned?.moveDependents) && (
            <div className="pg-ripple gt-rule">
              <label>
                <input
                  type="checkbox"
                  checked={moveDependents}
                  aria-describedby={policyId}
                  disabled={pending}
                  onChange={(e) => {
                    select(e.target.checked)
                    fail('')
                  }}
                />
                <span>
                  <b>
                    {scenario.changes.length && !scenario.outside
                      ? t('Dời cả {0} việc phụ thuộc', scenario.changes.length)
                      : t('Dời việc phụ thuộc khi cần')}
                  </b>
                  <small
                    id={policyId}
                    role={scenario.outside ? 'alert' : undefined}
                    hidden={!scenario.outside}
                  >
                    {policy}
                  </small>
                </span>
              </label>
              <button
                type="button"
                aria-label={t('Cách dời lịch')}
                title={policy}
                aria-haspopup="dialog"
                onClick={() => show('rules')}
              >
                <CircleHelp size={17} />
              </button>
            </div>
          )}
        {!invalid && !stale && !preview?.blocked && (cascade || !!groups.length) && (
          <div className="gt-decisions" aria-live="polite">
            {cascade && current && (
              <button type="button" aria-haspopup="dialog" onClick={() => show('changes')}>
                <span>{t('{0} việc đổi lịch', current.count)}</span>
                <ChevronRight size={16} />
              </button>
            )}
            {!!groups.length && (
              <button
                type="button"
                data-warning
                aria-haspopup="dialog"
                onClick={() => show('impact')}
              >
                <TriangleAlert size={16} />
                <span>
                  {[
                    conflicts ? t('{0} việc trùng lịch', conflicts) : '',
                    late ? t('{0} mốc có thể trễ', late) : '',
                    !conflicts && !late ? t('Cần kiểm tra riêng') : '',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
                <ChevronRight size={16} />
              </button>
            )}
          </div>
        )}
        {!stale && (pinned || current) && (
          <CompareDates
            current={current}
            pinned={pinned}
            disabled={pending}
            pin={pin}
            restore={(saved, modeOnly) => {
              if (!modeOnly) {
                from(saved.start)
                to(saved.end)
              }
              select(saved.moveDependents)
              fail('')
            }}
          />
        )}
        <ScheduleChange
          plan={plan}
          range={range}
          disabled={pending || stale}
          reset={() => {
            const dates = keepSchedule(
              plan,
              { startDate: start, dueDate: end },
              {
                startDate: task.startDate,
                dueDate: task.dueDate ?? null,
              },
              cascade && range.end > plan.project.endDate,
            )
            from(dates.startDate ?? '')
            to(dates.dueDate ?? '')
            fail('')
          }}
        />
        {(error || warnMissing || stale) && (
          <p className="form-error" role="alert">
            {error ||
              (stale
                ? t('Bảng vừa thay đổi. Mở lại lịch để chọn ngày.')
                : optionalStart
                  ? t('Chọn ngày hợp lệ.')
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
            disabled={pending || !current || unchanged}
          >
            {current && current.count > 0 && (pinned || moveDependents)
              ? range.extended
                ? t('Mở rộng lịch và lưu {0} việc', current.count)
                : t('Lưu {0} việc', current.count)
              : range.extended
                ? t('Mở rộng lịch và lưu')
                : t('Lưu thay đổi')}
          </button>
        </div>
      </form>
      {details && (
        <FocusPanel
          title={
            details === 'rules'
              ? t('Cách dời lịch')
              : details === 'impact'
                ? t('Cần kiểm tra riêng')
                : details === 'pace'
                  ? t('Còn lại')
                  : t('Xem thay đổi')
          }
          back={() => show(undefined)}
          close={() => show(undefined)}
        >
          <div className="gt-explain">
            {stale ? (
              <p role="alert">{t('Bảng vừa thay đổi. Mở lại lịch để chọn ngày.')}</p>
            ) : details === 'rules' ? (
              <p>{policy}</p>
            ) : details === 'pace' ? (
              <ul>
                {rest?.map(({ title, conditional }, i) => (
                  <li key={i}>{conditional ? t('{0} (nếu cần)', title) : title}</li>
                ))}
              </ul>
            ) : details === 'impact' ? (
              <>
                {groups.map((group) => (
                  <div key={group.title}>
                    <strong>{group.title}</strong>
                    <ul>
                      {group.items.map((title, i) => (
                        <li data-user-content key={i}>
                          {title}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
                {!cascade && <small>{t('Các việc và mốc khác vẫn giữ ngày cũ.')}</small>}
              </>
            ) : (
              <ul className="gt-shift-list">
                {[
                  ...(!unchanged ? [{ before: task, after: change }] : []),
                  ...(scenario?.changes ?? []),
                ].map(({ before, after }) => (
                  <li key={before.id}>
                    <span data-user-content>{before.title}</span>
                    <small data-user-content>
                      <span>
                        {windowLabel(before)} → {windowLabel(after)}
                      </span>
                    </small>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </FocusPanel>
      )}
    </>
  )
  if (back)
    return (
      <>
        <div className="pt-sheet-head">
          <BackButton ref={back} className="pt-prev" disabled={pending} onBack={leave} />
          <h3>{title}</h3>
        </div>
        <div className="gt-sheet-dates">{body}</div>
      </>
    )
  return (
    <BoardDialog title={title} onClose={leave}>
      <div className="pt-modal-head">
        <BackButton onBack={leave} disabled={pending} />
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
      {body}
    </BoardDialog>
  )
}
