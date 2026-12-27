import { expression } from '@/lib/formula'
import { resolveFields } from '@/lib/templates'
import { useState } from 'react'
import { Braces, ChevronDown, Replace, SlidersHorizontal } from 'lucide-react'
import { useLanguage } from '../Language'
import {
  controls,
  inferFields,
  mapWords,
  templateBody,
  replaceBody,
  textSlots,
  validKey,
  type Field,
  type Template,
  type TemplateBody,
} from '@/lib/templates'

export function updateBody(doc: Template, next: TemplateBody) {
  const bars = controls(next)
  const fields = doc.fields.map((f) =>
    f.targets ? { ...f, targets: f.targets.filter((id) => bars.has(id)) } : f,
  )
  return { ...replaceBody(doc, next), fields: inferFields(next, fields) }
}
export function Slots({ doc, change }: { doc: Template; change: (d: Template) => void }) {
  const t = useLanguage()
  const [q, search] = useState('')
  const [limit, more] = useState(24)
  const body = templateBody(doc)
  const slots = textSlots(body).filter((item) =>
    item.text.toLocaleLowerCase().includes(q.toLocaleLowerCase().trim()),
  )
  const labels: Record<string, string> = {
    name: 'Tên',
    title: 'Tiêu đề',
    label: 'Nhãn',
    objective: 'Mục tiêu',
    description: 'Mô tả',
    successCriteria: 'Tiêu chí hoàn thành',
    definitionOfDone: 'Tiêu chí hoàn thành',
    input: 'Đầu vào',
    output: 'Đầu ra',
    role: 'Vai trò',
    criteria: 'Tiêu chí hoàn thành',
    group: 'Nhóm',
    unit: 'Đơn vị',
    instructions: 'Hướng dẫn',
    details: 'Chi tiết',
  }
  const groups: Record<string, string> = {
    tasks: 'Công việc',
    people: 'Thành viên',
    goals: 'Mục tiêu',
    project: 'Dự án',
    periods: 'Kỳ',
    milestones: 'Mốc bàn giao',
    subtasks: 'Việc con',
    inputs: 'Đầu vào',
    outputs: 'Đầu ra',
    nodes: 'Bước',
    chains: 'Nhánh',
  }
  function label(path: string) {
    const parts = path.slice(1).split('/')
    return parts
      .flatMap((k) =>
        k in groups
          ? [t.message(groups[k])]
          : k in labels
            ? [t.message(labels[k])]
            : /^\d+$/.test(k)
              ? [String(Number(k) + 1)]
              : [],
      )
      .join(' ')
  }
  return (
    <details className="hub-fold">
      <summary>
        {t('Chỉnh nội dung dự án')} <ChevronDown size={16} />
      </summary>
      <label className="field">
        <span>{t('Tìm nội dung')}</span>
        <input type="search" value={q} onChange={(e) => search(e.target.value)} />
      </label>
      {slots.slice(0, limit).map((slot) => (
        <label className="field" key={slot.path}>
          <span>{label(slot.path)}</span>
          <textarea
            rows={Math.min(5, 1 + Math.floor(slot.text.length / 65))}
            value={slot.text}
            onChange={(e) =>
              change(
                updateBody(
                  doc,
                  mapWords(body, (s, p) => (p === slot.path ? e.target.value : s)),
                ),
              )
            }
          />
        </label>
      ))}
      {slots.length > limit && (
        <button type="button" className="pt-ghost" onClick={() => more(limit + 36)}>
          {t('Xem thêm')}
        </button>
      )}
    </details>
  )
}
function Formula({
  field,
  doc,
  change,
}: {
  field: Field
  doc: Template
  change: (next: Template) => void
}) {
  const t = useLanguage()
  const source = field.formula
  let missing: string[] = []
  let error = false
  if (source)
    try {
      const parsed = expression(source)
      const names = new Map(doc.fields.map((f) => [f.key, f]))
      const unknown = [...parsed.refs].filter((k) => !names.has(k))
      error =
        parsed.refs.has(field.key) ||
        [...parsed.refs].some(
          (k) => !validKey(k) || (names.has(k) && names.get(k)?.type !== 'number'),
        )
      if (!error) missing = unknown
    } catch {
      error = true
    }
  function patch(value: string | undefined, cleanup = false) {
    const f = { ...field }
    if (value === undefined) delete f.formula
    else {
      delete f.default
      f.formula = value
    }
    const fields = doc.fields.map((original) => (original === field ? f : original))
    change({ ...doc, fields: cleanup ? inferFields(templateBody(doc), fields) : fields })
  }
  const output = source && resolveFields(doc.fields).values[field.key]
  return (
    <div className="hub-formula">
      <label className="hub-consent">
        <input
          type="checkbox"
          checked={source !== undefined}
          onChange={(e) => patch(e.target.checked ? '' : undefined, !e.target.checked)}
        />
        {t('Tính bằng công thức')}
      </label>
      {source !== undefined && (
        <>
          <label className="field">
            <span>{t('Công thức')}</span>
            <input
              type="text"
              maxLength={240}
              spellCheck={false}
              value={source}
              placeholder="ceil(chapters / days)"
              aria-invalid={error}
              onChange={(e) => patch(e.target.value)}
            />
          </label>
          <small>
            {t('Ví dụ, ceil(chapters / days) chia số chương cho số ngày rồi làm tròn lên.')}
          </small>
          <small>
            <code>+ − * / · ceil · floor · round · abs · min · max</code>
          </small>
          {error ? (
            <small className="form-error">
              {t('Chỉ dùng biến kiểu số. Kiểm tra phép tính và các biến tham chiếu lẫn nhau.')}
            </small>
          ) : missing.length ? (
            <button type="button" className="pt-quiet" onClick={() => patch(source, true)}>
              {t('Thêm biến số {0}', missing.join(', '))}
            </button>
          ) : output ? (
            <output>
              {t('Kết quả với giá trị mặc định')}
              {' · '}
              {output}
            </output>
          ) : null}
        </>
      )}
    </div>
  )
}

