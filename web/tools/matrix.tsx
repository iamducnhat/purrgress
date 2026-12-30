import { arrange, placeIn, quadrants, score, urgent, type Quadrant } from '../../lib/priority.ts'
import { removeRow } from '../../lib/tool-plans.ts'
import { AddTask, Keep, ProjectName, revise, TaskName, type EditorProps } from './common'

export function Matrix(props: EditorProps) {
  const { plan, update, t } = props
  const today = plan.project.startDate
  const { groups } = arrange(plan.tasks, today)
  const names = {
    now: t('Do first', 'Làm trước'),
    plan: t('Schedule', 'Lên lịch'),
    help: t('Ask for help', 'Nhờ hỗ trợ'),
    later: t('Reconsider', 'Cân nhắc lại'),
  }
  const hints = {
    now: t('Urgent and important', 'Gấp và quan trọng'),
    plan: t('Important, less urgent', 'Quan trọng, chưa gấp'),
    help: t('Urgent, less important', 'Gấp, ít quan trọng'),
    later: t('Less urgent and less important', 'Ít gấp và ít quan trọng'),
  }
  return (
    <>
      <div className="split-tool">
        <section>
          <ProjectName {...props} />
          <small>
            {t(
              'Importance starts at 50. Set urgency separately or move a task from the matrix.',
              'Từ 50 điểm, việc được xem là quan trọng. Đánh dấu nếu cần làm gấp hoặc chuyển việc ngay trong ma trận.',
            )}
          </small>
          {plan.tasks.map((row) => (
            <div key={row.id} className="edit-row">
              <TaskName
                t={t}
                task={row}
                onChange={(next) => update(revise(plan, next))}
                onRemove={() => update(removeRow(plan, row.id))}
              />
              <div className="status-line">
                <label className="inline-check">
                  <input
                    type="checkbox"
                    checked={urgent(row, today)}
                    onChange={(e) =>
                      update(revise(plan, { ...row, urgency: e.target.checked ? 'urgent' : 'later' }))
                    }
                  />
                  {t('Urgent', 'Gấp')}
                </label>
                <span>
                  {t('Importance', 'Quan trọng')} · <strong>{score(row.priority)}</strong>
                </span>
              </div>
              <input
                type="range"
                aria-label={t('Importance of ', 'Độ quan trọng của ') + row.title}
                min="0"
                max="100"
                value={score(row.priority)}
                onChange={(e) => update(revise(plan, { ...row, priority: Number(e.target.value) }))}
              />
            </div>
          ))}
          <AddTask {...props} />
        </section>
        <div id="result" tabIndex={-1}>
          <section className="matrix">
            {quadrants.map((q) => (
              <div key={q}>
                <h3>
                  {names[q]} <span>{groups[q].length}</span>
                </h3>
                <small>{hints[q]}</small>
                {groups[q].map((row) => (
                  <div className="matrix-cell" key={row.id}>
                    <span>{row.title}</span>
                    <select
                      value={q}
                      aria-label={t('Move ', 'Chuyển ') + row.title}
                      onChange={(e) =>
                        update(revise(plan, placeIn(row, e.target.value as Quadrant, today)))
                      }
                    >
                      {quadrants.map((target) => (
                        <option key={target} value={target}>
                          {names[target]}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            ))}
          </section>
        </div>
      </div>
      <Keep {...props} view="eisenhower" />
    </>
  )
}
