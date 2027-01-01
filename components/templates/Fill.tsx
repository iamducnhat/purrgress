import { browserStorage } from '@/lib/browser-storage'
import { useState } from 'react'
import { Bookmark, Check, Trash2 } from 'lucide-react'
import { useLanguage } from '../Language'
import {
  presetValues,
  resolveFields,
  type Template,
  type TemplateBody,
  type Values,
} from '@/lib/templates'
import { environmentLimit, readEnvironments, saveEnvironment, type Environment } from '@/lib/hub'

export function defaults(doc: Template) {
  return Object.fromEntries(doc.fields.map((f) => [f.key, f.default ?? ''])) as Values
}

function counterLabels(body?: TemplateBody) {
  const labels = new Map<string, { title: string; unit?: string }>()
  if (!body) return labels
  if ('project' in body) {
    for (const task of body.tasks)
      for (const part of task.subtasks ?? [])
        if (part.kind === 'slider')
          labels.set(task.id + '.' + part.id, { title: task.title, unit: part.unit })
  } else {
    for (const part of body.subtasks) {
      if (part.kind !== 'slider') continue
      const node = body.workflow.nodes.find((node) => node.partIds.includes(part.id))
      labels.set(part.id, { title: node?.title || body.workflow.title, unit: part.unit })
    }
  }
  return labels
}

