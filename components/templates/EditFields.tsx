import { expression } from '@/lib/formula'
import { resolveFields } from '@/lib/templates'
import { PageTurn } from '../board/PageTurn'
import { usePhoneBoard } from '../board/usePhoneBoard'
import { readingPages, atAnchor } from '@/lib/reading-pages'
import FocusPanel from '../board/FocusPanel'
import { useState, useRef, useLayoutEffect } from 'react'
import { CircleHelp, Undo2, ChevronDown, Replace, SlidersHorizontal } from 'lucide-react'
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
  const [anchor, move] = useState(0)
  const phone = usePhoneBoard()
  // Freeze the matches, not their values. Replacing a word must not remove
  // the active textarea or shift a different task under the cursor.
  const [result, filter] = useState<Set<string>>()
  const body = templateBody(doc)
  const all = textSlots(body)
  const slots = result ? all.filter((item) => result.has(item.path)) : all
  function find(text: string) {
    search(text)
    const term = text.trim().toLocaleLowerCase()
    filter(
      term
        ? new Set(
            all.filter((item) => item.text.toLocaleLowerCase().includes(term)).map((x) => x.path),
          )
        : undefined,
    )
    move(0)
  }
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
    const levels: string[] = []
    for (const k of parts) {
      if (Object.hasOwn(groups, k)) levels.push(t.message(groups[k]))
      else if (Object.hasOwn(labels, k)) levels.push(t.message(labels[k]))
      else if (levels.length && /^\d+$/.test(k)) levels[levels.length - 1] += ' ' + (Number(k) + 1)
    }
    return levels.join(' · ')
  }
  const pages = readingPages(slots, phone ? 86 : 173, (x) => label(x.path).length, phone ? 4 : 6)
  const page = atAnchor(pages, anchor)
  return (
    <details className="hub-fold">
      <summary>
        {t('Chỉnh nội dung dự án')} <ChevronDown size={16} />
      </summary>
      <label className="field">
        <span>{t('Tìm nội dung')}</span>
        <input type="search" value={q} onChange={(e) => find(e.target.value)} />
      </label>
      <PageTurn pages={pages} index={page} total={slots.length} move={move} />
      {!slots.length && <small role="status">{t('Không tìm thấy cụm từ này.')}</small>}
      {pages[page]?.rows.map((slot) => (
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
            <code>+ - * / · ceil · floor · round · abs · min · max</code>
          </small>
          {error ? (
            <small className="form-error">
              {t('Kiểm tra các biến số, phép tính và tham chiếu vòng.')}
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
  const [active, selectField] = useState(doc.fields[0]?.key ?? '')
  const [replaced, restore] = useState<{
    prev: Template
    next: Template
    match: string
    key: string
  }>()
  const [help, explain] = useState(false)
  const [formula, compute] = useState(false)
  const label = useRef<HTMLInputElement>(null)
  const nextFocus = useRef(false)
  const [start, move] = useState(0)
  const current = doc.fields.find((x) => x.key === active)
  const close = () => {
    explain(false)
    compute(false)
  }
  useLayoutEffect(() => {
    if (nextFocus.current && label.current) {
      nextFocus.current = false
      label.current.focus()
      label.current.select()
    }
  }, [doc])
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
    restore({ prev: doc, next, match, key })
    nextFocus.current = true
    selectField(key)
    move(0)
    change(next)
    choose('')
    find('')
    select('')
  }
  function edit(i: number, next: Field) {
    change({ ...doc, fields: doc.fields.map((f, index) => (i === index ? next : f)) })
  }
  const controlsPages = readingPages(current?.targets ?? [], 2, () => 1)
  const at = atAnchor(controlsPages, start)
  const issue = blocked
    ? t('Tên này đã dùng cho giá trị khác.')
    : key && !validKey(key)
      ? t('Dùng a–z, 0–9, _ . - và bắt đầu bằng chữ cái.')
      : match && count === 0
        ? t('Không tìm thấy cụm từ này.')
        : ''
  return (
    <div className="hub-author-fields">
      <div className="hub-var-select">
        {!!doc.fields.length && (
          <select
            aria-label={t('Biến')}
            value={current?.key ?? ''}
            onChange={(e) => {
              selectField(e.target.value)
              move(0)
            }}
          >
            <option value="">{t('Biến mới')}</option>
            {doc.fields.map((f) => (
              <option key={f.key} value={f.key} data-user-content>
                {'{{' + f.key + '}}'}
              </option>
            ))}
          </select>
        )}
        {current && (
          <button type="button" className="pt-link" onClick={() => selectField('')}>
            {t('Biến mới')}
          </button>
        )}
        <button
          type="button"
          className="pt-ghost"
          aria-label={t('Cách dùng biến')}
          title={t('Cách dùng biến')}
          aria-haspopup="dialog"
          onClick={() => explain(true)}
        >
          <CircleHelp size={17} />
        </button>
      </div>
      {!current && (
        <>
          {!issue && !match && !key && <p>{t('Thay tên ở mọi chỗ chỉ với một lần điền.')}</p>}
          <div className="hub-edit-pair">
            <label className="field">
              <span>{t('Cụm từ trong nội dung')}</span>
              <input value={match} onChange={(e) => find(e.target.value)} placeholder={t('Lan')} />
            </label>
            <label className="field">
              <span>{t('Tên biến')}</span>
              <input
                value={key}
                maxLength={48}
                onChange={(e) => choose(e.target.value)}
                placeholder="name"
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
          {issue && <small role="status">{issue}</small>}
          <div className="wf-actions">
            <button
              type="button"
              className="pt-ghost"
              disabled={blocked || (!count && !slider) || !validKey(key) || (!!match && !count)}
              onClick={insert}
            >
              <Replace size={15} />
              {t('Tạo biến')}
            </button>
            {!!match && !issue && <small role="status">{t('{0} trường khớp', count)}</small>}
          </div>
        </>
      )}
      {current &&
        doc.fields.map(
          (f, i) =>
            current === f && (
              <div className="hub-field-config" key={f.key}>
                <div className="hub-edit-pair">
                  <label className="field">
                    <span>{t('Câu hỏi khi dùng mẫu')}</span>
                    <input
                      ref={label}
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
                {f.type === 'number' && (
                  <button
                    className="pt-link"
                    type="button"
                    onClick={() => compute(true)}
                    aria-haspopup="dialog"
                  >
                    {t('Công thức')}
                    {f.formula !== undefined && <code data-user-content>{f.formula || '…'}</code>}
                  </button>
                )}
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
                {!!f.targets?.length && (
                  <PageTurn pages={controlsPages} index={at} total={f.targets.length} move={move} />
                )}
                {controlsPages[at]?.rows.map((k) => (
                  <div key={k} className="hub-bind">
                    <SlidersHorizontal size={16} aria-hidden="true" />
                    <div data-user-content>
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
            ),
        )}
      {replaced && replaced.next === doc && current?.key === replaced.key && (
        <button
          type="button"
          className="pt-link"
          onClick={() => {
            change(replaced.prev)
            find(replaced.match)
            choose(replaced.key)
            selectField('')
            restore(undefined)
          }}
        >
          <Undo2 size={16} />
          {t('Hoàn tác')}
        </button>
      )}
      {formula && current && (
        <FocusPanel title={t('Công thức')} back={close} close={close}>
          <div className="hub hub-sheet-body">
            <Formula field={current} doc={doc} change={change} />
          </div>
        </FocusPanel>
      )}
      {help && (
        <FocusPanel title={t('Cách dùng biến')} back={close} close={close}>
          <div className="pc-sheet-inset">
            <p>
              {t(
                'Thay “{0}” bằng {1}. Người dùng điền tên một lần cho mọi chỗ có {1}.',
                t('Lan'),
                '{{name}}',
              )}
            </p>
            <p>
              {t('Ngày tự điền')} <code>{'{{today}} · {{start}} · {{end}}'}</code>
            </p>
          </div>
        </FocusPanel>
      )}
    </div>
  )
}
