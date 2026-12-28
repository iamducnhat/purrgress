import { useLanguage } from '@/components/Language'
import { useId, useState, useEffect, useRef } from 'react'
import {
  ArrowDown,
  ArrowUp,
  CheckSquare,
  ChevronDown,
  Plus,
  Pencil,
  ListChecks,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react'
import { counter, validCount, type CountHint } from '@/lib/task-presets'
import type { Subtask } from '@/lib/types'

type Mode = 'simple' | 'linear' | 'list' | 'mixed'
const modes = [
  { id: 'simple', label: 'Một việc' },
  { id: 'linear', label: 'Theo nấc' },
  { id: 'list', label: 'Danh sách' },
  { id: 'mixed', label: 'Kết hợp' },
] as const

function ModeIcon({ mode }: { mode: Mode }) {
  return (
    <svg
      aria-hidden="true"
      width="36"
      height="20"
      viewBox="0 0 36 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.55"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {mode === 'simple' ? (
        <>
          <circle cx="18" cy="10" r="8" opacity=".65" />
          <path d="m14 10 3 3 5-6" />
        </>
      ) : mode === 'linear' ? (
        <>
          <path d="M2 10h7m3 0h5" strokeWidth="4" />
          <path d="M22 10h4m4 0h4" opacity=".4" strokeWidth="4" />
          <path d="M18 5v10" strokeWidth="3" />
        </>
      ) : (
        <>
          <rect x="3" y="2" width="6" height="6" rx="1.5" opacity=".75" />
          <path d="m4.5 4.5 1.5 1.5 4-4M14 5h17" />
          {mode === 'mixed' ? (
            <>
              <path d="M4 15h12" strokeWidth="3" />
              <path d="M20 15h11" opacity=".45" strokeWidth="3" />
              <path d="M16 12v6" strokeWidth="2.8" />
            </>
          ) : (
            <path opacity=".7" d="M14 15h12M3 12h6v6H3z" />
          )}
        </>
      )}
    </svg>
  )
}

function CounterPreview({ part }: { part: Subtask }) {
  const tr = useLanguage()
  const { steps, value } = part
  const unit = part.unit?.trim()
  if (!Number.isInteger(steps) || steps < 2 || steps > 10000) {
    return (
      <div role="status" className="pt-hint">
        {tr('Chọn từ 2 đến 10.000 nấc. Tổng số nấc cần bằng hoặc lớn hơn số đã làm.')}
      </div>
    )
  }
  if (!validCount(part))
    return (
      <p role="alert" className="pt-hint">
        {tr('Nhập số nguyên từ 0 đến {0}.', steps)}
      </p>
    )
  return (
    <div className="pg-counter-read">
      <div>
        <strong>
          {value}/{steps}
          {unit && ' ' + unit}
        </strong>
        {unit && (
          <span>{value === steps ? tr('Đã xong') : tr('Còn {0} {1}', steps - value, unit)}</span>
        )}
      </div>
      <div className="pg-counter-scale" aria-hidden="true">
        {steps <= 20 ? (
          Array.from({ length: steps }, (_, n) => (
            <span key={n} data-done={n < value || undefined} />
          ))
        ) : (
          <span>
            <i style={{ width: (100 * value) / steps + '%' }} />
          </span>
        )}
      </div>
    </div>
  )
}

function PartSummary({ part, grouping }: { part: Subtask; grouping: boolean }) {
  const tr = useLanguage()
  const bits = [
    part.kind === 'choice'
      ? (part.options?.[part.value - 1] ?? tr('Quyết định'))
      : part.kind === 'slider'
        ? part.value + '/' + (part.steps || '…') + ' ' + (part.unit?.trim() || tr('nấc'))
        : part.value
          ? tr('Đã xong')
          : '',
    grouping ? part.group?.trim() || tr('Chọn nhóm') : '',
  ]
  return <span>{bits.filter(Boolean).join(' · ')}</span>
}
function newPart(kind: Subtask['kind'], group?: string): Subtask {
  return {
    id: 'p-' + crypto.randomUUID(),
    title: '',
    kind,
    steps: kind === 'check' ? 1 : 10,
    value: 0,
    ...(group ? { group } : {}),
  }
}
function modeFor(parts: Subtask[]): Mode {
  if (!parts.length) return 'simple'
  if (parts.every((p) => p.kind === 'check')) return 'list'
  return parts.length === 1 && parts[0].kind === 'slider' ? 'linear' : 'mixed'
}
type Props = {
  focused?: boolean
  recordFirst?: boolean
  paused?: boolean
  hint?: CountHint
  title?: string
  items: Subtask[]
  update: (parts: Subtask[]) => void
  onWarning: (on: boolean) => void
}
export default function TrackingEditor({
  items,
  update,
  onWarning,
  hint,
  title,
  focused,
  recordFirst,
  paused,
}: Props) {
  const tr = useLanguage()
  const [mode, setMode] = useState(() => modeFor(items))
  const [customize, setCustomize] = useState(false)
  const [grouping, setGrouping] = useState(() => items.some((x) => !!x.group))
  const [existing] = useState(() => new Set(items.map((p) => p.id)))
  const [startedGrouped] = useState(grouping)
  const [naming, setNaming] = useState<string>()
  const nameField = useRef<HTMLTextAreaElement>(null)
  const one =
    focused && !grouping && mode === 'linear' && items.length === 1 && items[0].kind === 'slider'
  const first = recordFirst && one ? items[0] : undefined
  const sharedTitle = one && !!title && title === items[0].title && naming !== items[0].id
  useEffect(() => {
    if (naming) nameField.current?.focus()
  }, [naming])
  const listId = useId()
  const [warning, setWarning] = useState<{ mode: Mode; next: Subtask[] } | null>(null)
  const warningChoice = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (warning) warningChoice.current?.focus()
  }, [warning])
  function changeWarning(next: typeof warning) {
    onWarning(!!next)
    setWarning(next)
  }
  function apply(next: Subtask[], choice: Mode = mode) {
    changeWarning(null)
    setMode(next.length ? choice : 'simple')
    update(next)
  }
  function requestChange(next: Subtask[], choice: Mode) {
    if (items.some((p) => !next.includes(p) && (p.title.trim() || p.value || p.group || p.unit)))
      changeWarning({ mode: choice, next })
    else apply(next, choice)
  }
  const suggest = () => (hint && title ? counter(title, hint) : newPart('slider'))
  function choose(choice: Mode) {
    if (mode === choice) {
      changeWarning(null)
      return
    }
    const checks = items.filter((p) => p.kind === 'check')
    const slider = items.find((p) => p.kind === 'slider')
    switch (choice) {
      case 'simple':
        return requestChange([], choice)
      case 'linear':
        return requestChange([slider ?? suggest()], choice)
      case 'list':
        return requestChange(checks.length ? checks : [newPart('check')], choice)
      case 'mixed':
        return apply(items.length ? items : [newPart('check'), suggest()], choice)
    }
  }
  function patch(i: number, change: Partial<Subtask>) {
    apply(items.map((x, n) => (i === n ? { ...x, ...change } : x)))
  }
  function move(i: number, offset: number) {
    const next = items.slice()
    next.splice(i + offset, 0, ...next.splice(i, 1))
    apply(next)
  }
  const groups = Array.from(
    new Set(items.map((x) => x.group?.trim()).filter((s): s is string => !!s)),
  )
  function add(kind: Subtask['kind'], group = items.at(-1)?.group) {
    apply([...items, newPart(kind, group)])
  }
  function addGroup() {
    let i = groups.length + 1
    while (groups.includes(tr('Nhóm {0}', i))) i++
    setGrouping(true)
    add('check', tr('Nhóm {0}', i))
  }
  const options = (part: Subtask, i: number) => (
    <div className="pt-build-options">
      {part.kind === 'slider' && (
        <>
          <label className="field">
            <span>{one ? tr('Tổng số') : tr('Số nấc')}</span>
            <input
              type="number"
              inputMode="numeric"
              required
              aria-label={one ? tr('Tổng số') : tr('Số nấc · việc con {0}', i + 1)}
              min={Math.max(2, part.value)}
              max={10000}
              step={1}
              value={part.steps || ''}
              onChange={(e) => patch(i, { steps: Number(e.currentTarget.value) })}
            />
          </label>
          <label className="field">
            <span>{tr('Đơn vị')}</span>
            <input
              maxLength={32}
              placeholder={tr('chương')}
              aria-label={one ? tr('Đơn vị') : tr('Đơn vị · việc con {0}', i + 1)}
              value={part.unit ?? ''}
              onChange={(e) => patch(i, { unit: e.target.value })}
            />
          </label>
        </>
      )}
      {grouping && (
        <label className="field pt-group-field">
          <span>{tr('Nhóm')}</span>
          <input
            maxLength={80}
            list={listId}
            placeholder={tr('Chọn hoặc đặt tên')}
            aria-label={tr('Nhóm · việc con {0}', i + 1)}
            value={part.group ?? ''}
            onChange={(e) => patch(i, { group: e.target.value })}
          />
        </label>
      )}
    </div>
  )
  const heading = (
    <>
      <h4>
        {focused && title ? title : tr('Cách theo dõi')}
        {items.length > 1 && (
          <small>
            {' '}
            {tr('{0} việc con', items.length)}
            {groups.length ? ' ' + tr('· {0} nhóm', groups.length) : ''}
          </small>
        )}
      </h4>
      {first && (
        <label className="pg-record-first field">
          <span>{tr('Đã làm')}</span>
          <input
            type="number"
            inputMode="numeric"
            min={0}
            max={first.steps}
            step={1}
            placeholder="0"
            aria-label={tr('Đã làm')}
            aria-invalid={!validCount(first)}
            value={first.value || ''}
            onChange={(event) => patch(0, { value: Number(event.currentTarget.value) })}
          />
          <span>/ {first.steps} {first.unit}</span>
        </label>
      )}
    </>
  )
  if (first && !customize)
    return (
      <section className="pt-build" inert={paused} aria-label={tr('Cách theo dõi')}>
        {heading}
        <CounterPreview part={first} />
        <button className="pt-quiet pg-change-tracking" type="button" onClick={() => setCustomize(true)}>
          <Pencil size={15} /> {tr('Đổi cách theo dõi')}
        </button>
      </section>
    )
  return (
    <section className="pt-build" inert={paused} aria-label={tr('Cách theo dõi')}>
      {heading}
      <div
        className="pt-mode-buttons pt-segments"
        role="group"
        aria-label={tr('Chọn cách theo dõi')}
      >
        {modes.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            disabled={!!warning}
            aria-pressed={mode === id}
            onClick={() => choose(id)}
          >
            <ModeIcon mode={id} />
            {tr.message(label)}
          </button>
        ))}
      </div>
      {!items.length && hint && (
        <button className="pg-auto-count" type="button" onClick={() => choose('linear')}>
          <SlidersHorizontal size={16} />
          <span>{tr('Theo dõi {0} {1}', hint.steps, hint.unit)}</span>
          <strong>0/{hint.steps}</strong>
        </button>
      )}
      {!!items.length && !one && (
        <p className="pt-build-guide">
          {mode === 'linear'
            ? hint
              ? tr('Bạn có thể sửa số nấc và đơn vị bên dưới.')
              : tr('Đọc một cuốn sách 12 chương? Đặt 12 nấc, mỗi nấc một chương.')
            : mode === 'list'
              ? tr('Đánh dấu từng việc con khi làm xong. Xong hết thì việc chính cũng hoàn thành.')
              : tr('Theo dõi từng phần bằng ô tích hoặc thanh trượt.')}
        </p>
      )}
      {warning && (
        <div className="pt-build-warning" role="alert">
          <p>
            {' '}
            {tr(
              'Thay đổi này sẽ bỏ {0} việc con cùng tiến độ đã ghi. Bạn muốn tiếp tục?',
              items.filter((p) => !warning.next.includes(p)).length,
            )}{' '}
          </p>
          <div>
            <button
              type="button"
              className="pt-quiet"
              ref={warningChoice}
              onClick={() => changeWarning(null)}
            >
              {tr('Giữ lại')}
            </button>
            <button
              type="button"
              className="pt-quiet pt-remove"
              onClick={() => apply(warning.next, warning.mode)}
            >
              {tr('Bỏ việc con')}
            </button>
          </div>
        </div>
      )}
      <div className="pt-build-list" inert={!!warning}>
        {items.map((part, i) => (
          <div key={part.id} className="pt-build-item">
            {one && <CounterPreview part={part} />}
            {!sharedTitle && (
              <div className="pt-build-line">
                {part.kind === 'check' ? (
                  <CheckSquare size={17} aria-label={tr('Ô tích')} />
                ) : part.kind === 'choice' ? (
                  <ListChecks size={17} aria-label={tr('Quyết định')} />
                ) : (
                  <SlidersHorizontal size={17} aria-label={tr('Thanh trượt')} />
                )}
                <label className="field">
                  <textarea
                    ref={one ? nameField : undefined}
                    rows={1}
                    required
                    maxLength={160}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                        e.preventDefault()
                        e.currentTarget.blur()
                      }
                    }}
                    aria-label={tr('Tên việc con {0}', i + 1)}
                    placeholder={part.kind === 'check' ? tr('Việc cần làm') : tr('Đọc bản thảo')}
                    value={part.title}
                    onChange={(e) => patch(i, { title: e.target.value.replace(/[\n\r]+/g, ' ') })}
                  />
                </label>
                <div>
                  {items.length > 1 && (
                    <>
                      <button
                        type="button"
                        className="pt-ghost"
                        disabled={i === 0}
                        aria-label={tr('Đưa việc con {0} lên', i + 1)}
                        onClick={() => move(i, -1)}
                      >
                        <ArrowUp size={15} />
                      </button>
                      <button
                        type="button"
                        className="pt-ghost"
                        disabled={i === items.length - 1}
                        aria-label={tr('Đưa việc con {0} xuống', i + 1)}
                        onClick={() => move(i, 1)}
                      >
                        <ArrowDown size={15} />
                      </button>
                    </>
                  )}
                  {mode !== 'linear' && (
                    <button
                      type="button"
                      className="pt-ghost pt-remove"
                      aria-label={tr('Xóa việc con {0}', i + 1)}
                      onClick={() =>
                        requestChange(
                          items.filter((x) => x !== part),
                          mode,
                        )
                      }
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>
              </div>
            )}
            {one ? (
              <>
                {options(part, i)}
                {sharedTitle && (
                  <button
                    type="button"
                    className="pt-quiet pg-name-part"
                    onClick={() => setNaming(part.id)}
                  >
                    <Pencil size={14} />
                    {tr('Đặt tên riêng cho phần này')}
                  </button>
                )}
              </>
            ) : (
              (grouping || part.kind !== 'check' || !!part.value) &&
              (grouping || part.kind === 'slider' ? (
                <details
                  className="pt-part-config"
                  open={
                    mode === 'linear' ||
                    !existing.has(part.id) ||
                    (grouping && !startedGrouped) ||
                    undefined
                  }
                >
                  <summary>
                    <span className="visually-hidden">{tr('Tùy chọn việc con {0}', i + 1)} </span>
                    <PartSummary part={part} grouping={grouping} />
                    <ChevronDown size={14} />
                  </summary>
                  {options(part, i)}
                </details>
              ) : (
                <small className="pt-child-finished">
                  <PartSummary part={part} grouping={false} />
                </small>
              ))
            )}
          </div>
        ))}
        {grouping && (
          <datalist id={listId}>
            {groups.map((g) => (
              <option key={g} value={g} />
            ))}
          </datalist>
        )}
        {(mode === 'list' || mode === 'mixed') && (
          <div className="pt-build-add">
            {items.length < 100 ? (
              <>
                <button type="button" className="pt-quiet" onClick={() => add('check')}>
                  <Plus size={14} />
                  {tr('Thêm ô tích')}
                </button>
                {mode === 'mixed' && (
                  <button type="button" className="pt-quiet" onClick={() => add('slider')}>
                    <Plus size={14} />
                    {tr('Thêm thanh trượt')}
                  </button>
                )}
                {grouping ? (
                  <button type="button" className="pt-quiet" onClick={addGroup}>
                    <Plus size={14} />
                    {tr('Thêm nhóm')}
                  </button>
                ) : null}
              </>
            ) : (
              <span>{tr('Tối đa 100 việc con.')}</span>
            )}
            {!grouping && (
              <button type="button" className="pt-quiet" onClick={() => setGrouping(true)}>
                {tr('Chia nhóm')}
              </button>
            )}
          </div>
        )}
        {grouping && !!items.length && (
          <p className="pt-build-guide">
            {tr('Đặt cùng tên nhóm để các việc nằm cạnh nhau. Bạn cũng có thể để trống.')}
          </p>
        )}
      </div>
    </section>
  )
}
