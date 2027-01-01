import { useState } from 'react'
import FocusPanel from '../board/FocusPanel'
import EntryList from './EntryList'
import { PageTurn } from '../board/PageTurn'
import { readingPages, atAnchor } from '@/lib/reading-pages'
import { errorText, type Translator } from '@/lib/i18n'
import { periodName } from '@/lib/languages'
import { useLanguage } from '@/components/Language'
import { shortPeriod } from '@/lib/calendar-format'
import { ChevronRight, PenLine, Plus } from 'lucide-react'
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
      <path
        d="M2 19 H58"
        stroke="currentColor"
        strokeDasharray="1 3"
        opacity=".65"
        strokeWidth="2"
      />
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
  const [editing, show] = useState(false)
  const [anchor, move] = useState(0)
  const close = () => show(false)
  const pages = readingPages(
    periods,
    127,
    (p) => shortPeriod(p.startDate, p.endDate, tr.language).length + 10,
    4,
  )
  const page = atAnchor(pages, anchor)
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
          {tr('Từ')}
          <input
            required
            type="date"
            aria-label={tr('Ngày bắt đầu')}
            min="0001-01-01"
            max="9999-12-31"
            value={startDate}
            onChange={(e) => patch({ startDate: e.target.value })}
          />
        </label>
        <label className="field">
          {tr('Đến')}
          <input
            required
            type="date"
            aria-label={tr('Hạn cuối')}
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
      {cadence === 'custom' || periods.length > 0 ? (
        <>
          <button
            type="button"
            className="pt-link pt-setup-zone"
            aria-haspopup="dialog"
            onClick={() => {
              move(0)
              show(true)
            }}
          >
            <PenLine size={15} />
            {cadence === 'custom' ? tr('Tùy chỉnh kỳ') : tr('Tên các kỳ')}
            <ChevronRight size={16} />
          </button>
          {editing && (
            <FocusPanel
              title={cadence === 'custom' ? tr('Tùy chỉnh kỳ') : tr('Tên các kỳ')}
              close={close}
              back={close}
            >
              <div className="pt-setup pt-one-entry">
                {cadence === 'custom' ? (
                  <>
                    <small>{tr('Kể cả ngày đầu và cuối. Có thể nghỉ giữa các kỳ.')}</small>
                    <EntryList
                      items={custom}
                      set={(custom) => patch({ custom })}
                      name={(p) => p.label}
                      detail={(p) => (
                        <small>{shortPeriod(p.startDate, p.endDate, tr.language)}</small>
                      )}
                      label={(i) => tr('Kỳ {0}', i + 1)}
                      remove={tr('Bỏ kỳ')}
                      required
                    >
                      {(period, update) => (
                        <>
                          <label className="field">
                            {tr('Tên kỳ')}
                            <input
                              data-start-focus
                              required
                              maxLength={160}
                              value={period.label}
                              onChange={(e) => update({ label: e.target.value })}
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
                                onChange={(e) => update({ startDate: e.target.value })}
                              />
                            </label>
                            <label className="field">
                              {tr('Đến')}
                              <input
                                required
                                min={period.startDate || startDate}
                                max={endDate}
                                type="date"
                                value={period.endDate}
                                onChange={(e) => update({ endDate: e.target.value })}
                              />
                            </label>
                          </div>
                        </>
                      )}
                    </EntryList>
                    <button
                      type="button"
                      className="pt-quiet pt-add-line"
                      disabled={!extend('temporary')}
                      onClick={append}
                    >
                      <Plus size={15} />
                      {splitting ? tr('Tách đôi kỳ cuối') : tr('Thêm kỳ')}
                    </button>
                    {calendar(brief, tr).error && (
                      <p role="alert" className="form-error">
                        {calendar(brief, tr).error}
                      </p>
                    )}
                  </>
                ) : (
                  <>
                    {pages[page]?.rows.map((p, at) => {
                      const i = pages[page].first + at
                      return (
                        <label className="field" key={p.id}>
                          {shortPeriod(p.startDate, p.endDate, tr.language)}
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
                      )
                    })}
                    <PageTurn pages={pages} index={page} move={move} total={periods.length} />
                  </>
                )}
                <button type="button" className="primary-action" onClick={close}>
                  {tr('Xong')}
                </button>
              </div>
            </FocusPanel>
          )}
        </>
      ) : null}
    </>
  )
}
