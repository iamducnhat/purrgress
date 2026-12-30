import { useState } from 'react'
import { CalendarDays, TriangleAlert } from 'lucide-react'
import { dayAfter, removeRow, shiftPlan } from '../../lib/tool-plans.ts'
import { dayNumber, dayStamp, timeline } from '../../lib/timeline.ts'
import { validDate } from '../../lib/plan-validation.ts'
import { extendSchedule } from '../../lib/task-dates.ts'
import {
  Keep,
  formatDate,
  AddTask,
  ProjectName,
  revise,
  TaskName,
  type Context,
  type EditorProps,
} from './common'
import { Owners, Team } from './people'
import type { ProjectPlan } from '../../lib/types.ts'

export function Chart({ plan, lang, t }: Pick<Context, 'lang' | 't'> & { plan: ProjectPlan }) {
  if (plan.tasks.some((row) => row.startDate && row.dueDate && row.startDate > row.dueDate))
    return (
      <p className="problem">
        {t(
          'A start date falls after its deadline. Check the highlighted rows.',
          'Có việc bắt đầu sau hạn. Kiểm tra các dòng được đánh dấu.',
        )}
      </p>
    )
  const { lo, hi, rows, relative } = timeline(plan, plan.tasks, { ...plan.project, id: '' })
  const when = (n: number) => formatDate(dayStamp(n), lang)
  const cross = dayStamp(lo).slice(0, 4) !== dayStamp(hi).slice(0, 4)
  return (
    <section className="tool-chart">
      <h2>{t('Schedule', 'Lịch dự án')}</h2>
      <div className="status-line date-axis">
        <span>{cross ? dayStamp(lo) : when(lo)}</span>
        <CalendarDays size={17} />
        <span>{cross ? dayStamp(hi) : when(hi)}</span>
      </div>
      <ol>
        {rows.map(({ task, start, end, late, parents }) => (
          <li className={late ? 'over' : ''} key={task.id}>
            <div className="status-line">
              <strong>{task.title || '—'}</strong>
              <span>
                {when(start)}
                {end !== start && ' – ' + when(end)}
              </span>
            </div>
            <div className="date-track" aria-hidden="true">
              <i
                style={{
                  left: relative(start) * 100 + '%',
                  width: (relative(end + 1) - relative(start)) * 100 + '%',
                }}
              />
            </div>
            {late && (
              <small className="problem">
                <TriangleAlert size={15} />
                {t('Starts too early. Waiting for ', 'Bắt đầu quá sớm. Cần chờ ')}
                {parents
                  .filter((row) => row.dueDate && row.dueDate > dayStamp(start))
                  .map((row) => row.title)
                  .join(', ')}
              </small>
            )}
          </li>
        ))}
      </ol>
      {plan.milestones.map((m) => (
        <small className="milestone-line" key={m.id}>
          ◆ {m.dueDate && formatDate(m.dueDate, lang)} · {m.name}
        </small>
      ))}
    </section>
  )
}

