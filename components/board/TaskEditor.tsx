'use client'
import { useLanguage } from '@/components/Language'
import { feedback, type Feedback } from '@/lib/i18n'
import TrackingEditor from './TrackingEditor'
import { rollup } from '@/lib/subtasks'
import DurationField from '../DurationField'

import { Check, ChevronDown, GitFork, Plus, X } from 'lucide-react'
import { priorityLabel } from './view'
import { useState, type FormEvent } from 'react'
import type { PlanTask, PlanTaskIO, ProjectPlan, TaskStatus, Priority } from '@/lib/types'
import BoardDialog from './BoardDialog'
import { taskEditProblem, searchText } from './board-logic'

function IOEditor({
  label,
  items,
  onChange,
}: {
  label: string
  items: PlanTaskIO[]
  onChange: (items: PlanTaskIO[]) => void
}) {
  const tr = useLanguage()
  const change = (index: number, field: keyof PlanTaskIO, value: string) =>
    onChange(items.map((item, i) => (i === index ? { ...item, [field]: value } : item)))
  return (
    <section className="pt-io-editor">
      <h4>{label}</h4>
      {items.map((item, i) => (
        <div className="board-io-edit" key={i}>
          <label className="field">
            <span>{tr('Tiêu đề')}</span>
            <input
              required
              maxLength={160}
              value={item.title}
              onChange={(e) => change(i, 'title', e.target.value)}
            />
          </label>
          <label className="field">
            <span>{tr('Chi tiết')}</span>
            <textarea
              required
              maxLength={3000}
              value={item.details}
              onChange={(e) => change(i, 'details', e.target.value)}
            />
          </label>
          <button
            className="pt-quiet pt-remove"
            type="button"
            onClick={() => onChange(items.filter((_, index) => index !== i))}
          >
            {tr('Xóa mục')}
          </button>
        </div>
      ))}
      <button
        type="button"
        className="pt-quiet"
        disabled={items.length >= 100}
        onClick={() => onChange([...items, { title: '', details: '' }])}
      >
        <Plus size={14} />
        {tr('Thêm mục')}
      </button>
    </section>
  )
}

