import { useState } from 'react'
import { ChevronRight, CalendarDays, CornerDownRight, Check, Flag } from 'lucide-react'
import { useLanguage } from '../Language'
import Tracking from '../board/Tracking'
import { Steps } from '../workflow/Steps'
import { flowIssue } from '@/lib/workflow'
import { periodLabel, timeLabel } from '@/lib/calendar-format'
import { validDate } from '@/lib/plan-validation'
import type { Workflow, Subtask, ProjectPlan, PlanTask } from '@/lib/types'

export function TrySteps({ value }: { value: { workflow?: Workflow; subtasks: Subtask[] } }) {
  const t = useLanguage()
  const [trial, update] = useState(value.subtasks)
  const [notice, setNotice] = useState('')
  function move(id: string, n: number) {
    const next = trial.map((p) => (p.id === id ? { ...p, value: n } : p))
    if (value.workflow && flowIssue(value.workflow, next)) setNotice(t('Hoàn tác bước sau trước.'))
    else {
      update(next)
      setNotice('')
    }
  }
  return (
    <div className="hub-trial">
      <div className="hub-between">
        <span>{t('Thử các bước ở đây. Tiến độ thử sẽ tự xóa.')}</span>
        {trial.some((p) => p.value) && (
          <button
            className="pt-link"
            type="button"
            onClick={() => {
              update(value.subtasks)
              setNotice('')
            }}
          >
            {t('Thử lại')}
          </button>
        )}
      </div>
      {value.workflow ? (
        <Steps workflow={value.workflow} subtasks={trial} onProgress={move} />
      ) : (
        <Tracking parts={trial} locked={false} pending={false} onProgress={move} />
      )}
      {notice && <span role="status">{notice}</span>}
    </div>
  )
}
function Item({ task, lookup }: { task: PlanTask; lookup: Map<string, string> }) {
  const t = useLanguage()
  const [visited, visit] = useState(false)
  return (
    <details
      className="hub-preview-task"
      onToggle={(e) => {
        if (e.currentTarget.open) visit(true)
      }}
    >
      <summary>
        <ChevronRight size={15} />
        <span>{task.title}</span>
        {task.dueDate && (
          <small>
            {validDate(task.dueDate) ? (
              <time dateTime={task.dueDate} title={timeLabel(task.dueDate, t.language)}>
                {timeLabel(task.dueDate, t.language, false)}
              </time>
            ) : (
              task.dueDate
            )}
          </small>
        )}
      </summary>
      {visited && (
        <div>
          {task.description !== task.title && <p>{task.description}</p>}
          {task.dependsOn.map((d) => (
            <p className="hub-meta" key={d}>
              <CornerDownRight size={14} />
              {t('Chờ')} {lookup.get(d)}
            </p>
          ))}
          {task.inputs.map((i, k) => (
            <p key={k}>
              <b>{t('Đầu vào')}</b> · {i.title}
              {i.details && i.details !== i.title ? ' · ' + i.details : ''}
            </p>
          ))}
          {task.outputs.map((i, k) => (
            <p key={k}>
              <b>{t('Đầu ra')}</b> · {i.title}
              {i.details && i.details !== i.title ? ' · ' + i.details : ''}
            </p>
          ))}
          {task.definitionOfDone !== task.title && (
            <p className="hub-done-criteria">
              <Check size={14} aria-hidden="true" /> <span>{task.definitionOfDone}</span>
            </p>
          )}
          {!!task.subtasks?.length && (
            <TrySteps value={{ workflow: task.workflow, subtasks: task.subtasks }} />
          )}
        </div>
      )}
    </details>
  )
}
export function Preview({ plan }: { plan: ProjectPlan }) {
  const t = useLanguage()
  const { startDate, endDate } = plan.project
  // A template being edited can still have unresolved fields.
  const dates =
    validDate(startDate) && validDate(endDate) && startDate <= endDate
      ? periodLabel(startDate, endDate, t.language)
      : [startDate, endDate].filter(Boolean).join(' – ')
  const labels = new Map(plan.tasks.map((task) => [task.id, task.title]))
  return (
    <div className="hub-preview">
      <h3>{plan.project.name}</h3>
      {plan.project.objective !== plan.project.name && <p>{plan.project.objective}</p>}
      <div className="hub-meta">
        <CalendarDays size={15} />
        {dates && dates + ' · '}
        {t('{0} việc', plan.tasks.length)}
      </div>
      {plan.periods.map((period) => (
        <div key={period.id} className="hub-preview-period">
          <h4>{period.label}</h4>
          {plan.tasks
            .filter((task) => task.periodId === period.id)
            .map((task) => (
              <Item key={task.id} task={task} lookup={labels} />
            ))}
          {plan.milestones
            .filter((m) => m.periodId === period.id)
            .map((m) => (
              <p key={m.id} className="hub-meta hub-milestone">
                <Flag size={14} />
                <span>
                  {t('Mốc bàn giao')} · {m.name}
                </span>
                {m.dueDate && validDate(m.dueDate) ? (
                  <time dateTime={m.dueDate} title={timeLabel(m.dueDate, t.language)}>
                    {timeLabel(m.dueDate, t.language, false)}
                  </time>
                ) : (
                  m.dueDate
                )}
              </p>
            ))}
        </div>
      ))}
    </div>
  )
}
