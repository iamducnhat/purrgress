import { useMemo, useRef, useState } from 'react'
import { Check, ChevronLeft, ChevronRight, X } from 'lucide-react'
import { useLanguage } from '../Language'
import { indexPlan } from '../board/board-logic'
import ActivityGrid, { ActivityKey, useActivityColumns } from '../board/ActivityGrid'
import ActivityHistory from '../board/ActivityHistory'
import { activityLevel, calendarWindow } from '../board/activity-data'
import { tintFor } from '../board/overview-data'
import { reviewHistory, type HistoryScope, type HistoryFilter } from '@/lib/review-history'
import { corroboration, type Receipt, type WorkKind } from '@/lib/evidence'
import { type Report, shortId } from '@/lib/reports'
import { todayInZone } from '@/lib/schedule'
import { offsetDate } from '@/lib/planner-tools'
import type { TaskEvent } from '@/lib/task-history'
import { actorName, eventNames, PeerStrength, ReceiptCard } from './Receipt'

const kinds: Record<WorkKind, TaskEvent['kind']> = {
  created: 'added',
  completed: 'done',
  started: 'started',
  assigned: 'moved',
  reopened: 'reopened',
  progress: 'progress',
  removed: 'edited',
  edited: 'edited',
}
const shortDate = (day: string, format: Intl.DateTimeFormat) =>
  format.format(new Date(day + 'T12:00:00Z'))

