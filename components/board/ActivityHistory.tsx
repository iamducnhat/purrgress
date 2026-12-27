import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { ArrowUpRight, CheckCheck, ChevronDown } from 'lucide-react'
import { useLanguage } from '../Language'
import type { BoardIndex } from './board-logic'
import { tintFor } from './overview-data'
import {
  type TimelineChange,
  historyLayout,
  type Thread,
  activityLabels,
  eventKey,
  historyPage,
} from './activity-data'

type Props = {
  changes: (TimelineChange & {
    receipt?: {
      label: import('react').ReactNode
      version: number
      expanded: boolean
      toggle: () => void
      detail?: import('react').ReactNode
    }
  })[]
  team: string[]
  lookup: BoardIndex
  timeZone: string
  date: (day: string) => string
} & (
  | { open: (id: string) => void; linkFor?: never }
  | { open?: never; linkFor: (id: string) => string }
)

// Connect the centres of the rendered rows, even after wrapping, switching
// languages, expanding the feed, or folding the sidebar.
function trace(line: Thread, x: (n: number) => number, y: (n: number) => number) {
  const a = x(line.start.lane),
    b = x(line.end.lane)
  const from = y(line.start.row),
    to = y(line.end.row)
  if (a === b) return `M${a} ${from}V${to}`
  const size = Math.min(Math.abs(from - to), Math.max(31, Math.min(50, Math.abs(b - a) * 0.85)))
  const start = line.type === 'open' ? from : to + size
  const end = line.type === 'open' ? from - size : to
  return `M${a} ${from}V${start} C${a} ${start - size * 0.62} ${b} ${end + size * 0.62} ${b} ${end}V${to}`
}

