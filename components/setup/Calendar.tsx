import { errorText, type Translator } from '@/lib/i18n'
import { periodName } from '@/lib/languages'
import { useLanguage } from '@/components/Language'
import { periodLabel } from '../board/board-logic'
import { ChevronDown, PenLine, Plus } from 'lucide-react'
import { extendCalendar } from '@/lib/schedule'
import type { Brief } from '@/lib/intake'
import type { Cadence, PlanPeriod } from '@/lib/types'
import { periodsForBrief } from '@/lib/intake'

const choices: Record<Cadence, string> = {
  week: 'Theo tuần',
  sprint: 'Sprint',
  month: 'Theo tháng',
  phase: 'Chia đều',
  custom: 'Tự chia',
}

const cuts: Record<Cadence, number[]> = {
  week: [7, 7, 7, 7],
  sprint: [14, 14],
  month: [28],
  phase: [9, 9, 10],
  custom: [4, 10, 6, 8],
}
function Rhythm({ mode }: { mode: Cadence }) {
  return (
    <svg viewBox="0 0 60 22" width="54" height="21" fill="none" aria-hidden="true">
      {cuts[mode].map((days, i) => {
        const x = cuts[mode].slice(0, i).reduce((sum, n) => sum + n * 2, 0)
        return (
          <g key={i}>
            <rect
              x={x + 2}
              width={days * 2 - 2}
              y="3"
              height="12"
              rx="1"
              fill="currentColor"
              opacity={i % 2 ? 0.46 : 0.86}
            />
          </g>
        )
      })}
      <path d="M2 19 H58" stroke="currentColor" strokeDasharray="1 3" opacity=".65" strokeWidth="2" />
    </svg>
  )
}

export function calendar(brief: Brief, tr: Translator) {
  try {
    return { items: periodsForBrief(brief), error: '' }
  } catch (error) {
    return { items: [], error: errorText(error, tr, 'Kiểm tra lại khoảng ngày.') }
  }
}

export default function Calendar({
  brief,
  patch,
  periods,
}: {
  brief: Brief
  patch: (values: Partial<Brief>) => void
  periods: PlanPeriod[]
}) {
  const tr = useLanguage()
  const { startDate, endDate, cadence, custom, labels } = brief
  function switchMode(mode: Cadence) {
    if (mode === 'custom' && !custom.length) {
      patch({
        cadence: mode,
        custom: periods.length
          ? periods.map((t) => ({ ...t }))
          : [{ id: 'p1', label: periodName(brief.language, 'custom', 1), startDate, endDate }],
      })
    } else patch({ cadence: mode })
  }
  function edit(index: number, value: Partial<PlanPeriod>) {
    patch({ custom: custom.map((item, i) => (i === index ? { ...item, ...value } : item)) })
  }
  const splitting = custom.at(-1)?.endDate === endDate
  const extend = (id: string) => extendCalendar(custom, endDate, id, brief.language)
  function append() {
    const updated = extend('p-' + crypto.randomUUID().slice(0, 12))
    if (updated) patch({ custom: updated })
  }
  return (
    <>
      <div className="form-pair">
        <label className="field">
          {tr('Ngày bắt đầu')}
          <input
            required
            type="date"
            min="0001-01-01"
            max="9999-12-31"
            value={startDate}
            onChange={(e) => patch({ startDate: e.target.value })}
          />
        </label>
        <label className="field">
          {tr('Hạn cuối')}
          <input
            required
            type="date"
            min={startDate}
            max="9999-12-31"
            value={endDate}
            onChange={(e) => patch({ endDate: e.target.value })}
          />
        </label>
      </div>
      <fieldset className="schedule-type">
        <legend>{tr('Cách chia kỳ')}</legend>
        <div className="pt-rhythms">
          {Object.entries(choices).map(([id, label]) => (
            <button
              className="pt-rhythm"
              type="button"
              key={id}
              aria-pressed={cadence === id}
              onClick={() => switchMode(id as Cadence)}
            >
              <Rhythm mode={id as Cadence} />
              {tr.message(label)}
            </button>
          ))}
        </div>
      </fieldset>
      {cadence === 'sprint' && (
        <label className="field">
          {tr('Số ngày mỗi sprint')}
          <input
            type="number"
            required
            min="1"
            value={brief.sprintDays || ''}
            onChange={(e) => patch({ sprintDays: Number(e.target.value) })}
          />
        </label>
      )}
      {cadence === 'phase' && (
        <label className="field">
          {tr('Số giai đoạn')}
          <input
            type="number"
            required
            min="1"
            max="200"
            value={brief.count || ''}
            onChange={(e) => patch({ count: Number(e.target.value) })}
          />
        </label>
      )}
      {cadence === 'week' && (
        <label className="toggle-line">
          <input
            type="checkbox"
            checked={brief.alignMonday}
            onChange={(e) => patch({ alignMonday: e.target.checked })}
          />
          {tr('Các tuần sau bắt đầu từ thứ Hai')}
        </label>
      )}
      {cadence === 'custom' ? (
        <>
          <p className="microcopy">
            {tr('Mỗi kỳ tính cả ngày đầu và ngày cuối. Bạn có thể để khoảng nghỉ giữa các kỳ.')}
          </p>
          <div className="repeat-list">
            {custom.map((period, i) => (
              <div className="repeat-item" key={period.id}>
                <div className="item-heading">
                  <h3>{tr('Kỳ {0}', i + 1)}</h3>
                  <button
                    disabled={custom.length === 1}
                    type="button"
                    className="text-action"
                    onClick={() => patch({ custom: custom.filter((_, j) => j !== i) })}
                  >
                    {tr('Bỏ kỳ')}
                  </button>
                </div>
                <label className="field">
                  {tr('Tên kỳ')}
                  <input
                    required
                    maxLength={160}
                    value={period.label}
                    onChange={(e) => edit(i, { label: e.target.value })}
                  />
                </label>
                <div className="form-pair">
                  <label className="field">
                    {tr('Từ')}
                    <input
                      required
                      min={startDate}
                      max={endDate}
                      type="date"
                      value={period.startDate}
                      onChange={(e) => edit(i, { startDate: e.target.value })}
                    />
                  </label>
                  <label className="field">
                    {tr('Đến')}
                    <input
                      required
                      min={period.startDate}
                      max={endDate}
                      type="date"
                      value={period.endDate}
                      onChange={(e) => edit(i, { endDate: e.target.value })}
                    />
                  </label>
                </div>
              </div>
            ))}
          </div>
          <button
            type="button"
            className="pt-quiet pt-add-line"
            disabled={!extend('temporary')}
            onClick={append}
          >
            <Plus size={15} />
            {splitting ? tr('Tách đôi kỳ cuối') : tr('Thêm kỳ')}
          </button>
        </>
      ) : (
        periods.length > 0 && (
          <details className="period-names">
            <summary>
              <PenLine size={15} />
              {tr('Đặt tên riêng cho từng kỳ')}
              <ChevronDown size={15} />
            </summary>
            <div className="repeat-list">
              {periods.map((p, i) => (
                <label className="field" key={p.id}>
                  {periodLabel(p.startDate, p.endDate, tr.language)}
                  <input
                    maxLength={160}
                    placeholder={tr('Kỳ {0}', i + 1)}
                    value={labels[i] ?? ''}
                    onChange={(e) => {
                      const next = Array.from(
                        { length: Math.max(periods.length, labels.length) },
                        (_, j) => labels[j] ?? '',
                      )
                      next[i] = e.target.value
                      patch({ labels: next })
                    }}
                  />
                </label>
              ))}
            </div>
          </details>
        )
      )}
    </>
  )
}