// Rows follow the authenticated editor captured when the revision was saved.
// A name in the current list of assignees is not evidence of who wrote it.
export default function ReportActivity({
  report,
  open,
}: {
  report: Report
  open: (id: string) => void
}) {
  const t = useLanguage()
  const { receipts, plan } = report
  const zone = plan.project.timeZone
  const [start, page] = useState<string>()
  const [focus, select] = useState<HistoryScope>()
  const [filter, setFilter] = useState<HistoryFilter>('all')
  const [expanded, toggle] = useState('')
  const host = useRef<HTMLElement>(null)
  const results = useRef<HTMLDivElement>(null)
  const width = useActivityColumns(host)
  const { team, rows, actors, lookup, when } = useMemo(() => {
    const rows = new Map<string, Map<string, Receipt[]>>()
    const actors = new Map<string, string>()
    const when = new Map<number, string>()
    const dateFormat = new Intl.DateTimeFormat('sv-SE', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      timeZone: zone,
    })
    for (const r of receipts) {
      const id = r.actor.key
      const day = dateFormat.format(new Date(r.at))
      when.set(r.revision, day)
      const data = rows.get(id) ?? new Map<string, Receipt[]>()
      if (!actors.has(id)) actors.set(id, actorName(r.actor, t))
      if (!data.has(day)) data.set(day, [])
      data.get(day)!.push(r)
      rows.set(id, data)
    }
    const team = [...rows.keys()]
    const lookup = indexPlan({
      ...plan,
      people: team.map((id) => ({
        id,
        name: actors.get(id)!,
        role: '',
        capacityMinutesPerWeek: null,
      })),
    })
    return { team, rows, actors, lookup, when }
  }, [plan, receipts, t, zone])
  const { first, last, previous, next } = calendarWindow(
    todayInZone(zone),
    width,
    undefined,
    rows,
    start,
    focus?.day,
    'last-update',
  )
  const fmt = new Intl.DateTimeFormat(t.language, {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  })
  const date = (day: string) => shortDate(day, fmt)
  const range = new Intl.DateTimeFormat(t.language, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).formatRange(new Date(first), new Date(last))
  const days = Array.from({ length: width }, (_, i) => offsetDate(first, i))
  const { entries, multiple, confirmed } = useMemo(
    () => reviewHistory(receipts, when, focus, filter),
    [receipts, when, focus, filter],
  )
  const tabs: [HistoryFilter, string][] = [
    ['all', t('Tất cả')],
    ['confirmed', t('Đã xác nhận')],
    ['disputed', t('Cần làm rõ')],
    ['waiting', t('Chờ đồng đội')],
    ['unsubmitted', t('Chưa có minh chứng')],
    ['multiple', t('Từ 2 người xác nhận')],
  ]
  function choose(id?: string, day?: string) {
    const nextScope = id && !(focus?.id === id && focus.day === day) ? { id, day } : undefined
    if (focus?.day && !nextScope?.day) page(first)
    select(nextScope)
    toggle('')
    if (id)
      requestAnimationFrame(() => {
        const el = results.current
        if (el && el.getBoundingClientRect().bottom > innerHeight - 100)
          el.scrollIntoView({ block: 'center' })
      })
  }
  function clearFilters() {
    if (focus?.day) page(first)
    select(undefined)
    setFilter('all')
    toggle('')
    results.current?.querySelector('select')?.focus({ preventScroll: true })
  }
  function go(day?: string) {
    page(day)
    select(undefined)
    toggle('')
  }
  const feed = entries.map(({ item: r, day, id, kind, title, extra }) => {
    const tag = String(r.revision)
    const active = tag === expanded
    const label = (
      <span className="pg-log-meta">
        <span>
          {actorName(r.actor, t)} · {t.message(eventNames[kind])}
        </span>
        <PeerStrength item={r} />
      </span>
    )
    return {
      at: Date.parse(r.at),
      day,
      id,
      kind: kinds[kind],
      task: { title: extra ? t('“{0}” và {1} việc khác', title, extra) : title },
      owners: [r.actor.key],
      people: [r.actor.key],
      receipt: {
        version: r.revision,
        label,
        expanded: active,
        toggle: () => toggle(active ? '' : tag),
        detail: active ? (
          <ReceiptCard
            item={r}
            timeZone={zone}
            masked={report.scope !== 'full' || !report.proof}
            linkable={(id) => lookup.byId.has(id)}
            open={open}
          />
        ) : undefined,
      },
    }
  })
  return (
    <section className="pg-activity pg-report-activity" ref={host}>
      <div className="pg-activity-head">
        <h3>{t('Hoạt động theo ngày')}</h3>
        {!!receipts.length && (
          <div className="pg-week-nav">
            <button
              type="button"
              disabled={!previous}
              aria-label={t('Xem các ngày trước')}
              onClick={() => go(previous)}
            >
              <ChevronLeft size={16} />
            </button>
            <button
              type="button"
              className="pg-range"
              title={t('Về khoảng ngày ban đầu')}
              aria-label={range + ' · ' + t('Về khoảng ngày ban đầu')}
              onClick={() => go()}
            >
              {range}
            </button>
            <button
              type="button"
              disabled={!next}
              aria-label={t('Xem các ngày sau')}
              onClick={() => go(next)}
            >
              <ChevronRight size={16} />
            </button>
          </div>
        )}
      </div>
      {!receipts.length ? (
        <p className="pg-report-hint">
          {t('Bản báo cáo này chưa có cập nhật nào để đồng đội xác nhận.')}
        </p>
      ) : (
        <>
          <p className="pg-report-hint">
            {t(
              'Mỗi hàng là người cập nhật. Dấu ✓ cho biết mọi lần lưu hôm đó đều có đồng đội xác nhận.',
            )}{' '}
            · {zone}
          </p>
          <ActivityGrid columns={width}>
            <div className="pg-grid-row pg-dates" role="row">
              <span role="columnheader">{t('Người cập nhật')}</span>
              {days.map((d) => (
                <span role="columnheader" key={d} aria-label={date(d)} title={date(d)}>
                  {+d.slice(-2)}
                </span>
              ))}
            </div>
            {team.map((id, i) => {
              const row = rows.get(id)!
              const totals = corroboration([...row.values()].flat())
              const name = actors.get(id)!
              const person = row.values().next().value?.[0].actor.person
              const compact = !report.names && person ? shortId(person) : name
              const detail = t('{0}/{1} lần lưu được xác nhận', totals.confirmed, totals.entries)
              return (
                <div key={id} role="row" className="pg-grid-row" data-person-tone={tintFor(i)}>
                  <span role="rowheader" aria-colindex={1}>
                    <button
                      type="button"
                      tabIndex={-1}
                      className="pg-grid-name"
                      data-preview={name}
                      data-detail={detail}
                      aria-label={name + ' · ' + detail}
                      aria-pressed={focus?.id === id && !focus.day}
                      onClick={() => choose(id)}
                    >
                      <i />
                      <strong>
                        <span>{name}</span>
                        <span className="pg-label-mini" aria-hidden>
                          {compact}
                        </span>
                      </strong>
                      <small>
                        {totals.confirmed}/{totals.entries}
                      </small>
                    </button>
                  </span>
                  {days.map((d, index) => {
                    const events = row.get(d)
                    if (!events)
                      return (
                        <span
                          role="gridcell"
                          className="pg-square"
                          key={d}
                          aria-colindex={index + 2}
                          aria-label={t('Chưa ghi nhận thay đổi nào.')}
                        />
                      )
                    const totals = corroboration(events)
                    const hint = t(
                      '{0}/{1} lần lưu được xác nhận',
                      totals.confirmed,
                      totals.entries,
                    )
                    const checked = totals.confirmed === totals.entries
                    return (
                      <span key={d} role="gridcell" aria-colindex={index + 2}>
                        <button
                          type="button"
                          className="pg-square"
                          tabIndex={-1}
                          data-preview={name}
                          data-preview-date={date(d)}
                          data-detail={hint}
                          aria-label={name + ' · ' + date(d) + ' · ' + hint}
                          data-level={activityLevel(events.length)}
                          aria-pressed={focus?.id === id && focus.day === d}
                          data-finished={checked}
                          onClick={() => choose(id, d)}
                        >
                          {checked && <Check size={12} strokeWidth={3} />}
                        </button>
                      </span>
                    )
                  })}
                </div>
              )
            })}
          </ActivityGrid>
          <ActivityKey kind="report" />
          <details className="pg-strength-help">
            <summary>
              {t('Mức xác nhận')}
              {entries.length > 0 && (
                <> · {t('{0}/{1} lần lưu được xác nhận', confirmed, entries.length)}</>
              )}
            </summary>
            {multiple > 0 && (
              <p className="pg-report-hint">
                {t('{0} lượt có ít nhất hai người xác nhận', multiple)}
              </p>
            )}
            <p className="pg-report-hint">
              {t(
                'Mỗi vạch là một đồng đội đã xác nhận, tối đa ba vạch. Nếu có người yêu cầu làm rõ, lần cập nhật vẫn đang chờ kiểm tra.',
              )}
            </p>
          </details>
          <div className="pg-log-head" ref={results}>
            <h3>
              {t('Lịch sử cập nhật')} <small aria-live="polite">{entries.length}</small>
            </h3>
            {!!focus && (
              <button
                type="button"
                className="pt-quiet"
                title={t('Xóa bộ lọc')}
                onClick={() => choose()}
              >
                {actors.get(focus.id)}
                {focus.day ? ' · ' + date(focus.day) : ''}
                <X size={14} />
              </button>
            )}
            <select
              aria-label={t('Minh chứng và xác nhận')}
              value={filter}
              onChange={(e) => {
                const choice = tabs.find(([key]) => key === e.target.value)
                if (choice) setFilter(choice[0])
                toggle('')
              }}
            >
              {tabs.map(([key, text]) => (
                <option key={key} value={key}>
                  {text}
                </option>
              ))}
            </select>
          </div>
          {feed.length ? (
            <ActivityHistory
              changes={feed}
              lookup={lookup}
              timeZone={zone}
              date={date}
              team={team}
              open={open}
            />
          ) : (
            <div className="pg-empty-reviews">
              <p role="status">{t('Không có cập nhật nào khớp với bộ lọc.')}</p>
              {(focus || filter !== 'all') && (
                <button type="button" className="pt-quiet" onClick={clearFilters}>
                  {t('Xóa bộ lọc')}
                </button>
              )}
            </div>
          )}
        </>
      )}
    </section>
  )
}
