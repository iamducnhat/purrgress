import { useImperativeHandle, useMemo, useRef, useState, type Ref } from 'react'
import { Check, ChevronLeft, ChevronRight, X, CircleHelp, GitBranch } from 'lucide-react'
import FocusPanel from '../board/FocusPanel'
import { shortPeriod } from '@/lib/calendar-format'
import { useLanguage } from '../Language'
import { indexPlan } from '../board/board-logic'
import ActivityGrid, { ActivityKey, useActivityColumns } from '../board/ActivityGrid'
import { PageTurn } from '../board/PageTurn'
import { readingPages, atAnchor } from '@/lib/reading-pages'
import { usePhoneBoard } from '../board/usePhoneBoard'
import ActivityHistory from '../board/ActivityHistory'
import { activityLevel, calendarWindow } from '../board/activity-data'
import { tintFor } from '../board/overview-data'
import {
  assignmentHistory,
  reviewHistory,
  type HistoryScope,
  type HistoryFilter,
} from '@/lib/review-history'
import { corroboration, type Receipt, type WorkKind } from '@/lib/evidence'
import { type Report, shortId } from '@/lib/reports'
import { todayInZone } from '@/lib/schedule'
import { offsetDate } from '@/lib/planner-tools'
import type { TaskEvent } from '@/lib/task-history'
import { actorName, eventNames, PeerStrength, ReceiptCard, ReviewTotals } from './Receipt'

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
  teamLinks,
  pageView,
  onRead,
  detail,
}: {
  pageView: 'calendar' | 'history'
  onRead?: () => void
  detail?: Ref<{ back: () => boolean }>
  teamLinks?: {
    batch: Set<number>
    review: (task: string, revision: number) => void
  }
  report: Report
  open: (id: string) => void
}) {
  const t = useLanguage()
  const { receipts, plan } = report
  const phone = usePhoneBoard()
  const [anchor, move] = useState(0)
  const [rowStart, scrollRows] = useState(0)
  const entry = useRef<HTMLDivElement>(null)
  const checks = useRef<{ back: () => boolean }>(null)
  const receiptOpener = useRef<HTMLElement | null>(null)
  // On the team board the calendar stays in place while the revision
  // reader opens above it. Public reports already have a history page.
  const [pane, setPane] = useState<'revisions' | 'guide' | 'checks'>()
  const closePane = () => {
    select(undefined)
    setFilter('all')

    move(0)
    toggle('')
    setPane(undefined)
  }
  const assignments = useMemo(
    () => assignmentHistory(receipts, plan.people),
    [receipts, plan.people],
  )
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
  // A masked report deliberately re-groups saves by UTC. Label the same date
  // basis on the calendar, day drill-down and accessible cell labels.
  const basis = !teamLinks && report.scope === 'masked' ? ' UTC' : ''
  const date = (day: string) => shortDate(day, fmt) + basis
  const range = shortPeriod(first, last, t.language) + basis
  const days = Array.from({ length: width }, (_, i) => offsetDate(first, i))
  const overview = useMemo(() => reviewHistory(receipts, when, undefined, 'all'), [receipts, when])
  const { entries } = useMemo(
    () => (focus || filter !== 'all' ? reviewHistory(receipts, when, focus, filter) : overview),
    [receipts, when, overview, focus, filter],
  )
  const { multiple } = overview
  const tabs: [HistoryFilter, string][] = [
    ['all', t('Tất cả')],
    ['confirmed', t('Đã xác nhận')],
    ['disputed', t('Cần làm rõ')],
    ['waiting', t('Chờ đồng đội')],
    ['unsubmitted', t('Chưa có minh chứng')],
    ['multiple', t('Từ 2 người xác nhận')],
  ]
  function choose(id?: string, day?: string) {
    const nextScope = id ? { id, day } : undefined
    if (focus?.day && !nextScope?.day) page(first)
    select(nextScope)
    toggle('')
    move(0)
    if ((teamLinks || onRead) && id) {
      setFilter('all')

      if (teamLinks) setPane('revisions')
      else onRead?.()
      return
    }
    if (id)
      requestAnimationFrame(() => {
        const el = results.current
        if (el && el.getBoundingClientRect().bottom > innerHeight - 100)
          el.scrollIntoView({ block: 'center' })
      })
  }
  function clearFilters() {
    move(0)

    if (focus?.day) page(first)
    select(undefined)
    setFilter('all')
    toggle('')
    results.current?.querySelector('select')?.focus({ preventScroll: true })
  }
  function go(day?: string) {
    page(day)
    move(0)
    select(undefined)
    toggle('')
  }
  function back() {
    if (checks.current?.back()) return true
    if (!expanded) {
      if (focus?.day) page(first)
      select(undefined)
      setFilter('all')

      move(0)
      return false
    }
    toggle('')
    requestAnimationFrame(() => receiptOpener.current?.focus({ preventScroll: true }))
    return true
  }
  useImperativeHandle(detail, () => ({ back }))
  // Build full receipt rows only while a reader is open.
  const feed = (pageView === 'history' || pane === 'revisions' ? entries : []).map(
    ({ item: r, day, id, kind, title, extra }) => {
      const tag = String(r.revision)
      const active = tag === expanded
      const line = r.changes[0]
      const label = (
        <span className="pg-log-meta">
          <span>
            <span data-user-content>{actorName(r.actor, t)}</span> · {t.message(eventNames[kind])}
          </span>
          <PeerStrength item={r} short />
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
          toggle: () => {
            if (!active)
              receiptOpener.current =
                document.activeElement instanceof HTMLElement ? document.activeElement : null
            toggle(active ? '' : tag)
            if (!active) requestAnimationFrame(() => entry.current?.focus())
          },
          detail: active ? (
            <>
              <ReceiptCard
                reviewPage={checks}
                assignments={assignments}
                item={r}
                timeZone={zone}
                masked={report.scope !== 'full' || !report.proof}
                linkable={(id) => lookup.byId.has(id)}
                open={open}
              />
              {teamLinks && line && (
                <button
                  type="button"
                  className="pt-link pg-receipt-link"
                  aria-haspopup="dialog"
                  onClick={() => teamLinks.review(line.task, r.revision)}
                >
                  {teamLinks.batch.has(r.revision)
                    ? t('Xem cả lần lưu và minh chứng ở các kỳ liên quan')
                    : t('Ai đã lưu và xác nhận?')}
                </button>
              )}
            </>
          ) : undefined,
        },
      }
    },
  )
  const readers = readingPages(team, phone ? 4 : 8, () => 1)
  const pageIndex = atAnchor(readers, rowStart)
  const visiblePeople = readers[pageIndex]?.rows ?? []
  const reports = readingPages(feed, phone ? 1 : 3, () => 1)
  const pos = atAnchor(reports, anchor)
  const reading = !!expanded
  const events = reports[pos]?.rows ?? []
  const chosen = feed.find((e) => e.receipt.expanded)
  const lines = reading
    ? events.map((e) => ({ ...e, receipt: { ...e.receipt, detail: undefined } }))
    : events
  const history = (
    <>
      <div className="pg-log-head" ref={results} hidden={reading}>
        {!!focus && (
          <button
            type="button"
            className="pt-quiet"
            title={t('Xóa bộ lọc')}
            onClick={() => choose()}
          >
            <span data-user-content>{actors.get(focus.id)}</span>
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
            move(0)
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
      {!reading && !!entries.length && (!!focus || filter !== 'all') && (
        <ReviewTotals entries={entries} showSaves={!!focus || filter !== 'all'} />
      )}
      {reading && (
        <div className="pg-read-update" tabIndex={-1} ref={entry}>
          {chosen?.receipt.detail}
        </div>
      )}
      <div hidden={reading}>
        {feed.length ? (
          <ActivityHistory
            changes={lines}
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
      </div>
      {!reading && <PageTurn pages={reports} index={pos} total={feed.length} move={move} />}
    </>
  )
  return (
    <section className="pg-activity pg-report-activity" ref={host} data-layout={pageView}>
      {pageView !== 'history' && (
        <div className="pg-activity-head">
          <h3 className="visually-hidden">{t('Hoạt động theo ngày')}</h3>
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
      )}
      {!receipts.length ? (
        <p className="pg-report-hint">
          {teamLinks
            ? t('Chưa ghi nhận thay đổi nào.')
            : t('Bản báo cáo này chưa có cập nhật nào để đồng đội xác nhận.')}
        </p>
      ) : (
        <>
          {pageView !== 'history' && (
            <>
              <ActivityGrid columns={width}>
                <div className="pg-grid-row pg-dates" role="row">
                  <span role="columnheader" aria-label={t('Người cập nhật')}>
                    {!teamLinks && t('Người cập nhật')}
                  </span>
                  {days.map((d, index) => (
                    <span role="columnheader" key={d} aria-label={date(d)} title={date(d)}>
                      {days.length <= 14 || index % 7 === 0 || index === days.length - 1
                        ? +d.slice(-2)
                        : ''}
                    </span>
                  ))}
                </div>
                {visiblePeople.map((id, rowIndex) => {
                  const i = (readers[pageIndex]?.first ?? 0) + rowIndex
                  const row = rows.get(id)!
                  const totals = corroboration([...row.values()].flat())
                  const name = actors.get(id)!
                  const person = row.values().next().value?.[0].actor.person
                  const alias = '@' + id.slice(1).padStart(2, '0')
                  const anonymous = !teamLinks && name === t('Tài khoản') + ' ' + alias
                  const abbreviated =
                    teamLinks && name.match(/ · [0-9A-F]{6}$/)
                      ? name.slice(-6)
                      : anonymous || (!teamLinks && name.endsWith(' · ' + alias))
                        ? alias
                        : !report.names && person
                          ? shortId(person)
                          : name
                  const detail = t(
                    '{0}/{1} lần lưu được xác nhận',
                    totals.confirmed,
                    totals.entries,
                  )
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
                            <span
                              data-user-content={
                                (!anonymous && (report.names || !!teamLinks)) || undefined
                              }
                            >
                              {name}
                            </span>
                            <span
                              data-user-content={
                                (abbreviated === name && (report.names || !!teamLinks)) || undefined
                              }
                              className="pg-label-mini"
                              aria-hidden
                            >
                              {abbreviated}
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
              <PageTurn pages={readers} index={pageIndex} total={team.length} move={scrollRows} />
              {teamLinks && (
                <div className="pg-saver-tools">
                  <button
                    className="pt-link"
                    type="button"
                    aria-haspopup="dialog"
                    onClick={() => setPane('revisions')}
                  >
                    <GitBranch size={16} /> {t('Lịch sử')} <small>{receipts.length}</small>
                  </button>
                  <button
                    type="button"
                    className="pt-ghost pg-chart-info"
                    aria-haspopup="dialog"
                    aria-label={t('Chú giải')}
                    title={t('Chú giải')}
                    onClick={() => setPane('guide')}
                  >
                    <CircleHelp size={16} />
                  </button>
                </div>
              )}
            </>
          )}
          {pageView === 'history' && history}
          {teamLinks && pane === 'revisions' && (
            <FocusPanel
              title={t('Lịch sử cập nhật')}
              close={closePane}
              back={() => {
                if (!back()) closePane()
              }}
            >
              <div className="pg-report-activity pg-saver-log" data-layout="history">
                {history}
              </div>
            </FocusPanel>
          )}
          {teamLinks && (pane === 'guide' || pane === 'checks') && (
            <FocusPanel title={t('Chú giải')} close={closePane}>
              <div className="pg-chart-help">
                <ActivityKey kind="report" />
                <p>{t('Dấu ✓ nghĩa là đồng đội đã xác nhận mọi lần lưu trong ngày.')}</p>
                <p>
                  {t('{0}/{1} lần lưu được xác nhận', overview.confirmed, overview.entries.length)}
                </p>
                <button
                  type="button"
                  className="pt-link"
                  aria-haspopup="dialog"
                  onClick={() => setPane('checks')}
                >
                  {t('Mức xác nhận')} <ChevronRight size={16} />
                </button>
                <small data-user-content>{zone}</small>
              </div>
              {pane === 'checks' && (
                <FocusPanel
                  title={t('Mức xác nhận')}
                  back={() => setPane('guide')}
                  close={closePane}
                >
                  <div className="pg-chart-help">
                    <p>
                      {t(
                        'Mỗi vạch là một đồng đội đã xác nhận, tối đa ba vạch. Nếu có người yêu cầu làm rõ, lần cập nhật vẫn đang chờ kiểm tra.',
                      )}
                    </p>
                    {multiple > 0 && <p>{t('{0} lượt có ít nhất hai người xác nhận', multiple)}</p>}
                  </div>
                </FocusPanel>
              )}
            </FocusPanel>
          )}
        </>
      )}
    </section>
  )
}
