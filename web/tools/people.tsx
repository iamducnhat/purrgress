import { useState } from 'react'
import { UserPlus, X } from 'lucide-react'
import { assessWorkload } from '../../lib/workload.ts'
import { removeRow, teamMember } from '../../lib/tool-plans.ts'
import type { PlanPerson, PlanTask } from '../../lib/types.ts'
import { AddTask, Keep, ProjectName, revise, TaskName, type EditorProps } from './common'

function Hours({
  value,
  onChange,
  max,
  label,
}: {
  value: number | null
  onChange: (n: number | null) => void
  max: number
  label: string
}) {
  return (
    <label className="hours">
      {label}
      <input
        type="number"
        min={0}
        max={max}
        step={0.25}
        inputMode="decimal"
        placeholder="—"
        value={value === null ? '' : Number((value / 60).toFixed(2))}
        onChange={(e) =>
          onChange(e.target.value === '' ? null : Math.round(60 * Number(e.target.value)))
        }
      />
    </label>
  )
}
export function Team(props: EditorProps & { hours?: boolean }) {
  const { plan, update, t, lang, hours } = props
  const [name, set] = useState('')
  function change(person: PlanPerson) {
    update({ ...plan, people: plan.people.map((p) => (p.id === person.id ? person : p)) })
  }
  function remove(person: PlanPerson) {
    const assigned = plan.tasks.some((task) => task.assigneeIds.includes(person.id))
    if (
      assigned &&
      !confirm(t('Remove this person from the tasks too?', 'Gỡ cả tên người này khỏi các việc đã giao?'))
    )
      return
    update({
      ...plan,
      people: plan.people.filter((p) => p.id !== person.id),
      tasks: plan.tasks.map((task) => ({
        ...task,
        assigneeIds: task.assigneeIds.filter((id) => id !== person.id),
      })),
    })
  }
  function add() {
    if (!name.trim()) return
    update({
      ...plan,
      people: [...plan.people, teamMember(name.trim(), lang, 'member-' + crypto.randomUUID())],
    })
    set('')
  }
  return (
    <div className="team-editor">
      <div className="status-line">
        <h3>{t('Your team', 'Thành viên')}</h3>
        {hours && <small>{t('Hours available this week', 'Số giờ rảnh tuần này')}</small>}
      </div>
      {plan.people.map((p) => (
        <div className="team-person" key={p.id}>
          <input
            value={p.name}
            maxLength={80}
            aria-label={t('Member name', 'Tên thành viên')}
            onChange={(e) => change({ ...p, name: e.target.value })}
          />
          {hours && (
            <Hours
              value={p.capacityMinutesPerWeek}
              max={168}
              label={t('Hours', 'Giờ')}
              onChange={(value) => change({ ...p, capacityMinutesPerWeek: value })}
            />
          )}
          <button
            className="icon-button"
            onClick={() => remove(p)}
            aria-label={t('Remove ', 'Gỡ ') + p.name}
          >
            <X size={17} />
          </button>
        </div>
      ))}
      <div className="new-task">
        <input
          value={name}
          placeholder={t('Name or role', 'Tên hoặc vai trò')}
          maxLength={80}
          aria-label={t('New teammate', 'Thành viên mới')}
          onChange={(e) => set(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) add()
          }}
        />
        <button onClick={add} disabled={!name.trim()}>
          <UserPlus size={16} />
          {t('Add', 'Thêm')}
        </button>
      </div>
    </div>
  )
}
export function Owners({ task, plan, update, t }: EditorProps & { task: PlanTask }) {
  const ids = task.assigneeIds
  return (
    <div className="owners" role="group" aria-label={t('Assignees for ', 'Phụ trách ') + task.title}>
      {plan.people.map((p) => (
        <button
          key={p.id}
          aria-pressed={ids.includes(p.id)}
          onClick={() => {
            const assigneeIds = ids.includes(p.id) ? ids.filter((i) => i !== p.id) : [...ids, p.id]
            update(revise(plan, { ...task, assigneeIds }))
          }}
        >
          {p.name || '—'}
        </button>
      ))}
      {!ids.length && <small>{t('Unassigned', 'Chưa giao')}</small>}
    </div>
  )
}
export function Workload({ plan, t, lang, id }: EditorProps) {
  const tracking = id === 'group-contribution-tracker'
  const { rows, unassigned, overloads } = assessWorkload(plan)
  const hours = (n: number) =>
    new Intl.NumberFormat(lang, { maximumFractionDigits: 2 }).format(n / 60) + t(' h', ' giờ')
  const finished = plan.tasks.filter((task) => task.status === 'done').length
  return (
    <section className="workload">
      <h2>
        {tracking
          ? t('Who did what?', 'Ai đã làm gì?')
          : t('This week’s workload', 'Khối lượng tuần này')}
      </h2>
      <p className="status-line" role="status">
        {tracking
          ? finished + '/' + plan.tasks.length + t(' tasks done', ' việc đã xong')
          : t('Over capacity', 'Quá tải') + ' · ' + overloads.length}
        <span>
          {t('Unassigned', 'Chưa giao')} · {unassigned}
        </span>
      </p>
      {rows.map(({ person, assignments }) => {
        const tasks = plan.tasks.filter((row) => row.assigneeIds.includes(person.id))
        const total = assignments[0]?.minutes || 0
        const budget = person.capacityMinutesPerWeek
        const extra = assignments[0]?.excess || 0
        const missing = assignments[0]?.missing || 0
        const done = tasks.filter((task) => task.status === 'done').length
        const evidence = tasks.filter((task) => task.outputs[0]?.details.trim()).length
        const percent = tracking
          ? done / Math.max(1, tasks.length)
          : total / Math.max(1, budget ?? total)
        return (
          <div key={person.id} className={extra && !tracking ? 'load-row over' : 'load-row'}>
            <div className="status-line">
              <strong>{person.name || '—'}</strong>
              <strong>
                {tracking
                  ? done + '/' + tasks.length
                  : hours(total) + (budget !== null ? ' / ' + hours(budget) : '')}
              </strong>
            </div>
            <div className="usage">
              <i style={{ width: Math.min(100, Math.max(0, percent * 100)) + '%' }} />
            </div>
            {tracking ? (
              <small>
                {t('Tasks with a note', 'Việc có ghi chú')} · {evidence}
              </small>
            ) : (
              <small>
                {budget === null
                  ? t('Weekly availability unknown', 'Chưa có số giờ rảnh')
                  : extra
                    ? hours(extra) + t(' over capacity', ' vượt khả năng')
                    : hours(budget - total) + t(' left', ' còn trống')}
                {missing > 0 && ' · ' + t('No estimate', 'Chưa ước lượng') + ' ' + missing}
              </small>
            )}
          </div>
        )
      })}
      <small>
        {tracking
          ? t(
              'Shared work appears for every person listed. A note records a claim. It does not verify the work or assign a grade.',
              'Việc chung được tính cho từng người có tên. Ghi chú là thông tin tự khai. Trang này chưa xác minh hay chấm điểm đóng góp.',
            )
          : t(
              'Each estimate is split equally between assignees. Blank estimates are excluded from hours.',
              'Số giờ ước tính được chia đều cho những người phụ trách. Việc chưa ước tính sẽ để ngoài tổng giờ.',
            )}
      </small>
    </section>
  )
}
export function People(props: EditorProps) {
  const { plan, t, id, update } = props
  const tracking = id === 'group-contribution-tracker'
  const badEffort = plan.tasks.some(
    (row) => row.effortMinutes !== null && (row.effortMinutes < 0 || row.effortMinutes > 1000000),
  )
  const badCapacity = plan.people.some(
    (p) =>
      p.capacityMinutesPerWeek !== null &&
      (p.capacityMinutesPerWeek < 0 || p.capacityMinutesPerWeek > 10080),
  )
  const error = tracking
    ? ''
    : badCapacity
      ? t(
          'Enter between 0 and 168 available hours per person.',
          'Nhập từ 0 đến 168 giờ rảnh cho mỗi người.',
        )
      : badEffort
        ? t('Check the estimated hours for each task.', 'Kiểm tra lại số giờ ước tính cho từng việc.')
        : ''
  return (
    <>
      <div className="split-tool">
        <section>
          <ProjectName {...props} />
          <Team {...props} hours={!tracking} />
          <h3>{t('Tasks', 'Công việc')}</h3>
          {plan.tasks.map((row) => {
            const change = (task: PlanTask) => update(revise(plan, task))
            return (
              <div key={row.id} className="edit-row">
                <TaskName
                  t={t}
                  task={row}
                  onChange={change}
                  onRemove={() => update(removeRow(plan, row.id))}
                />
                <Owners {...props} task={row} />
                {tracking ? (
                  <>
                    <label className="inline-check">
                      <input
                        type="checkbox"
                        checked={row.status === 'done'}
                        onChange={(e) => change({ ...row, status: e.target.checked ? 'done' : 'todo' })}
                      />
                      {t('Finished', 'Đã hoàn thành')}
                    </label>
                    <input
                      value={row.outputs[0]?.details ?? ''}
                      maxLength={450}
                      placeholder={t(
                        'Evidence note, e.g. slides 2–5',
                        'Ghi chú minh chứng, ví dụ slide 2–5',
                      )}
                      aria-label={t('Evidence note', 'Ghi chú minh chứng') + ' · ' + row.title}
                      onChange={(e) =>
                        change({
                          ...row,
                          outputs: e.target.value
                            ? [
                                {
                                  title: t('Evidence note', 'Ghi chú minh chứng'),
                                  details: e.target.value,
                                },
                              ]
                            : [],
                        })
                      }
                    />
                  </>
                ) : (
                  <Hours
                    value={row.effortMinutes}
                    label={t('Total hours for this task', 'Tổng giờ cho việc này')}
                    max={16666}
                    onChange={(effortMinutes) => change({ ...row, effortMinutes })}
                  />
                )}
              </div>
            )
          })}
          <AddTask {...props} />
        </section>
        <div id="result" tabIndex={-1}>
          {error ? (
            <p role="alert" className="problem">
              {error}
            </p>
          ) : (
            <Workload {...props} />
          )}
        </div>
      </div>
      <Keep {...props} error={error} />
    </>
  )
}
