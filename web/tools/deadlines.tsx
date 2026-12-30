import { useRef, useState } from 'react'
import { Pin, FileUp } from 'lucide-react'
import { dayAfter, parseInput, suggestDate } from '../../lib/tool-plans.ts'
import { readPlanFile } from '../../lib/plan-file.ts'
import { validDate } from '../../lib/plan-validation.ts'
import type { ScheduleOption } from '../../lib/ripple.ts'
import { Keep, type EditorProps } from './common'
import { Chart } from './calendar'
import { fileError } from './lists'

export function Deadlines(props: EditorProps) {
  const { plan, update, t, lang } = props
  const rows = plan.tasks.filter((task) => task.dueDate && task.status !== 'done')
  const [id, select] = useState(rows[0].id)
  const [due, date] = useState(dayAfter(rows[0].dueDate!, 4))
  const [cascade, move] = useState(true)
  const [pin, remember] = useState<ScheduleOption>()
  const [message, fail] = useState('')
  const [reading, wait] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const row = rows.find((item) => item.id === id)!
  const outcome = suggestDate(plan, id, due, cascade)
  const preview = outcome?.preview
  const active = preview?.option
  function choose(key: string, from = rows) {
    const current = from.find((task) => task.id === key)!
    select(key)
    const later = dayAfter(current.dueDate!, 4)
    date(validDate(later) ? later : current.dueDate!)
    remember(undefined)
  }
  async function load(files: FileList | null) {
    if (!files?.length) return
    wait(true)
    fail('')
    try {
      const data = await readPlanFile(files)
      const result = parseInput(data.text, lang, '', true)
      if (!result.json || !result.plan)
        throw Error(
          result.error || t('Choose a Purrgress JSON project.', 'Chọn dự án JSON của Purrgress.'),
        )
      const eligible = result.plan.tasks.filter((task) => task.dueDate && task.status !== 'done')
      if (!eligible.length)
        throw Error(
          t(
            'This project has no unfinished task with a due date.',
            'Dự án chưa có việc nào đang mở và có hạn.',
          ),
        )
      update(result.plan)
      choose(eligible[0].id, eligible)
    } catch (e) {
      fail(fileError(e, lang))
    } finally {
      wait(false)
    }
  }
  const result = (data: ScheduleOption, pinned = false) => (
    <div className="option-row">
      <div className="status-line">
        <strong>
          {pinned ? t('Pinned', 'Đã ghim') : t('Proposed', 'Đang thử')} · {data.end}
        </strong>
        <span className="mode">
          {data.moveDependents
            ? t('Move linked tasks', 'Dời việc phụ thuộc')
            : t('Only this task', 'Chỉ việc này')}
        </span>
      </div>
      <dl>
        <div>
          <dt>{t('Tasks changed', 'Việc đổi lịch')}</dt>
          <dd>{data.count}</dd>
        </div>
        <div>
          <dt>{t('Milestones at risk', 'Mốc có nguy cơ trễ')}</dt>
          <dd>{data.late}</dd>
        </div>
        <div>
          <dt>{t('Project end', 'Hạn dự án')}</dt>
          <dd>{data.finish}</dd>
        </div>
      </dl>
      {pinned && (
        <div className="tool-actions">
          <button
            onClick={() => {
              date(data.end)
              move(data.moveDependents)
            }}
          >
            {t('Use these settings', 'Dùng phương án này')}
          </button>
          <button onClick={() => remember(undefined)}>{t('Unpin', 'Bỏ ghim')}</button>
        </div>
      )}
    </div>
  )
  return (
    <>
      <div className="split-tool">
        <section>
          <div className="status-line">
            <h2>{plan.project.name}</h2>
            <input
              type="file"
              hidden
              ref={input}
              accept=".json"
              aria-label={t('Choose a project', 'Chọn dự án')}
              onChange={(e) => {
                void load(e.target.files)
                e.target.value = ''
              }}
            />
            <button onClick={() => input.current?.click()} disabled={reading}>
              <FileUp size={16} />
              {t('Load JSON', 'Mở JSON')}
            </button>
          </div>
          {message && (
            <div className="problem" role="alert">
              {message}
              <button type="button" onClick={() => fail('')}>
                {t('Keep the previous plan', 'Dùng tiếp kế hoạch trước')}
              </button>
            </div>
          )}
          <label className="edit-label">
            {t('Task to reschedule', 'Công việc cần dời')}
            <select value={id} onChange={(e) => choose(e.target.value)}>
              {rows.map((task) => (
                <option key={task.id} value={task.id}>
                  {task.title}
                </option>
              ))}
            </select>
          </label>
          <div className="two-fields">
            <label className="edit-label">
              {t('Original due date', 'Hạn ban đầu')}
              <input type="date" value={row.dueDate!} readOnly />
            </label>
            <label className="edit-label">
              {t('Proposed date', 'Hạn mới')}
              <input
                type="date"
                value={due}
                min={row.startDate}
                max="9999-12-31"
                onChange={(e) => date(e.target.value)}
              />
            </label>
          </div>
          <label className="inline-check">
            <input type="checkbox" checked={cascade} onChange={(e) => move(e.target.checked)} />
            {t('Move dependent tasks if needed', 'Dời cả việc phụ thuộc nếu cần')}
          </label>
          <div aria-live="polite">{active && result(active)}</div>
          {active && (
            <button onClick={() => remember(active)}>
              <Pin size={16} />
              {pin
                ? t('Replace pinned result', 'Ghim thay phương án cũ')
                : t('Pin to compare', 'Ghim để so sánh')}
            </button>
          )}
          {pin && active && pin.moveDependents !== active.moveDependents && (
            <p className="problem">
              {t(
                'These options use different rules for dependent tasks.',
                'Hai phương án đang dùng quy tắc dời việc phụ thuộc khác nhau.',
              )}
            </p>
          )}
          {pin && result(pin, true)}
        </section>
        <div id="result" tabIndex={-1}>
          {outcome && (
            <>
              <Chart {...props} plan={outcome.plan} />
              {!!preview?.milestones.length && (
                <p className="problem">
                  {t('At risk', 'Mốc có nguy cơ trễ')} ·{' '}
                  {preview.milestones.map((m) => m.name).join(', ')}
                </p>
              )}
              {preview &&
                [...preview.waitingOn, ...preview.blocking].map((task) => (
                  <p className="problem" key={task.id}>
                    {t('Review this conflict', 'Kiểm tra xung đột')} · {task.title}
                  </p>
                ))}
              {preview?.cascade && (
                <ul className="date-changes">
                  {preview.shifts.changes.map((s) => (
                    <li key={s.before.id}>
                      <span>{s.before.title}</span>
                      <small>
                        {s.before.dueDate} → {s.after.dueDate}
                      </small>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>
      </div>
      <Keep
        {...props}
        plan={reading || message ? undefined : outcome?.plan}
        view="gantt"
        error={
          outcome
            ? ''
            : t(
                'Choose a valid date on or after the start, with room for dependent tasks.',
                'Chọn hạn từ ngày bắt đầu trở đi và chừa đủ thời gian cho việc phụ thuộc.',
              )
        }
      />
    </>
  )
}