export function EditFields({ doc, change }: { doc: Template; change: (d: Template) => void }) {
  const t = useLanguage()
  const [match, find] = useState('')
  const [key, choose] = useState('')
  const [slider, select] = useState('')
  const body = templateBody(doc)
  const bars = controls(body)
  const tasks = new Map('project' in body ? body.tasks.map((task) => [task.id, task.title]) : [])
  const owner = (id: string) => tasks.get(id.split('.')[0])
  const blocked = !!slider && doc.fields.some((f) => f.key === key && f.type !== 'number')
  const used = doc.fields.flatMap((f) => f.targets ?? [])
  const unused = [...bars.keys()].filter((k) => !used.includes(k))
  const token = '{{' + key + '}}'
  const replace = (s: string) =>
    s
      .split(/(\{\{[^{}]*\}\})/g)
      .map((part) => (part.startsWith('{{') ? part : part.replaceAll(match, () => token)))
      .join('')
  const count = match.trim()
    ? textSlots(body).filter(({ text }) => replace(text) !== text).length
    : 0
  function insert() {
    if (!validKey(key) || blocked) return
    const next = updateBody(doc, match ? mapWords(body, replace) : body)
    if (slider && unused.includes(slider)) {
      const field = doc.fields.find((f) => f.key === key)
      const initial = field ? field.default : String(bars.get(slider)!.steps)
      const updated: Field = {
        key,
        label: field?.label ?? key,
        type: 'number',
        targets: [...(field?.targets ?? []), slider],
        ...(field?.formula !== undefined
          ? { formula: field.formula }
          : initial
            ? { default: initial }
            : {}),
      }
      next.fields = [...next.fields.filter((f) => f.key !== key), updated]
    }
    change(next)
    choose('')
    find('')
    select('')
  }
  function edit(i: number, next: Field) {
    change({ ...doc, fields: doc.fields.map((f, index) => (i === index ? next : f)) })
  }
  return (
    <div className="hub-author-fields">
      <h2>
        <Braces size={18} />
        {t('Biến của mẫu')}
      </h2>
      <p>{t('Thay một cụm từ bằng biến. Người dùng điền một lần, mọi chỗ có biến sẽ đổi theo.')}</p>
      <div className="hub-edit-pair">
        <label className="field">
          <span>{t('Cụm từ trong nội dung')}</span>
          <input
            value={match}
            onChange={(e) => find(e.target.value)}
            placeholder={t('Tên khách hàng')}
          />
        </label>
        <label className="field">
          <span>{t('Tên biến')}</span>
          <input
            value={key}
            maxLength={48}
            onChange={(e) => choose(e.target.value)}
            placeholder="client"
          />
        </label>
      </div>
      {!!unused.length && (
        <label className="field">
          <span>{t('Số nấc theo biến')}</span>
          <select value={slider} onChange={(e) => select(e.target.value)}>
            <option value="">{t('Giữ nguyên số nấc')}</option>
            {unused.map((k) => (
              <option key={k} value={k}>
                {owner(k) ? owner(k) + ' · ' : ''}
                {bars.get(k)!.title} · {bars.get(k)!.steps}
              </option>
            ))}
          </select>
        </label>
      )}
      {blocked && (
        <small role="status">
          {t('Biến này chưa phải kiểu số. Đổi loại giá trị hoặc dùng tên khác.')}
        </small>
      )}
      {key && !validKey(key) && (
        <small>
          {t('Bắt đầu bằng chữ cái a–z. Có thể dùng thêm số, dấu chấm, gạch nối hoặc gạch dưới.')}
        </small>
      )}
      <div className="wf-actions">
        <button
          type="button"
          className="pt-ghost"
          disabled={blocked || (!count && !slider) || !validKey(key) || (!!match && !count)}
          onClick={insert}
        >
          <Replace size={15} />
          {key ? t('Dùng {0}', token) : t('Tạo biến')}
        </button>
        {!!match && <small>{t('{0} trường khớp', count)}</small>}
      </div>
      <small>
        {t('Ngày tự điền')} <code>{'{{today}} · {{start}} · {{end}}'}</code>
      </small>
      {doc.fields.map((f, i) => (
        <div className="hub-field-config" key={f.key}>
          <code>{'{{' + f.key + '}}'}</code>
          <div className="hub-edit-pair">
            <label className="field">
              <span>{t('Câu hỏi khi dùng mẫu')}</span>
              <input
                value={f.label}
                maxLength={110}
                onChange={(e) => edit(i, { ...f, label: e.target.value })}
              />
            </label>
            <label className="field">
              <span>{t('Loại giá trị')}</span>
              <select
                value={f.type}
                disabled={!!f.targets?.length}
                onChange={(e) => {
                  const type = e.target.value as Field['type']
                  edit(i, {
                    key: f.key,
                    label: f.label,
                    type,
                    ...(type === 'choice' ? { options: [] } : {}),
                  })
                }}
              >
                <option value="text">{t('Văn bản')}</option>
                <option value="number">{t('Số')}</option>
                <option value="date">{t('Ngày')}</option>
                <option value="choice">{t('Chọn từ danh sách')}</option>
              </select>
            </label>
          </div>
          {f.type === 'choice' && (
            <label className="field">
              <span>{t('Mỗi dòng một lựa chọn')}</span>
              <textarea
                rows={3}
                value={f.options?.join('\n') ?? ''}
                onChange={(e) => edit(i, { ...f, options: e.target.value.split('\n') })}
              />
            </label>
          )}
          {f.type === 'number' && <Formula field={f} doc={doc} change={change} />}
          {f.formula === undefined && (
            <label className="field">
              <span>{t('Giá trị mặc định (được chia sẻ)')}</span>
              <input
                type={f.type === 'choice' ? 'text' : f.type}
                value={f.default ?? ''}
                maxLength={300}
                onChange={(e) => {
                  const next = { ...f }
                  if (!e.target.value) delete next.default
                  else next.default = e.target.value
                  edit(i, next)
                }}
              />
            </label>
          )}
          {f.targets?.map((k) => (
            <div key={k} className="hub-bind">
              <SlidersHorizontal size={16} aria-hidden="true" />
              <div>
                {bars.get(k)?.title}
                {owner(k) && <small>{owner(k)}</small>}
              </div>
              <button
                type="button"
                aria-label={[t('Bỏ liên kết'), owner(k), bars.get(k)?.title]
                  .filter(Boolean)
                  .join(' · ')}
                className="pt-link"
                onClick={() => {
                  const next = { ...f, targets: f.targets!.filter((id) => id !== k) }
                  change({
                    ...doc,
                    fields: inferFields(
                      body,
                      doc.fields.map((x) => (x === f ? next : x)),
                    ),
                  })
                }}
              >
                {t('Bỏ liên kết')}
              </button>
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}