export default function ActivityHistory({
  changes,
  team,
  lookup,
  open,
  linkFor,
  timeZone,
  date,
}: Props) {
  const Entry = linkFor ? 'a' : 'button'
  const tr = useLanguage()
  const [page, show] = useState<{ size: number; anchor?: string }>({ size: 8 })
  const [pointed, point] = useState<string>()
  const [focused, focus] = useState<string>()
  const active = pointed ?? focused
  const ref = useRef<HTMLOListElement>(null)
  const [{ centers, narrow }, measure] = useState<{ centers: number[]; narrow: boolean }>({
    centers: [],
    narrow: false,
  })
  const list = useMemo(() => historyPage(changes, page.size, page.anchor), [changes, page])
  const count = list.length
  const layout = useMemo(() => historyLayout(list, team, narrow ? 4 : 7), [list, team, narrow])
  const step = narrow ? (layout.width > 3 ? 13 : 16) : layout.width > 5 ? 17 : 22
  const color = (owner: string) =>
    lookup.people.size ? tintFor(lookup.people.get(owner)?.index) : 1
  const x = (lane: number) => 9 + (lane - layout.firstLane) * step
  const width = x(layout.width) + (narrow ? 15 : 24)
  const y = (row: number) => {
    const i = Math.floor(row)
    const mid = centers[i] ?? i * 59 + 29
    return mid + (row - i) * ((centers[i + 1] ?? mid + 56) - mid)
  }
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    // A save can replace one of the eight visible events without changing
    // the row count. Observe the current elements, never the detached ones.
    const children = Array.from(el.children) as HTMLElement[]
    function update() {
      if (!el!.clientWidth) return
      const coords = children.map(
        (node) =>
          node.offsetTop +
          ((node.firstElementChild as HTMLElement | null)?.offsetHeight ?? node.offsetHeight) / 2,
      )
      const phone = el!.clientWidth < 520
      measure((value) =>
        value.narrow === phone &&
        value.centers.length === coords.length &&
        value.centers.every((n, i) => n === coords[i])
          ? value
          : { centers: coords, narrow: phone },
      )
    }
    const observer = new ResizeObserver(update)
    observer.observe(el)
    children.forEach((t) => observer.observe(t))
    update()
    return () => observer.disconnect()
  }, [list])
  const describe = activityLabels(tr, lookup)
  const clock = new Intl.DateTimeFormat(tr.language, {
    hour: '2-digit',
    minute: '2-digit',
    timeZone,
  })
  return (
    <>
      <div className="pg-history-feed" style={{ '--pg-gutter': width + 'px' } as CSSProperties}>
        <svg
          className="pg-history-graph"
          aria-hidden="true"
          width={width}
          fill="none"
          strokeLinecap="round"
        >
          {layout.trunk && (
            <path d={`M9 ${y(layout.trunk.from)}V${y(layout.trunk.to)}`} className="pg-trunk" />
          )}
          {layout.lines.map((line, i) => {
            return (
              <g
                key={i}
                data-person-tone={color(line.owner)}
                data-dim={!!active && active !== line.taskId}
              >
                <path className="pg-graph-halo" d={trace(line, x, y)} />
                <path className="pg-graph-thread" d={trace(line, x, y)} data-route={line.type} />
              </g>
            )
          })}
          {layout.marks.map(({ row, lane, owner, kind, previous }, i) => {
            const done = kind === 'done' || kind === 'logged'
            return (
              <g
                key={i}
                data-person-tone={color(owner)}
                data-dim={!!active && list[Math.floor(row)]?.id !== active}
                transform={`translate(${x(lane)} ${y(row)})`}
              >
                <circle
                  className="pg-graph-mark"
                  r={done ? 7 : previous ? 3 : 4.5}
                  data-tone={done ? 'done' : previous || kind === 'added' ? 'ring' : 'solid'}
                />
                {done && (
                  <path
                    d="M-3 0l2 2.25 4-4.5"
                    stroke="var(--pt-paper)"
                    strokeWidth="1.7"
                    strokeLinejoin="round"
                  />
                )}
              </g>
            )
          })}
        </svg>
        <ol ref={ref}>
          {list.map((item) => (
            <li key={eventKey(item) + (item.receipt?.version ?? '')}>
              <Entry
                type={linkFor ? undefined : 'button'}
                className="pg-event"
                href={linkFor?.(item.id)}
                aria-haspopup={linkFor || item.receipt ? undefined : 'dialog'}
                aria-expanded={item.receipt?.expanded}
                data-person-tone={color(item.people[0])}
                onPointerEnter={(event) => {
                  if (event.pointerType !== 'touch') point(item.id)
                }}
                onPointerLeave={() => point(undefined)}
                onFocus={(event) => {
                  if (event.currentTarget.matches(':focus-visible')) focus(item.id)
                }}
                onBlur={() => focus(undefined)}
                onClick={() => {
                  show({ size: count, anchor: eventKey(item) })
                  point(undefined)
                  focus(undefined)
                  if (item.receipt) item.receipt.toggle()
                  else open?.(item.id)
                }}
              >
                <span className="pg-event-copy">
                  <strong>{item.task.title}</strong>
                  <small>
                    {(item.kind === 'done' || item.kind === 'logged') && <CheckCheck size={14} />}
                    {item.receipt?.label ?? describe(item)}
                  </small>
                </span>
                <time dateTime={new Date(item.at).toISOString()}>
                  {date(item.day)} <span>{clock.format(item.at)}</span>
                </time>
                {item.receipt ? <ChevronDown size={15} aria-hidden /> : <ArrowUpRight size={15} />}
              </Entry>
              {item.receipt?.detail}
            </li>
          ))}
        </ol>
      </div>
      {changes.length > count && (
        <button
          type="button"
          className="pt-quiet pg-show-changes"
          onClick={() => show({ size: count + 24 })}
        >
          <ChevronDown size={15} />
          {tr(
            changes[0]?.receipt ? 'Xem thêm {0} lần cập nhật' : 'Xem thêm {0} thay đổi',
            Math.min(24, changes.length - count),
          )}
        </button>
      )}
    </>
  )
}