export function Calendar(props: EditorProps) {
  const { plan, id, t, update } = props
  const gantt = id === 'gantt-chart-maker',
    exam = id === 'final-exam-study-plan'
  const finalDay = exam ? dayAfter(plan.project.endDate, 1) : plan.project.endDate
  const [anchor, date] = useState(gantt ? plan.project.startDate : finalDay)
  const [movedFrom, setMovedFrom] = useState(finalDay)
  const practice =
    exam && plan.tasks.some((task) => task.subtasks?.some((part) => part.id === 'practice'))
  const [count, goal] = useState('40')
  const [found, flag] = useState('')
  const error =
    found ||
    (practice && (!Number.isInteger(Number(count)) || +count < 2 || +count > 10000)
      ? t('Choose between 2 and 10,000 questions.', 'Chọn từ 2 đến 10.000 câu.')
      : '')
  function shift(value: string) {
    date(value)
    if (!validDate(value) || value < '1900-01-01' || value > '9998-12-31') {
      flag(t('Choose a date between 1900 and 9998.', 'Chọn ngày trong khoảng năm 1900 đến 9998.'))
      return
    }
    const delta = dayNumber(value) - dayNumber(movedFrom)
    const start = dayAfter(plan.project.startDate, delta)
    const end = dayAfter(plan.project.endDate, delta)
    if (!validDate(start) || !validDate(end) || start < '1900-01-01' || end > '9998-12-31') {
      flag(
        t(
          'The whole schedule must fit between 1900 and 9998.',
          'Toàn bộ lịch cần nằm trong khoảng năm 1900 đến 9998.',
        ),
      )
      return
    }
    flag('')
    setMovedFrom(value)
    update(shiftPlan(plan, start))
  }
  function setGoal(value: string) {
    goal(value)
    update({
      ...plan,
      tasks: plan.tasks.map((task) =>
        task.subtasks
          ? {
              ...task,
              subtasks: task.subtasks.map((part) =>
                part.id === 'practice' ? { ...part, steps: +value } : part,
              ),
            }
          : task,
      ),
    })
  }
  return (
    <>
      <div className="split-tool">
        <section>
          <ProjectName {...props} />
          {!gantt && (
            <div className="two-fields">
              <label className="edit-label">
                {exam ? t('Exam date', 'Ngày thi') : t('Due date', 'Hạn nộp')}
                <input
                  type="date"
                  min="1900-01-01"
                  max="9998-12-31"
                  value={anchor}
                  onChange={(e) => shift(e.target.value)}
                />
              </label>
              {practice && (
                <label className="edit-label">
                  {t('Practice questions', 'Số câu luyện tập')}
                  <input
                    type="number"
                    min={2}
                    max={10000}
                    step={1}
                    value={count}
                    onChange={(e) => setGoal(e.target.value)}
                  />
                </label>
              )}
            </div>
          )}
          {!gantt && !exam && <Team {...props} />}
          <h3>{t('Tasks', 'Công việc')}</h3>
          {plan.tasks.map((row, i) => {
            const invalid = !!(row.startDate && row.dueDate && row.startDate > row.dueDate)
            return (
              <div key={row.id} className="edit-row">
                <TaskName
                  t={t}
                  task={row}
                  onChange={(task) => update(revise(plan, task))}
                  onRemove={() => update(removeRow(plan, row.id))}
                />
                {!gantt && !exam && <Owners {...props} task={row} />}
                <div className="two-fields">
                  {(['startDate', 'dueDate'] as const).map((k) => (
                    <label className="edit-label" key={k}>
                      {k === 'startDate' ? t('Starts', 'Bắt đầu') : t('Due', 'Hạn')}
                      <input
                        type="date"
                        aria-invalid={invalid}
                        value={row[k] ?? ''}
                        min="1900-01-01"
                        max="9998-12-31"
                        onChange={(e) => {
                          const value = e.target.value
                          if (
                            value &&
                            (!validDate(value) || value < '1900-01-01' || value > '9998-12-31')
                          )
                            return
                          const task = { ...row }
                          if (k === 'startDate' && !value) delete task.startDate
                          else if (k === 'dueDate') task.dueDate = value || null
                          else task.startDate = value
                          update(revise(extendSchedule(plan, task), task))
                        }}
                      />
                    </label>
                  ))}
                </div>
                {i > 0 && (
                  <details>
                    <summary>
                      {t('Waits for', 'Cần chờ')} · {row.dependsOn.length}
                    </summary>
                    {plan.tasks.slice(0, i).map((prev) => (
                      <label key={prev.id} className="inline-check">
                        <input
                          type="checkbox"
                          checked={row.dependsOn.includes(prev.id)}
                          onChange={(e) =>
                            update(
                              revise(plan, {
                                ...row,
                                dependsOn: e.target.checked
                                  ? [...row.dependsOn, prev.id]
                                  : row.dependsOn.filter((k) => k !== prev.id),
                              }),
                            )
                          }
                        />
                        {prev.title || '—'}
                      </label>
                    ))}
                  </details>
                )}
              </div>
            )
          })}
          <AddTask {...props} dated />
        </section>
        <div id="result" tabIndex={-1}>
          <Chart {...props} />
        </div>
      </div>
      <Keep {...props} view="gantt" error={error} />
    </>
  )
}
