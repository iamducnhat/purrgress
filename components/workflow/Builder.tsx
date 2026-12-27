import { Weights } from './Weights'
import { useImperativeHandle, useState, type Ref } from 'react'
import { useFieldIssue } from '../FieldIssue'
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  GitFork,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react'
import { useLanguage } from '../Language'
import { flowErrors, flowId, flowIssue, inspectFlow } from '@/lib/workflow'
import type { Chain, Procedure, Subtask, WorkflowNode, PlanTask } from '@/lib/types'
import type { Message, Translator } from '@/lib/i18n'

function control(title: string, slider = false): Subtask {
  return { title, id: flowId(), kind: slider ? 'slider' : 'check', value: 0, steps: slider ? 5 : 1 }
}
function newNode(chainId: string, part: Subtask, title: string): WorkflowNode {
  return { id: flowId(), chainId, title, instructions: '', partIds: [part.id], dependsOn: [] }
}
export function newProcedure(t: Translator, task?: PlanTask): Procedure {
  const title = (task?.title.trim() || t('Quy trình mới')).slice(0, 160)
  const chain = { id: flowId(), title: t('Nhánh {0}', 1) }
  const first = control(t('Đã kiểm tra kết quả'))
  const node = newNode(chain.id, first, t('Bước {0}', 1))
  if (task) {
    node.instructions = task.description.trim().slice(0, 4000)
    const io = (rows: PlanTask['inputs']) =>
      rows
        .filter((row) => row.title || row.details)
        .map((row) => [row.title, row.details].filter(Boolean).join(' · '))
        .join('\n')
        .slice(0, 1400)
    if (io(task.inputs)) node.input = io(task.inputs)
    if (io(task.outputs)) node.output = io(task.outputs)
    if (task.definitionOfDone.trim()) node.criteria = task.definitionOfDone.slice(0, 1400)
  }
  return { workflow: { title, chains: [chain], nodes: [node] }, subtasks: [first] }
}
function field(text: string) {
  return text.trim() ? text : undefined
}
export function tidyProcedure({ workflow, subtasks }: Procedure): Procedure {
  return {
    workflow: {
      title: workflow.title.trim(),
      chains: workflow.chains.map((c) => ({ ...c, title: c.title.trim() })),
      nodes: workflow.nodes.map(({ input, output, criteria, when, ...node }) => ({
        ...(when && { when }),
        ...node,
        title: node.title.trim(),
        instructions: node.instructions.trim(),
        ...(input?.trim() ? { input: input.trim() } : {}),
        ...(output?.trim() ? { output: output.trim() } : {}),
        ...(criteria?.trim() ? { criteria: criteria.trim() } : {}),
      })),
    },
    subtasks: subtasks.map(({ unit, group, options, ...p }) => ({
      ...(options &&
        p.kind === 'choice' && {
          options: [options[0].trim(), options[1].trim()] as [string, string],
        }),
      ...p,
      title: p.title.trim(),
      ...(group?.trim() ? { group: group.trim() } : {}),
      ...(unit?.trim() && p.kind === 'slider' ? { unit: unit.trim() } : {}),
    })),
  }
}
function label(t: Translator, k: keyof Pick<WorkflowNode, 'input' | 'output' | 'criteria'>) {
  return k === 'input' ? t('Đầu vào') : k === 'output' ? t('Đầu ra') : t('Tiêu chí hoàn thành')
}
export type WorkflowCheck = { validate: () => boolean }