export function Variables({
  doc,
  inline = false,
  wholeNumber,
  preview,
  id,
  values,
  change,
}: {
  doc: Template
  inline?: boolean
  wholeNumber?: string
  preview?: TemplateBody
  id?: string
  values: Values
  change: (v: Values) => void
}) {
  const t = useLanguage()
  const [sets, setSets] = useState<Environment[]>(() => {
    try {
      return id ? readEnvironments(browserStorage(), id) : []
    } catch {
      return []
    }
  })
  const [selection, select] = useState('')
  const [saving, show] = useState(false)
  const [name, setName] = useState('')
  const [deleting, confirmDelete] = useState(false)
  const [info, notice] = useState('')
  if (!doc.fields.length) return null
  const { invalid, values: resolved } = resolveFields(doc.fields, {}, values)
  const labels = counterLabels(preview)
  function countNote(f: Template['fields'][number]) {
    if (!f.targets?.length) return null
    if (!preview) return <small>{t('Đổi cả số nấc của thanh tiến độ, từ 2 đến 10.000.')}</small>
    if (invalid.includes(f.key))
      return (
        <small className="hub-count-error" role="alert">
          {t('Nhập số nguyên từ 2 đến 10.000.')}
        </small>
      )
    return (
      <small aria-live="polite" className="hub-count-preview">
        {f.targets.map((key) => {
          const { title, unit } = labels.get(key) ?? {}
          return (
            <span key={key}>
              {title && title + ' · '}
              <b>
                0/{resolved[f.key]}
                {unit && ' ' + unit}
              </b>
            </span>
          )
        })}
      </small>
    )
  }
  const prepared = presetValues(doc.fields, values)
  const baseline = resolveFields(doc.fields, sets.find((x) => x.name === selection)?.values).values
  const changed = doc.fields.some(
    (f) => f.formula === undefined && (values[f.key] ?? '').trim() !== baseline[f.key],
  )
  const duplicate = sets.some((s) => s.name === name.trim())
  const canSave = !!name.trim() && prepared !== null && !duplicate
  function setField(key: string, value: string) {
    change({ ...values, [key]: value })
    notice('')
    confirmDelete(false)
  }
  function save(key: string, next?: Values) {
    if (!id) return
    try {
      const previous = sets.find((s) => s.name === key)?.values ?? null
      setSets(saveEnvironment(browserStorage(), id, key, next, previous))
      select(next ? key : '')
      if (!next) change(defaults(doc))
      confirmDelete(false)
      show(false)
      setName('')
      notice(next ? t('Đã lưu bộ giá trị trên máy này.') : t('Đã xóa bộ giá trị.'))
    } catch (error) {
      if (error instanceof Error && error.message === 'stale') {
        setSets(readEnvironments(browserStorage(), id))
        select('')
        show(false)
        confirmDelete(false)
        notice(t('Bộ này vừa thay đổi ở tab khác. Dữ liệu bạn nhập vẫn còn. Hãy lưu thành bộ mới.'))
        return
      }
      notice(t('Không lưu được bộ giá trị. Hãy kiểm tra dung lượng trình duyệt.'))
    }
  }
  return (
    <fieldset className="hub-vars">
      <legend className={id || inline ? 'visually-hidden' : undefined}>{t('Điền vào mẫu')}</legend>
      {sets.length > 0 && (
        <div className="hub-env">
          <select
            aria-label={t('Bộ giá trị')}
            value={selection}
            onChange={(e) => {
              const value = e.target.value
              select(value)
              show(false)
              setName('')
              confirmDelete(false)
              notice('')
              change(resolveFields(doc.fields, sets.find((x) => x.name === value)?.values).values)
            }}
          >
            <option value="">{t('Mặc định của mẫu')}</option>
            {sets.map((s) => (
              <option key={s.name} value={s.name}>
                {s.name}
              </option>
            ))}
          </select>
          {selection && (
            <button
              type="button"
              className="wf-icon"
              aria-expanded={deleting}
              onClick={() => {
                confirmDelete(!deleting)
                show(false)
                notice('')
              }}
              aria-label={deleting ? t('Hủy') : t('Xóa bộ giá trị')}
            >
              <Trash2 size={15} />
            </button>
          )}
        </div>
      )}
      {deleting && selection && (
        <div className="wf-warning">
          <strong>{selection}</strong>
          <div className="wf-actions">
            <button type="button" className="pt-ghost" onClick={() => save(selection)}>
              {t('Xóa bộ giá trị')}
            </button>
            <button type="button" className="pt-quiet" onClick={() => confirmDelete(false)}>
              {t('Hủy')}
            </button>
          </div>
        </div>
      )}
      {doc.fields
        .filter((f) => f.formula === undefined)
        .map((f) => (
          <label className="field" key={f.key}>
            <span>
              {f.label}
              {!inline && !preview && <code>{'{{' + f.key + '}}'}</code>}
            </span>
            {f.type === 'choice' ? (
              <select value={values[f.key] ?? ''} onChange={(e) => setField(f.key, e.target.value)}>
                <option value="">{t('Chọn giá trị')}</option>
                {f.options?.map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
            ) : (
              <input
                value={values[f.key] ?? ''}
                type={f.type}
                min={f.targets?.length ? 2 : f.key === wholeNumber ? 0 : undefined}
                max={f.targets?.length ? 10000 : undefined}
                step={
                  f.type === 'number'
                    ? f.targets?.length || f.key === wholeNumber
                      ? 1
                      : 'any'
                    : undefined
                }
                maxLength={300}
                placeholder={f.default ?? f.label}
                aria-invalid={invalid.includes(f.key) && (!!f.targets?.length || !!values[f.key])}
                onChange={(e) => setField(f.key, e.target.value)}
              />
            )}
            {countNote(f)}
          </label>
        ))}
      {doc.fields
        .filter((f) => f.formula !== undefined)
        .map((f) => (
          <div key={f.key} className="hub-calculated">
            <span>
              {f.label}
              {!preview && <code>{f.formula}</code>}
            </span>
            <output aria-label={f.label}>{resolved[f.key] || '—'}</output>
            {!doc.fields.some((v) => !v.formula && invalid.includes(v.key)) &&
              (f.targets?.length
                ? countNote(f)
                : invalid.includes(f.key) && (
                    <small role="alert">{t('Kiểm tra các số đã nhập và phép chia cho 0.')}</small>
                  ))}
          </div>
        ))}
      {id && !saving && !deleting && (
        <div className="wf-actions hub-env-update">
          {selection && (
            <button
              type="button"
              disabled={!prepared || !changed}
              className="pt-link"
              onClick={() => {
                if (prepared) save(selection, prepared)
              }}
            >
              {t('Cập nhật bộ giá trị')}
            </button>
          )}
          {sets.length < environmentLimit ? (
            <button
              type="button"
              className="pt-link"
              onClick={() => {
                show(true)
                notice('')
              }}
            >
              <Bookmark size={14} />
              {selection ? t('Lưu thành bộ mới') : t('Lưu bộ giá trị trên máy')}
            </button>
          ) : (
            <small>
              {t('Mẫu này đã có 20 bộ giá trị trên máy. Bạn có thể cập nhật hoặc xóa một bộ.')}
            </small>
          )}
          {changed && (
            <button
              type="button"
              className="pt-link"
              title={selection || t('Mặc định của mẫu')}
              onClick={() => {
                change(baseline)
                notice('')
              }}
            >
              {t('Khôi phục')}
            </button>
          )}
        </div>
      )}
      {id && !deleting && saving && (
        <div className="hub-env-form">
          <small>{t('Chỉ lưu trong trình duyệt này. Đừng nhập mật khẩu hoặc khóa API.')}</small>
          <small>{t('Ô để trống sẽ dùng mặc định của mẫu khi mở lại.')}</small>
          <div className="hub-env">
            <input
              aria-label={t('Tên bộ giá trị')}
              placeholder={t('Tên bộ giá trị')}
              maxLength={60}
              aria-invalid={duplicate}
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
                e.preventDefault()
                if (canSave && prepared) save(name.trim(), prepared)
              }}
            />
            <button
              type="button"
              disabled={!canSave}
              className="pt-ghost"
              onClick={() => {
                if (canSave && prepared) save(name.trim(), prepared)
              }}
            >
              <Check size={15} />
              {t('Lưu')}
            </button>
            <button type="button" className="pt-quiet" onClick={() => show(false)}>
              {t('Hủy')}
            </button>
          </div>
          {duplicate ? (
            <small role="status">{t('Tên này đã có. Chọn tên khác để lưu thành bộ mới.')}</small>
          ) : !prepared ? (
            <small role="status">{t('Nhập ít nhất một giá trị và kiểm tra các ô đã điền.')}</small>
          ) : null}
        </div>
      )}
      {!!info && <small role="status">{info}</small>}
    </fieldset>
  )
}