export default function TaskEditor({
  task,
  plan,
  onClose,
  onSave,
}: {
  task: PlanTask
  plan: ProjectPlan
  onClose: () => void
  onSave: (task: PlanTask, milestones: string[]) => Promise<string | null>
}) {
  const tr = useLanguage()
  const [draft, setDraft] = useState<PlanTask>(() => structuredClone(task))
  const [links, setLinks] = useState(() =>
    plan.milestones.filter((m) => m.taskIds.includes(task.id)).map((m) => m.id),
  )
  const [match, setMatch] = useState('')
  const editing = plan.tasks.some((t) => t.id === task.id)
  const periodNumber = plan.periods.findIndex((p) => p.id === draft.periodId)
  const position = new Map(plan.periods.map((p, i) => [p.id, i]))
  const choices = plan.tasks.filter((t) => t.id !== draft.id)
  const [error, setError] = useState<Feedback | null>(null)
  const update = <K extends keyof PlanTask>(key: K, value: PlanTask[K]) =>
    setDraft((prev) => ({ ...prev, [key]: value }))
  const toggle = (key: 'assigneeIds' | 'dependsOn', id: string) => {
    const values = draft[key]
    update(key, values.includes(id) ? values.filter((v) => v !== id) : [...values, id])
  }
  const [saving, setSaving] = useState(false)
  const [changingParts, setChangingParts] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const [before] = useState(() => JSON.stringify([task, links]))
  function leave() {
    if (saving) return
    if (leaving) {
      setLeaving(false)
      return
    }
    if (JSON.stringify([draft, links]) !== before) setLeaving(true)
    else onClose()
  }
  const filteredChoices = choices.filter((t) => searchText(t.title).includes(searchText(match.trim())))
  const hasLinks = plan.milestones.length > 0 || choices.length > 0
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (leaving || saving || changingParts) return
    const problem = taskEditProblem(plan, draft)
    if (problem) {
      setError(problem)
      return
    }
    if (draft.inputs.concat(draft.outputs).some((item) => !item.title.trim() || !item.details.trim())) {
      setError(feedback('Mỗi đầu vào và đầu ra cần có tiêu đề và mô tả.'))
      return
    }
    const invalid = plan.milestones.find(
      (m) => links.includes(m.id) && (position.get(m.periodId) ?? -1) < periodNumber,
    )
    if (invalid) {
      setError(
        feedback(
          'Việc này kết thúc sau mốc “{0}”. Bạn có thể đổi kỳ hoặc bỏ liên kết với mốc này.',
          invalid.name,
        ),
      )
      return
    }
    setSaving(true)
    try {
      const clean = { ...draft }
      if (draft.subtasks)
        clean.subtasks = draft.subtasks.map(({ group, unit, ...part }) => ({
          ...part,
          title: part.title.trim(),
          ...(group?.trim() ? { group: group.trim() } : {}),
          ...(unit?.trim() ? { unit: unit.trim() } : {}),
        }))
      const saveError = await onSave(clean, links)
      if (saveError) setError(saveError)
    } finally {
      setSaving(false)
    }
  }
  return (
    <BoardDialog title={editing ? tr('Sửa công việc') : tr('Thêm công việc')} onClose={leave} sheet>
      <div className="pt-sheet-head">
        <h3>{editing ? tr('Sửa công việc') : tr('Thêm công việc')}</h3>
        <button
          type="button"
          className="pt-ghost"
          aria-label={tr('Đóng')}
          disabled={saving}
          onClick={leave}
        >
          <X size={20} />
        </button>
      </div>
      <form
        className="task-editor-form pt-task-form"
        onSubmit={submit}
        aria-busy={saving}
        inert={saving}
        onInvalidCapture={(e) => {
          const box = (e.target as HTMLElement).closest('details')
          if (box) box.open = true
        }}
      >
        <div className="pt-task-fields" inert={leaving}>
          <label className="field pt-title-field">
            <span>{tr('Tên công việc')}</span>
            <input
              required
              maxLength={200}
              placeholder={tr('Việc cần làm')}
              value={draft.title}
              onChange={(e) => update('title', e.target.value)}
            />
          </label>
          <label className="field">
            <span>{tr('Mô tả')}</span>
            <textarea
              required
              maxLength={4000}
              rows={3}
              placeholder={tr('Bắt đầu từ đâu? Cần chú ý điều gì?')}
              value={draft.description}
              onChange={(e) => update('description', e.target.value)}
            />
          </label>
          <label className="field">
            <span>{tr('Khi nào việc này được tính là xong?')}</span>
            <textarea
              required
              maxLength={3000}
              rows={2}
              placeholder={tr('Kết quả nào có thể kiểm tra được?')}
              value={draft.definitionOfDone}
              onChange={(e) => update('definitionOfDone', e.target.value)}
            />
          </label>
          <div className="board-form-grid">
            <label className="field">
              <span>{tr('Kỳ')}</span>
              <select value={draft.periodId} onChange={(e) => update('periodId', e.target.value)}>
                {plan.periods.map((p) => (
                  <option value={p.id} key={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>{tr('Mục tiêu của việc')}</span>
              <select value={draft.goalId} onChange={(e) => update('goalId', e.target.value)}>
                {plan.goals.map((g) => (
                  <option value={g.id} key={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>{tr('Ưu tiên')}</span>
              <select
                value={draft.priority}
                onChange={(e) => update('priority', e.target.value as Priority)}
              >
                {Object.entries(priorityLabel).map(([p, label]) => (
                  <option key={p} value={p}>
                    {tr.message(label)}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>{draft.subtasks ? tr('Trạng thái tự động') : tr('Trạng thái')}</span>
              <select
                disabled={!!draft.subtasks}
                value={draft.status}
                onChange={(e) => update('status', e.target.value as TaskStatus)}
              >
                <option value="todo">{tr('Chưa làm')}</option>
                <option value="in_progress">{tr('Đang làm')}</option>
                <option value="done">{tr('Đã xong')}</option>
              </select>
            </label>
            <label className="field">
              <span>{tr('Hạn')}</span>
              <input
                type="date"
                min={plan.project.startDate}
                max={plan.project.endDate}
                value={draft.dueDate ?? ''}
                onChange={(e) => update('dueDate', e.target.value || null)}
              />
            </label>
            <DurationField
              label={tr('Ước lượng')}
              value={draft.effortMinutes}
              limit={1000000}
              onChange={(value) => update('effortMinutes', value)}
            />
          </div>
          {plan.people.length > 0 && (
            <fieldset className="board-fieldset">
              <legend>{tr('Người phụ trách')}</legend>
              <div className="board-check-list">
                {plan.people.map((p) => (
                  <label className="check-pill" key={p.id}>
                    <input
                      type="checkbox"
                      checked={draft.assigneeIds.includes(p.id)}
                      onChange={() => toggle('assigneeIds', p.id)}
                    />{' '}
                    {p.name}
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          <TrackingEditor
            onWarning={setChangingParts}
            items={draft.subtasks ?? []}
            update={(parts) =>
              setDraft((prev) => {
                if (parts.length) return { ...prev, subtasks: parts, status: rollup(parts) }
                const without = { ...prev }
                delete without.subtasks
                if (!task.subtasks) without.status = task.status
                return without
              })
            }
          />
          {hasLinks && (
            <details
              className="pt-edit-group"
              open={links.length + draft.dependsOn.length > 0 || undefined}
            >
              <summary>
                <GitFork size={16} />
                {tr('Việc cần làm trước và mốc bàn giao')}{' '}
                <small>{draft.dependsOn.length + links.length}</small>
                <ChevronDown size={15} />
              </summary>
              {plan.milestones.length > 0 && (
                <fieldset className="board-fieldset">
                  <legend>{tr('Cần cho mốc nào?')}</legend>
                  <div className="board-check-list board-dependencies">
                    {plan.milestones.map((m) => (
                      <label key={m.id} className="check-pill">
                        <input
                          type="checkbox"
                          checked={links.includes(m.id)}
                          disabled={
                            !links.includes(m.id) && (position.get(m.periodId) ?? -1) < periodNumber
                          }
                          onChange={() =>
                            setLinks((list) =>
                              list.includes(m.id) ? list.filter((id) => id !== m.id) : [...list, m.id],
                            )
                          }
                        />
                        {m.name}
                      </label>
                    ))}
                  </div>
                </fieldset>
              )}
              {choices.length > 0 && (
                <fieldset className="board-fieldset">
                  <legend>{tr('Việc nào cần xong trước?')}</legend>
                  {choices.length > 10 && (
                    <label className="field">
                      {tr('Tìm việc trong dự án')}
                      <input value={match} onChange={(e) => setMatch(e.target.value)} />
                    </label>
                  )}
                  <div className="board-check-list board-dependencies">
                    {filteredChoices.map((t) => (
                      <label className="check-pill" key={t.id}>
                        <input
                          type="checkbox"
                          aria-label={t.title}
                          checked={draft.dependsOn.includes(t.id)}
                          disabled={
                            !draft.dependsOn.includes(t.id) &&
                            (draft.dependsOn.length >= 50 ||
                              (position.get(t.periodId) ?? 0) > periodNumber)
                          }
                          onChange={() => toggle('dependsOn', t.id)}
                        />{' '}
                        <span>
                          {t.title}
                          <small>
                            {plan.periods[position.get(t.periodId) ?? 0]?.label}
                            {(position.get(t.periodId) ?? 0) > periodNumber ? ' ' + tr('· Kỳ sau') : ''}
                          </small>
                        </span>
                      </label>
                    ))}
                    {!filteredChoices.length && <span>{tr('Không tìm thấy việc nào.')}</span>}
                  </div>
                </fieldset>
              )}
            </details>
          )}
          <section className="pt-edit-io">
            <IOEditor label={tr('Đầu vào')} items={draft.inputs} onChange={(v) => update('inputs', v)} />
            <IOEditor
              label={tr('Đầu ra')}
              items={draft.outputs}
              onChange={(v) => update('outputs', v)}
            />
          </section>
        </div>
        <div className="pt-sheet-foot">
          {error && !leaving && (
            <p className="form-error" role="alert">
              {tr.message(error)}
            </p>
          )}
          {leaving ? (
            <>
              <p role="alert">{tr('Bạn còn thay đổi chưa lưu. Bỏ phần vừa sửa?')}</p>
              <div className="pt-sheet-tools">
                <button type="button" className="pt-quiet pt-remove" onClick={onClose}>
                  {tr('Bỏ thay đổi')}
                </button>
                <button type="button" className="primary-action" onClick={() => setLeaving(false)}>
                  {tr('Tiếp tục sửa')}
                </button>
              </div>
            </>
          ) : (
            <div className="pt-sheet-tools">
              <button className="pt-quiet" type="button" onClick={leave}>
                {tr('Hủy')}
              </button>
              <button className="primary-action" type="submit" disabled={saving || changingParts}>
                <Check size={15} />
                {saving ? tr('Đang lưu…') : tr('Lưu công việc')}
              </button>
            </div>
          )}
        </div>
      </form>
    </BoardDialog>
  )
}
