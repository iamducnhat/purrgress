'use client'
import { suggestedPredecessor } from '@/lib/list-links'
import { useLanguage } from '@/components/Language'
import { feedback, type Feedback } from '@/lib/i18n'
import TaskProcedure, { FlowPicker } from '../workflow/TaskProcedure'
import { tidyProcedure, type WorkflowCheck } from '../workflow/Builder'
import { attachProcedure, flowIssue, flowErrors } from '@/lib/workflow'
import { hubRpc, publicId } from '@/lib/hub'
import { useTemplateAccount } from '../templates/LibraryLink'
import DurationField from '../DurationField'

import {
  SlidersHorizontal,
  FileText,
  ArrowLeftRight,
  CalendarDays,
  Check,
  ChevronDown,
  Flag,
  GitFork,
  Pencil,
  Plus,
  X,
} from 'lucide-react'
import type { EditField } from './TaskRow'
import { PriorityControls, quadrantLabels } from './PriorityControls'
import {
  canAddReview,
  countHint,
  counter,
  reviewDraft,
  undoReview,
  validCount,
} from '@/lib/task-presets'
import { quadrant, score } from '@/lib/priority'
import { useId, useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import type { PlanTask, PlanTaskIO, ProjectPlan, TaskStatus } from '@/lib/types'
import BoardDialog, { DiscardChanges } from './BoardDialog'
import { BackButton } from '../Navigation'
import { keepSchedule, taskWindow } from '@/lib/task-dates'
import ScheduleChange, { reviewSchedule } from './ScheduleChange'
import { taskDefaults } from '@/lib/quick-plan'
import { periodLabel, timeLabel, taskEditProblem, searchText } from './board-logic'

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
  today,
  plan,
  onClose,
  onSave,
  focus = 'title',
}: {
  task: PlanTask
  today: string
  plan: ProjectPlan
  onClose: () => void
  focus?: EditField
  onSave: (task: PlanTask, milestones: string[]) => Promise<string | null>
}) {
  const tr = useLanguage()
  const [initial] = useState(() => {
    const hint =
      focus === 'tracking' && task.status !== 'done' && !task.subtasks && !task.workflow
        ? countHint(task.title)
        : undefined
    const base: PlanTask = {
      ...structuredClone(task),
      ...(hint && { subtasks: [counter(task.title, hint)], status: 'todo' as const }),
      description: task.description === task.title ? '' : task.description,
      definitionOfDone: task.definitionOfDone === task.title ? '' : task.definitionOfDone,
    }
    const review = focus === 'review' && canAddReview(base) ? reviewDraft(base, tr) : undefined
    return { base, review, hint }
  })
  const [review, setReview] = useState(initial.review)
  const [draft, setDraft] = useState<PlanTask>(initial.review?.after ?? initial.base)
  const addingReview = !!review && !!undoReview(draft, review)
  const range = taskWindow(plan, draft)
  const [links, setLinks] = useState(() =>
    plan.milestones.filter((m) => m.taskIds.includes(task.id)).map((m) => m.id),
  )
  const [match, setMatch] = useState('')
  const editing = plan.tasks.some((t) => t.id === task.id)
  // Both views use the same draft, validation and save. Opening the rest of
  // the task must never reset a slider, a pending edit or a picked workflow.
  const [focused, setFocused] = useState(
    () => editing && ['tracking', 'weights', 'review'].includes(focus),
  )
  const firstCount =
    focused &&
    focus === 'tracking' &&
    !task.subtasks?.length &&
    !draft.workflow &&
    draft.subtasks?.length === 1 &&
    draft.subtasks[0].kind === 'slider' &&
    !draft.dependsOn.some((id) => plan.tasks.find((item) => item.id === id)?.status !== 'done')
      ? draft.subtasks[0]
      : undefined
  const invalidCount = !!firstCount && !validCount(firstCount)
  const expanded = useRef(false)
  const periodNumber = plan.periods.findIndex((p) => p.id === draft.periodId)
  const position = new Map(plan.periods.map((p, i) => [p.id, i]))
  const choices = plan.tasks.filter((t) => t.id !== draft.id)
  const suggested = suggestedPredecessor(plan, { ...draft, dependsOn: task.dependsOn })
  if (suggested) {
    choices.splice(choices.indexOf(suggested), 1)
    choices.unshift(suggested)
  }
  const [error, setError] = useState<Feedback | null>(null)
  const update = <K extends keyof PlanTask>(key: K, value: PlanTask[K]) =>
    setDraft((prev) => ({ ...prev, [key]: value }))
  const toggle = (key: 'assigneeIds' | 'dependsOn', id: string) => {
    const values = draft[key]
    update(key, values.includes(id) ? values.filter((v) => v !== id) : [...values, id])
  }
  const [saving, setSaving] = useState(false)
  const account = useTemplateAccount()
  const [used, remember] = useState<{ id: string; account: string }[]>([])
  const [changingParts, setChangingParts] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const [picking, setPicking] = useState(false)
  const form = useRef<HTMLFormElement>(null)
  // One editable group at a time. The name stays local to this editor, so
  // another open project or the workflow picker cannot collapse its fields.
  const sections = useId()
  const validationTarget = useRef(false)
  // A field opened directly from the inspector has no intermediate page.
  // Once a group is chosen in this form, Back returns to that choice.
  const pickedGroup = useRef(false)
  function back() {
    const current = form.current?.querySelector<HTMLDetailsElement>('[data-group][open]')
    if (
      current &&
      pickedGroup.current &&
      !focused &&
      !picking &&
      !leaving &&
      !changingParts &&
      !invalidCount &&
      !saving
    ) {
      current.open = false
      current.querySelector('summary')?.focus({ preventScroll: true })
      current.querySelector('summary')?.scrollIntoView({ block: 'nearest' })
      return
    }
    leave()
  }
  function reveal(group: string) {
    const holder = form.current?.querySelector<HTMLDetailsElement>('[data-group="' + group + '"]')
    if (!holder) return
    holder.open = true
    holder.querySelector('summary')?.scrollIntoView({ block: 'nearest' })
  }
  useLayoutEffect(() => {
    if (expanded.current) {
      expanded.current = false
      const input = form.current?.querySelector<HTMLInputElement>('.pt-title-field input')
      input?.closest('.pt-sheet')?.scrollTo({ top: 0 })
      input?.focus({ preventScroll: true })
      return
    }
    if (focus === 'title') return
    const selectors = {
      tracking: '.pg-record-first input, .pt-mode-buttons button[aria-pressed=true], .wf-builder',
      review: '.pg-review-added, .pg-use-review',
      weights: '.pt-weights > summary',
      links: '[data-task-links] > summary',
      priority: '[data-task-priority]',
      due: '[data-task-due]',
      repeat: '[data-task-repeat]',
      start: '[data-task-start]',
      goal: '[data-task-goal]',
      period: '[data-task-period]',
      description: '[data-task-description]',
      criteria: '[data-task-criteria]',
      effort: '.pt-duration input',
      people: '[data-task-people] input',
    }
    const field =
      (focus === 'people'
        ? form.current?.querySelector<HTMLElement>('[data-task-people] input:checked')
        : null) ?? form.current?.querySelector<HTMLElement>(selectors[focus])
    if (field) {
      // The portal's layout effect can run before this lookup. A marker
      // alone leaves the dialog itself, rather than the requested input, focused.
      field.dataset.startFocus = 'true'
      if (!field.hasAttribute('tabindex') && !field.matches('input,button,select,textarea,summary'))
        field.tabIndex = -1
      field.focus({ preventScroll: true })
      if (!focused || focus === 'review' || focus === 'weights')
        field.scrollIntoView({ block: 'center' })
    }
  }, [focus, focused])
  const workflowCheck = useRef<WorkflowCheck>(null)
  const picker = useRef<HTMLDivElement>(null)
  const returnTo = useRef<'trigger' | 'flow' | null>(null)
  useLayoutEffect(() => {
    if (picking) {
      picker.current?.closest('.pt-sheet')?.scrollTo({ top: 0 })
      picker.current?.focus({ preventScroll: true })
      return
    }
    if (!returnTo.current) return
    const target = form.current?.querySelector<HTMLElement>(
      returnTo.current === 'flow' ? '.wf-builder' : '[data-pick-flow]',
    )
    returnTo.current = null
    target?.focus({ preventScroll: true })
    target?.scrollIntoView({ block: 'nearest' })
  }, [picking])
  const [before] = useState(() => JSON.stringify([initial.base, links]))
  function leave() {
    if (picking) {
      returnTo.current = 'trigger'
      setPicking(false)
      return
    }
    if (saving) return
    if (leaving) {
      setLeaving(false)
      return
    }
    // The suggested preview is ours, not an unsaved change made by the user.
    if (JSON.stringify([draft === initial.review?.after ? initial.base : draft, links]) !== before)
      setLeaving(true)
    else onClose()
  }
  const filteredChoices = choices.filter((t) =>
    searchText(t.title).includes(searchText(match.trim())),
  )
  const hasLinks = plan.milestones.length > 0 || choices.length > 0
  const scheduleFocus = ['start', 'due', 'effort', 'people', 'repeat'].includes(focus)
  const linked = [
    ...draft.dependsOn.map((id) => choices.find((t) => t.id === id)?.title),
    ...links.map((id) => plan.milestones.find((m) => m.id === id)?.name),
  ].filter(Boolean)
  const dateSummary = range.invalid
    ? tr('Chọn ngày hợp lệ.')
    : range.reversed
      ? tr('Hạn không thể sớm hơn ngày bắt đầu.')
      : draft.startDate && draft.dueDate
        ? periodLabel(draft.startDate, draft.dueDate, tr.language)
        : draft.dueDate
          ? tr('Hạn {0}', timeLabel(draft.dueDate, tr.language))
          : draft.startDate
            ? tr('Bắt đầu {0}', timeLabel(draft.startDate, tr.language))
            : null
  const summary = [
    dateSummary,
    ...plan.people.filter((p) => draft.assigneeIds.includes(p.id)).map((p) => p.name),
  ]
    .filter(Boolean)
    .join(' · ')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (leaving || saving || changingParts || picking || invalidCount) return
    const prepared = taskDefaults(draft)
    if (!prepared.startDate) delete prepared.startDate
    if (range.reversed || range.invalid) {
      reveal('dates')
      return
    }
    if (prepared.workflow) {
      if (workflowCheck.current && !workflowCheck.current.validate()) {
        reveal('progress')
        setError(null)
        return
      }
      const tidy = tidyProcedure({ workflow: prepared.workflow, subtasks: prepared.subtasks ?? [] })
      const issue = flowIssue(tidy.workflow, tidy.subtasks)
      if (issue) {
        reveal('progress')
        setError(flowErrors[issue])
        return
      }
      if (
        !tidy.workflow.title ||
        tidy.workflow.chains.some((c) => !c.title) ||
        tidy.workflow.nodes.some((n) => !n.title || !n.instructions) ||
        tidy.subtasks.some((s) => !s.title)
      ) {
        reveal('progress')
        setError('Điền đủ tên, hướng dẫn và các mục theo dõi trước khi lưu.')
        return
      }
      prepared.workflow = tidy.workflow
    }
    if (!prepared.repeat) delete prepared.repeat
    if (prepared.repeat && !prepared.dueDate) {
      reveal('dates')
      setError(feedback('Đặt hạn cho việc lặp lại.'))
      return
    }
    const problem = taskEditProblem(plan, prepared)
    if (problem) {
      setError(problem)
      return
    }
    if (
      draft.inputs.concat(draft.outputs).some((item) => !item.title.trim() || !item.details.trim())
    ) {
      reveal('io')
      setError(feedback('Mỗi đầu vào và đầu ra cần có tiêu đề và mô tả.'))
      return
    }
    const invalid = plan.milestones.find(
      (m) => links.includes(m.id) && (position.get(m.periodId) ?? -1) < periodNumber,
    )
    if (invalid) {
      reveal('links')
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
      const clean = prepared
      if (draft.subtasks)
        clean.subtasks = draft.subtasks.map(({ group, unit, ...part }) => ({
          ...part,
          title: part.title.trim(),
          ...(group?.trim() ? { group: group.trim() } : {}),
          ...(unit?.trim() ? { unit: unit.trim() } : {}),
        }))
      const saveError = await onSave(clean, links)
      if (saveError) setError(saveError)
      else if (account && clean.workflow) {
        const ids = new Set(used.filter((r) => r.account === account).map((r) => r.id))
        for (const id of ids) void hubRpc('use', { id }).catch(() => {})
      }
    } finally {
      setSaving(false)
    }
  }
  const title = picking
    ? tr('Chọn quy trình')
    : focused && addingReview
      ? tr('Xem trước khi lưu')
      : focused
        ? tr('Cách theo dõi')
        : editing
          ? tr('Sửa công việc')
          : tr('Thêm công việc')
  return (
    <BoardDialog title={title} onClose={leave} onBack={back} sheet>
      {leaving && <DiscardChanges onKeep={() => setLeaving(false)} onDiscard={onClose} />}
      <div className="pt-sheet-head">
        <BackButton onBack={back} disabled={saving} />
        <h3>{title}</h3>
        {focused && !picking && (
          <button
            type="button"
            className="pt-quiet pg-track-expand"
            title={tr('Sửa công việc')}
            aria-label={tr('Sửa công việc')}
            disabled={saving || leaving || changingParts || invalidCount}
            onClick={() => {
              expanded.current = true
              setFocused(false)
            }}
          >
            <Pencil size={15} />
            <span>{tr('Sửa công việc')}</span>
          </button>
        )}
        {!picking && (
          <button
            type="button"
            className="pt-ghost"
            aria-label={tr('Đóng')}
            disabled={saving}
            onClick={leave}
          >
            <X size={20} />
          </button>
        )}
      </div>
      {picking && (
        <div className="wf-subview" role="region" aria-label={title} ref={picker} tabIndex={-1}>
          <FlowPicker
            taskLabel={draft.title.trim()}
            attach={(picked, id) => {
              try {
                const next = attachProcedure(draft, picked)
                setDraft(next)
                if (account && publicId(id)) remember((items) => [...items, { account, id }])
                returnTo.current = 'flow'
                setPicking(false)
              } catch {
                return false
              }
            }}
          />
        </div>
      )}
      {/* Keep edits mounted, but never submit a draft while previewing a workflow. */}
      <form
        ref={form}
        hidden={picking}
        className="task-editor-form pt-task-form"
        data-track-only={focused || undefined}
        onSubmit={submit}
        onKeyDown={range.extended ? reviewSchedule : undefined}
        aria-busy={saving}
        inert={saving}
        onInvalidCapture={(e) => {
          if (validationTarget.current) {
            e.preventDefault()
            return
          }
          validationTarget.current = true
          queueMicrotask(() => {
            validationTarget.current = false
          })
          let box = (e.target as HTMLElement).closest('details')
          while (box) {
            box.open = true
            box = box.parentElement?.closest('details') ?? null
          }
        }}
      >
        <div
          className="pt-task-fields"
          inert={leaving}
          onClickCapture={(event) => {
            if (event.target instanceof Element && event.target.closest('[data-group] > summary'))
              pickedGroup.current = true
          }}
        >
          {!focused && (
            <label className="field pt-title-field">
              <span>{tr('Tên công việc')}</span>
              <input
                data-start-focus={focus === 'title' || undefined}
                required
                pattern=".*\S.*"
                maxLength={200}
                placeholder={tr('Việc cần làm')}
                value={draft.title}
                onChange={(e) => update('title', e.target.value)}
              />
            </label>
          )}
          {!focused && (
            <div className="pg-task-basics">
              <details
                name={sections}
                data-group="priority"
                className="pt-edit-group pg-early-links pg-edit-priority"
                open={focus === 'priority' || undefined}
              >
                <summary>
                  <Flag size={16} />
                  <span>{tr('Ưu tiên')}</span>
                  <small>
                    {tr(quadrantLabels[quadrant(draft, today)])} · {score(draft.priority)}/100
                  </small>
                  <ChevronDown size={15} />
                </summary>
                <PriorityControls task={draft} today={today} change={setDraft} />
              </details>
              <details
                name={sections}
                data-group="dates"
                className="pt-edit-group pg-early-links"
                open={scheduleFocus || undefined}
              >
                <summary>
                  <CalendarDays size={16} />
                  <span>
                    {plan.people.length ? tr('Người và lịch') : tr('Lịch')}
                    {summary && (
                      <span
                        data-user-content={!(range.invalid || range.reversed) || undefined}
                        className="pg-linked-caption"
                      >
                        {summary}
                      </span>
                    )}
                  </span>
                  <ChevronDown size={15} />
                </summary>
                <div className="board-form-grid">
                  <label className="field">
                    <span>{tr('Ngày bắt đầu')}</span>
                    <input
                      type="date"
                      min="0001-01-01"
                      max="9999-12-31"
                      data-task-start
                      value={draft.startDate ?? ''}
                      onChange={(e) => update('startDate', e.target.value || undefined)}
                    />
                  </label>
                  <label className="field">
                    <span>{tr('Hạn')}</span>
                    <input
                      type="date"
                      min="0001-01-01"
                      max="9999-12-31"
                      required={!!draft.repeat}
                      data-task-due
                      value={draft.dueDate ?? ''}
                      onChange={(e) => update('dueDate', e.target.value || null)}
                    />
                  </label>
                  <ScheduleChange
                    plan={plan}
                    range={range}
                    reset={() => {
                      setDraft((current) => ({ ...current, ...keepSchedule(plan, current, task) }))
                    }}
                  />
                  <label className="field">
                    <span>{tr('Lặp lại')}</span>
                    <select
                      data-task-repeat
                      value={draft.repeat ?? ''}
                      onChange={(e) =>
                        update('repeat', (e.target.value || undefined) as PlanTask['repeat'])
                      }
                    >
                      <option value="">{tr('Không lặp')}</option>
                      <option value="daily">{tr('Hằng ngày')}</option>
                      <option value="weekly">{tr('Hằng tuần')}</option>
                    </select>
                    {draft.repeat && (
                      <small>{tr('Hoàn thành một lần để tạo lần kế tiếp, đến hết dự án.')}</small>
                    )}
                  </label>
                  <DurationField
                    label={tr('Ước lượng')}
                    value={draft.effortMinutes}
                    limit={1000000}
                    onChange={(value) => update('effortMinutes', value)}
                  />
                </div>
                {plan.people.length > 0 && (
                  <fieldset className="board-fieldset" data-task-people>
                    <legend>{tr('Người phụ trách')}</legend>
                    <div className="board-check-list">
                      {plan.people.map((p) => (
                        <label className="check-pill" key={p.id}>
                          <input
                            type="checkbox"
                            checked={draft.assigneeIds.includes(p.id)}
                            onChange={() => toggle('assigneeIds', p.id)}
                          />{' '}
                          <span data-user-content>{p.name}</span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                )}
              </details>
              {hasLinks && (
                <details
                  className="pt-edit-group pg-early-links"
                  data-task-links
                  name={sections}
                  data-group="links"
                  open={focus === 'links' || undefined}
                >
                  <summary>
                    <GitFork size={16} />
                    <span>
                      {plan.milestones.length > 0
                        ? tr('Việc liên quan')
                        : tr('Việc cần xong trước')}
                      {linked.length > 0 && (
                        <span data-user-content className="pg-linked-caption">
                          {linked.join(' · ')}
                        </span>
                      )}
                    </span>
                    {draft.dependsOn.length + links.length > 0 && (
                      <small>{draft.dependsOn.length + links.length}</small>
                    )}
                    <ChevronDown size={15} />
                  </summary>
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
                              <span data-user-content>{t.title}</span>
                              <small>
                                {t === suggested && <>{tr('Gợi ý từ tên việc')} · </>}
                                <span data-user-content>
                                  {plan.periods[position.get(t.periodId) ?? 0]?.label}
                                </span>
                                {(position.get(t.periodId) ?? 0) > periodNumber
                                  ? ' ' + tr('· Kỳ sau')
                                  : ''}
                              </small>
                            </span>
                          </label>
                        ))}
                        {!filteredChoices.length && <span>{tr('Không tìm thấy việc nào.')}</span>}
                      </div>
                    </fieldset>
                  )}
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
                                !links.includes(m.id) &&
                                (position.get(m.periodId) ?? -1) < periodNumber
                              }
                              onChange={() =>
                                setLinks((list) =>
                                  list.includes(m.id)
                                    ? list.filter((id) => id !== m.id)
                                    : [...list, m.id],
                                )
                              }
                            />
                            <span data-user-content>{m.name}</span>
                          </label>
                        ))}
                      </div>
                    </fieldset>
                  )}
                </details>
              )}
            </div>
          )}
          <details
            name={sections}
            className="pt-edit-group pg-early-links pg-edit-tracking"
            data-group="progress"
            data-solo={focused || undefined}
            open={focused || undefined}
          >
            <summary
              hidden={focused}
              onClick={(e) => {
                if (changingParts || invalidCount) e.preventDefault()
              }}
            >
              <SlidersHorizontal size={16} />
              <span>{tr('Cách theo dõi')}</span>
              <small>{draft.workflow ? tr('Quy trình') : draft.subtasks?.length || ''}</small>
              <ChevronDown size={15} />
            </summary>
            <TaskProcedure
              focused={focused}
              recordFirst={!!(initial.hint && firstCount)}
              tasks={plan.tasks}
              review={review}
              onReview={setReview}
              changingParts={changingParts}
              showReview={focused && (focus === 'review' || !!task.subtasks?.length)}
              showWeights={focused && focus === 'weights'}
              validation={workflowCheck}
              value={draft}
              change={setDraft}
              onWarning={setChangingParts}
              openPicker={() => {
                setPicking(true)
              }}
            />
            {editing &&
              task.status === 'in_progress' &&
              !task.subtasks &&
              draft.subtasks &&
              draft.status === 'todo' && (
                <p className="pt-hint" role="status">
                  {tr('Sau khi lưu, tiến độ sẽ tính theo các mục mới và bắt đầu từ 0%.')}
                </p>
              )}
          </details>
          {!focused && (
            <details
              name={sections}
              data-group="details"
              className="pt-edit-group pg-early-links pg-task-extra"
              open={['description', 'criteria', 'goal', 'period'].includes(focus) || undefined}
            >
              <summary>
                <FileText size={16} />
                <span>{tr('Chi tiết')}</span>
                <ChevronDown size={16} />
              </summary>
              <div>
                <label className="field">
                  <span>{tr('Mô tả')}</span>
                  <textarea
                    maxLength={4000}
                    rows={3}
                    data-task-description
                    value={draft.description}
                    onChange={(e) => update('description', e.target.value)}
                  />
                </label>
                <label className="field">
                  <span>{tr('Tiêu chí hoàn thành')}</span>
                  <textarea
                    maxLength={3000}
                    rows={2}
                    data-task-criteria
                    value={draft.definitionOfDone}
                    onChange={(e) => update('definitionOfDone', e.target.value)}
                  />
                </label>
                <div className="board-form-grid">
                  <label className="field">
                    <span>{tr('Kỳ')}</span>
                    <select
                      data-user-content
                      data-task-period
                      value={draft.periodId}
                      onChange={(e) => update('periodId', e.target.value)}
                    >
                      {plan.periods.map((p) => (
                        <option value={p.id} key={p.id}>
                          {p.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="field">
                    <span>{tr('Mục tiêu')}</span>
                    <select
                      data-user-content
                      data-task-goal
                      value={draft.goalId}
                      onChange={(e) => update('goalId', e.target.value)}
                    >
                      {plan.goals.map((g) => (
                        <option value={g.id} key={g.id}>
                          {g.name}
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
                </div>
              </div>
            </details>
          )}
          {!focused && (
            <details className="pt-edit-group pg-early-links" name={sections} data-group="io">
              <summary>
                <ArrowLeftRight size={16} />
                <span>{tr('Đầu vào và đầu ra')}</span>
                <small>{draft.inputs.length + draft.outputs.length || ''}</small>
                <ChevronDown size={15} />
              </summary>
              <div>
                <section className="pt-edit-io">
                  <IOEditor
                    label={tr('Đầu vào')}
                    items={draft.inputs}
                    onChange={(v) => update('inputs', v)}
                  />
                  <IOEditor
                    label={tr('Đầu ra')}
                    items={draft.outputs}
                    onChange={(v) => update('outputs', v)}
                  />
                </section>
              </div>
            </details>
          )}
        </div>
        <div className="pt-sheet-foot">
          {error && !leaving && (
            <p className="form-error" role="alert">
              {tr.message(error)}
            </p>
          )}
          <div className="pt-sheet-tools">
            <button className="pt-quiet" type="button" onClick={leave}>
              {tr('Hủy')}
            </button>
            <button
              className="primary-action"
              type="submit"
              disabled={
                saving ||
                changingParts ||
                invalidCount ||
                (focus === 'review' && !draft.workflow && JSON.stringify([draft, links]) === before)
              }
            >
              <Check size={15} />
              {saving
                ? tr('Đang lưu…')
                : range.extended
                  ? tr('Mở rộng lịch và lưu')
                  : addingReview
                    ? tr('Thêm bước duyệt')
                    : firstCount
                      ? firstCount.value > 0 && !invalidCount
                        ? tr('Ghi {0}/{1}', firstCount.value, firstCount.steps)
                        : tr('Lưu và ghi tiến độ')
                      : tr('Lưu')}
            </button>
          </div>
        </div>
      </form>
    </BoardDialog>
  )
}