export function ProcedureEditor({
  validation,
  forTemplate = false,
  value,
  change,
  allowTitle = true,
}: {
  validation?: Ref<WorkflowCheck>
  forTemplate?: boolean
  value: Procedure
  change: (recipe: Procedure) => void
  allowTitle?: boolean
}) {
  const t = useLanguage()
  const { workflow: flow, subtasks: parts } = value
  const [open, setOpen] = useState<string | undefined>(
    () => flow.nodes.find((node) => !node.title.trim() || !node.instructions.trim())?.id,
  )
  const [removing, remove] = useState('')
  const state = inspectFlow(flow, parts)
  const reason = flowIssue(flow, parts)
  const errors = useFieldIssue()
  useImperativeHandle(validation, () => ({
    validate() {
      function fail(field: string, message: Message, step?: string) {
        if (step) setOpen(step)
        errors.report(field, message)
        return false
      }
      if (allowTitle && !flow.title.trim()) return fail('flow', 'Đặt tên cho quy trình.')
      for (const chain of flow.chains) {
        if (!chain.title.trim()) return fail('chain-' + chain.id, 'Đặt tên cho nhánh này.')
        for (const step of flow.nodes.filter((n) => n.chainId === chain.id)) {
          if (!step.title.trim()) return fail('step-' + step.id, 'Đặt tên cho bước này.', step.id)
          if (!step.instructions.trim())
            return fail('how-' + step.id, 'Ghi rõ cần làm gì ở bước này.', step.id)
          for (const part of state.parts(step)) {
            if (!part.title.trim())
              return fail('part-' + part.id, 'Đặt tên cho việc con này.', step.id)
            if (
              part.kind === 'slider' &&
              (!Number.isInteger(part.steps) ||
                part.steps < Math.max(2, part.value) ||
                part.steps > 10000)
            ) {
              return fail(
                'scale-' + part.id,
                'Chọn từ 2 đến 10.000 nấc. Tổng số nấc cần bằng hoặc lớn hơn số đã làm.',
                step.id,
              )
            }
          }
        }
      }
      errors.clear()
      return true
    },
  }))
  function patch(update: Partial<typeof flow>, next = parts) {
    remove('')
    errors.clear()
    change({ workflow: { ...flow, ...update }, subtasks: next })
  }
  function update(node: WorkflowNode, next: Partial<WorkflowNode>, all = parts) {
    patch({ nodes: flow.nodes.map((n) => (n.id === node.id ? { ...n, ...next } : n)) }, all)
  }
  function add(parent?: Chain) {
    const chain = parent ?? { id: flowId(), title: t('Nhánh {0}', flow.chains.length + 1) }
    const part = control(t('Đã kiểm tra kết quả'))
    const node = newNode(
      chain.id,
      part,
      t('Bước {0}', flow.nodes.filter((n) => n.chainId === chain.id).length + 1),
    )
    patch(
      { nodes: [...flow.nodes, node], chains: parent ? flow.chains : [...flow.chains, chain] },
      [...parts, part],
    )
    setOpen(node.id)
  }
  function drop(node: WorkflowNode) {
    const nodes = flow.nodes
      .filter((n) => n.id !== node.id)
      .map(({ when, ...n }) => ({
        ...n,
        ...(when && when.step !== node.id && { when }),
        dependsOn: n.dependsOn.filter((id) => id !== node.id),
      }))
    patch(
      { nodes, chains: flow.chains.filter((c) => nodes.some((n) => n.chainId === c.id)) },
      parts.filter((p) => !node.partIds.includes(p.id)),
    )
    setOpen(undefined)
  }
  function move(node: WorkflowNode, target: WorkflowNode) {
    const nodes = [...flow.nodes]
    const i = nodes.indexOf(node),
      j = nodes.indexOf(target)
    nodes[i] = target
    nodes[j] = node
    patch({ nodes })
  }
  function patchPart(part: Subtask, data: Partial<Subtask>) {
    patch(
      {},
      parts.map((p) => {
        if (p !== part) return p
        const item = { ...p, ...data }
        if (item.kind !== 'choice') delete item.options
        if (item.kind !== 'slider') delete item.unit
        return item
      }),
    )
  }
  function appendPart(node: WorkflowNode, slider = false) {
    const part = control('', slider)
    update(node, { partIds: [...node.partIds, part.id] }, [...parts, part])
  }
  return (
    <section className="wf-builder" tabIndex={-1} aria-label={flow.title || t('Quy trình')}>
      {allowTitle && (
        <label className="field">
          <span>{forTemplate ? t('Tên quy trình trong công việc') : t('Tên quy trình')}</span>
          <input
            maxLength={160}
            {...errors.field('flow')}
            value={flow.title}
            onChange={(e) => patch({ title: e.target.value })}
          />
        </label>
      )}
      {errors.hint('flow')}
      {flow.chains.map((chain, c) => {
        const lane = flow.nodes.filter((n) => n.chainId === chain.id)
        return (
          <div className="wf-lane-edit" key={chain.id}>
            <label className="wf-chain-field">
              <GitFork size={15} />
              <input
                {...errors.field('chain-' + chain.id)}
                aria-label={t('Nhánh {0}', c + 1)}
                value={chain.title}
                maxLength={160}
                onChange={(e) =>
                  patch({
                    chains: flow.chains.map((a) =>
                      a === chain ? { ...a, title: e.target.value } : a,
                    ),
                  })
                }
              />
              <Pencil size={13} aria-hidden="true" />
            </label>
            {errors.hint('chain-' + chain.id)}
            {lane.map((node, i) => {
              const show = open === node.id
              const { rule, answer } = state.condition(node)
              const locked = state.started.has(node.id)
              const usedAsRule = flow.nodes.some((n) => n.when?.step === node.id)
              const choices = flow.nodes.filter(
                (n) =>
                  n.id !== node.id &&
                  n.partIds.length === 1 &&
                  state.parts(n)[0]?.kind === 'choice' &&
                  (n.chainId !== node.chainId || lane.indexOf(n) < i || n.id === node.when?.step),
              )
              const peers = flow.nodes.filter(
                (x) => x.chainId !== node.chainId || node.dependsOn.includes(x.id),
              )
              const invalid =
                !node.title.trim() ||
                !node.instructions.trim() ||
                state.parts(node).some((p) => !p.title.trim())
              return (
                <div key={node.id} className="wf-edit-step" data-expanded={show}>
                  <button
                    type="button"
                    className="wf-summary"
                    aria-expanded={show}
                    onClick={() => {
                      setOpen(show ? undefined : node.id)
                      remove('')
                    }}
                  >
                    <span className="wf-index">{i + 1}</span>
                    <span className="wf-caption">
                      {node.title || t('Bước {0}', i + 1)}
                      {!show && invalid && <small>{t('Thiếu tên hoặc hướng dẫn')}</small>}
                      {!show && !invalid && rule && answer && (
                        <small>{t('Nếu chọn “{1}” ở bước “{0}”', rule.title, answer)}</small>
                      )}
                      {!show && !invalid && node.dependsOn.length > 0 && (
                        <small>
                          {t('Cần xong trước')} ·{' '}
                          {node.dependsOn.map((id) => state.nodes.get(id)?.title).join(', ')}
                        </small>
                      )}
                    </span>
                    <span className="wf-percent">{t('{0} việc con', node.partIds.length)}</span>
                    {show ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                  </button>
                  {show && (
                    <div className="wf-fields">
                      <label className="field">
                        <span>{t('Tên bước')}</span>
                        <input
                          {...errors.field('step-' + node.id)}
                          value={node.title}
                          onChange={(e) => update(node, { title: e.target.value })}
                          maxLength={160}
                        />
                      </label>
                      {errors.hint('step-' + node.id)}
                      <label className="field">
                        <span>{t('Cách làm')}</span>
                        <textarea
                          {...errors.field('how-' + node.id)}
                          value={node.instructions}
                          rows={3}
                          maxLength={4000}
                          placeholder={t('Mở tệp nào, làm gì và kiểm tra kết quả ở đâu?')}
                          onChange={(e) => update(node, { instructions: e.target.value })}
                        />
                      </label>
                      {errors.hint('how-' + node.id)}
                      <details
                        className="wf-extra"
                        open={!!(node.input || node.output || node.criteria) || undefined}
                      >
                        <summary>
                          {t('Đầu vào, đầu ra và tiêu chí')}
                          <ChevronDown size={16} />
                        </summary>
                        {(['input', 'output', 'criteria'] as const).map((k) => (
                          <label key={k} className="field">
                            <span>{label(t, k)}</span>
                            <textarea
                              maxLength={1400}
                              rows={2}
                              value={node[k] ?? ''}
                              onChange={(e) => update(node, { [k]: e.target.value })}
                            />
                          </label>
                        ))}
                      </details>
                      {(choices.length > 0 || node.when) && (
                        <label className="pt-condition">
                          <span>{t('Khi nào cần làm bước này?')}</span>
                          <select
                            value={node.when ? node.when.step + ':' + node.when.answer : ''}
                            disabled={locked}
                            onChange={(e) => {
                              const [step, value] = e.target.value.split(':')
                              update(node, {
                                when: step ? { step, answer: value === '2' ? 2 : 1 } : undefined,
                              })
                            }}
                          >
                            <option value="">{t('Luôn thực hiện')}</option>
                            {choices.map((n) =>
                              state.parts(n)[0].options?.map((option, index) => (
                                <option key={n.id + index} value={n.id + ':' + (index + 1)}>
                                  {t('Nếu chọn “{1}” ở bước “{0}”', n.title, option)}
                                </option>
                              )),
                            )}
                          </select>
                        </label>
                      )}
                      {peers.length > 0 && (
                        <details className="wf-extra" open={node.dependsOn.length > 0 || undefined}>
                          <summary>
                            {t('Chờ bước ở nhánh khác')}
                            <span>
                              {node.dependsOn.length ? ' · ' + node.dependsOn.length : ''}
                            </span>
                            <ChevronDown size={16} />
                          </summary>
                          {peers.map((other) => (
                            <label key={other.id} className="wf-choice">
                              <input
                                type="checkbox"
                                checked={node.dependsOn.includes(other.id)}
                                onChange={(e) =>
                                  update(node, {
                                    dependsOn: e.target.checked
                                      ? [...node.dependsOn, other.id]
                                      : node.dependsOn.filter((id) => id !== other.id),
                                  })
                                }
                              />
                              <span>
                                {flow.chains.find((c) => c.id === other.chainId)?.title} ·{' '}
                                {other.title}
                              </span>
                            </label>
                          ))}
                        </details>
                      )}
                      <div className="wf-part-list">
                        <strong>{t('Cách theo dõi')}</strong>
                        {state.parts(node).map((p, index) => (
                          <div className="wf-part" key={p.id}>
                            <div className="wf-part-row">
                              <select
                                aria-label={t('Cách theo dõi') + ' ' + (index + 1)}
                                value={p.kind}
                                disabled={p.value > 0 || usedAsRule}
                                onChange={(e) =>
                                  patchPart(p, {
                                    kind: e.target.value as Subtask['kind'],
                                    steps:
                                      e.target.value === 'check'
                                        ? 1
                                        : e.target.value === 'choice'
                                          ? 2
                                          : 5,
                                    ...(e.target.value === 'choice' && {
                                      options: [t('Đã duyệt'), t('Cần sửa')],
                                    }),
                                    unit: undefined,
                                  })
                                }
                              >
                                <option value="check">{t('Ô tích')}</option>
                                <option value="slider">{t('Theo nấc')}</option>
                                {(node.partIds.length === 1 || p.kind === 'choice') && (
                                  <option value="choice">{t('Quyết định')}</option>
                                )}
                              </select>
                              <input
                                aria-label={t('Nội dung mục {0}', index + 1)}
                                maxLength={160}
                                {...errors.field('part-' + p.id)}
                                value={p.title}
                                placeholder={t('Nội dung mục {0}', index + 1)}
                                onChange={(e) => patchPart(p, { title: e.target.value })}
                              />
                              <button
                                type="button"
                                className="wf-icon"
                                disabled={p.value > 0 || node.partIds.length === 1}
                                aria-label={t('Xóa') + ' ' + p.title}
                                onClick={() =>
                                  update(
                                    node,
                                    { partIds: node.partIds.filter((id) => id !== p.id) },
                                    parts.filter((x) => x.id !== p.id),
                                  )
                                }
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                            {errors.hint('part-' + p.id)}
                            <div className="wf-part-detail">
                              {p.kind === 'slider' && (
                                <>
                                  <label>
                                    {t('Số nấc')}
                                    <input
                                      type="number"
                                      min={Math.max(p.value, 2)}
                                      max={10000}
                                      {...errors.field('scale-' + p.id)}
                                      value={p.steps || ''}
                                      onChange={(e) =>
                                        patchPart(p, { steps: Number(e.target.value) })
                                      }
                                    />
                                  </label>
                                  <input
                                    aria-label={t('Đơn vị')}
                                    maxLength={32}
                                    placeholder={t('Đơn vị')}
                                    value={p.unit ?? ''}
                                    onChange={(e) => patchPart(p, { unit: field(e.target.value) })}
                                  />
                                </>
                              )}
                              <input
                                aria-label={t('Tên nhóm')}
                                maxLength={80}
                                placeholder={t('Tên nhóm')}
                                value={p.group ?? ''}
                                onChange={(e) => patchPart(p, { group: field(e.target.value) })}
                              />
                            </div>
                            {p.kind === 'choice' && p.options && (
                              <div className="pt-decision">
                                {p.options.map((option, j) => (
                                  <label key={j}>
                                    {t('Lựa chọn {0}', j + 1)}
                                    <input
                                      value={option}
                                      maxLength={80}
                                      required
                                      disabled={p.value > 0}
                                      onChange={(e) =>
                                        patchPart(p, {
                                          options:
                                            j === 0
                                              ? [e.target.value, p.options![1]]
                                              : [p.options![0], e.target.value],
                                        })
                                      }
                                    />
                                  </label>
                                ))}
                                <small className="pt-hint">
                                  {t('Ở bước tiếp theo, chọn câu trả lời nào sẽ mở bước đó.')}
                                </small>
                              </div>
                            )}
                            {errors.hint('scale-' + p.id)}
                          </div>
                        ))}
                        {parts.length < 100 &&
                          !state.parts(node).some((p) => p.kind === 'choice') && (
                            <div className="wf-actions">
                              <button
                                type="button"
                                className="pt-quiet"
                                onClick={() => appendPart(node)}
                              >
                                <Plus size={14} />
                                {t('Ô tích')}
                              </button>
                              <button
                                type="button"
                                className="pt-quiet"
                                onClick={() => appendPart(node, true)}
                              >
                                <Plus size={14} />
                                {t('Thanh trượt')}
                              </button>
                            </div>
                          )}
                      </div>
                      <div className="wf-actions">
                        <button
                          type="button"
                          className="wf-icon"
                          disabled={!i}
                          aria-label={t('Đưa lên')}
                          onClick={() => move(node, lane[i - 1])}
                        >
                          <ArrowUp size={16} />
                        </button>
                        <button
                          type="button"
                          className="wf-icon"
                          disabled={i === lane.length - 1}
                          aria-label={t('Đưa xuống')}
                          onClick={() => move(node, lane[i + 1])}
                        >
                          <ArrowDown size={16} />
                        </button>
                        <button
                          type="button"
                          className="pt-quiet"
                          disabled={locked || flow.nodes.length === 1}
                          onClick={() => remove(node.id)}
                        >
                          <Trash2 size={13} />
                          {t('Xóa bước')}
                        </button>
                      </div>
                      {removing === node.id && (
                        <div className="wf-warning">
                          <p>{t('Xóa bước này và các điều kiện đang trỏ đến nó?')}</p>
                          <div className="wf-actions">
                            <button className="pt-ghost" type="button" onClick={() => remove('')}>
                              {t('Hủy')}
                            </button>
                            <button
                              className="primary-action"
                              type="button"
                              onClick={() => drop(node)}
                            >
                              {t('Xóa bước')}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )
            })}
            {parts.length < 100 && (
              <button type="button" className="pt-quiet wf-add" onClick={() => add(chain)}>
                <Plus size={15} />
                {t('Thêm bước')}
              </button>
            )}
          </div>
        )
      })}
      {parts.length < 100 && flow.chains.length < 16 && (
        <button type="button" className="pt-ghost wf-add" onClick={() => add()}>
          <GitFork size={15} />
          {t('Thêm nhánh song song')}
        </button>
      )}
      <small className="pt-hint">
        {t('Trong một nhánh, các bước chạy theo thứ tự. Các nhánh khác có thể bắt đầu cùng lúc.')}
      </small>
      {forTemplate && <Weights parts={parts} workflow={flow} onChange={(all) => patch({}, all)} />}
      {reason && (
        <p className="form-error" role="alert">
          {t.message(flowErrors[reason])}
        </p>
      )}
    </section>
  )
}
