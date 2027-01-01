import { PageTurn } from './PageTurn'
import { readingPages, atAnchor } from '@/lib/reading-pages'
import ActivityRails from './ActivityRails'
import { useMemo, useState } from 'react'
import { ArrowUpRight, CheckCheck, ChevronDown } from 'lucide-react'
import { useLanguage } from '../Language'
import type { BoardIndex } from './board-logic'
import { tintFor } from './overview-data'
import {
  type TimelineChange,
  historyLayout,
  activityLabels,
  eventKey,
  historyPage,
} from './activity-data'

type Props = {
  perPage?: number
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

export default function ActivityHistory({
  changes,
  perPage,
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
  // Hold the selected event still when new changes arrive upstream.
  const pages = useMemo(
    () => (perPage ? readingPages(changes, perPage, () => 1) : []),
    [changes, perPage],
  )
  const pos = atAnchor(
    pages,
    page.anchor ? changes.findIndex((item) => eventKey(item) === page.anchor) : 0,
  )
  const list = useMemo(
    () => pages[pos]?.rows ?? historyPage(changes, page.size, page.anchor),
    [changes, page, pages, pos],
  )
  const count = list.length
  const wide = useMemo(() => historyLayout(list, team, 7), [list, team])
  const compact = useMemo(() => historyLayout(list, team, 4), [list, team])
  const color = (owner: string) =>
    lookup.people.size ? tintFor(lookup.people.get(owner)?.index) : 1
  const describe = activityLabels(tr, lookup)
  const clock = new Intl.DateTimeFormat(tr.language, {
    hour: '2-digit',
    minute: '2-digit',
    timeZone,
  })
  return (
    <>
      <ActivityRails
        wide={wide}
        compact={compact}
        color={color}
        active={active}
        groups={list.map((item) => item.id)}
      >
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
                <strong data-user-content>{item.task.title}</strong>
                <small>
                  {(item.kind === 'done' || item.kind === 'logged') && <CheckCheck size={14} />}
                  {item.receipt?.label ??
                    (perPage ? (
                      <>
                        {describe(item, true)}
                        {!item.from && item.people.length > 0 && lookup.people.size > 0 && (
                          <span data-user-content>
                            {' · '}
                            {item.people
                              .map((id) => lookup.people.get(id)?.name)
                              .filter(Boolean)
                              .join(', ')}
                          </span>
                        )}
                      </>
                    ) : (
                      describe(item)
                    ))}
                </small>
              </span>
              <time data-user-content dateTime={new Date(item.at).toISOString()}>
                {date(item.day)} <span>{clock.format(item.at)}</span>
              </time>
              {item.receipt ? <ChevronDown size={15} aria-hidden /> : <ArrowUpRight size={15} />}
            </Entry>
            {item.receipt?.detail}
          </li>
        ))}
      </ActivityRails>
      {perPage ? (
        <PageTurn
          pages={pages}
          index={pos}
          total={changes.length}
          move={(n) => show({ size: perPage, anchor: eventKey(changes[n]) })}
        />
      ) : (
        changes.length > count && (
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
        )
      )}
    </>
  )
}
