import { useId, useState, useRef, type DragEvent } from 'react'
import {
  ArrowRightLeft,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  ListChecks,
  SignalHigh,
  SignalLow,
} from 'lucide-react'
import {
  arrange,
  placeIn,
  quadrant,
  quadrants,
  score,
  important,
  retarget,
  type Quadrant,
} from '@/lib/priority'
import { metrics } from '@/lib/subtasks'
import type { PlanTask } from '@/lib/types'
import { useLanguage } from '../Language'
import BoardDialog, { DiscardChanges } from './BoardDialog'
import { SheetHeader } from './SheetHeader'
import { timeLabel, type BoardIndex } from './board-logic'
import { TaskTick, WaitingLink } from './TaskRow'
import {
  PriorityControls,
  PriorityGuide,
  quadrantIcons as icons,
  quadrantLabels,
} from './PriorityControls'
import { isLate, waitingFor } from './view'

type Move = (task: PlanTask) => Promise<string | null>
type Props = {
  tasks: PlanTask[]
  today: string
  lookup: BoardIndex
  sorted: boolean
  restricted: (task: PlanTask) => string | null
  pending: boolean
  commit?: Move
  open: (id: string) => void
  toggle: (task: PlanTask) => void
}
function subtitle(q: Quadrant, tr: ReturnType<typeof useLanguage>) {
  return [
    q === 'now' || q === 'plan' ? tr('Quan trọng') : tr('Ít quan trọng'),
    q === 'now' || q === 'help' ? tr('Gấp') : tr('Chưa gấp'),
  ].join(' · ')
}
function Placement({
  task,
  today,
  target,
  commit,
  close,
  pending,
}: {
  task: PlanTask
  today: string
  target: Quadrant
  commit: Move
  close: () => void
  pending: boolean
}) {
  const tr = useLanguage()
  const description = useId()
  // Dragging suggests a destination. Ask only after the person changes
  // its suggested priority or urgency inside the editor.
  const [initial] = useState(() => placeIn(task, target, today))
  const [draft, set] = useState(initial)
  const [leaving, askToLeave] = useState(false)
  const [error, report] = useState('')
  const saving = useRef(false)
  const selected = quadrant(draft, today)
  function dismiss() {
    if (saving.current || pending) return
    if (draft.priority !== initial.priority || draft.urgency !== initial.urgency) askToLeave(true)
    else close()
  }
  return (
    <BoardDialog title={tr('Đổi ô')} onClose={dismiss}>
      {leaving && <DiscardChanges onKeep={() => askToLeave(false)} onDiscard={close} />}
      <form
        className="pc-focus pg-display-panel pg-placement"
        onSubmit={async (e) => {
          e.preventDefault()
          if (pending || saving.current) return
          saving.current = true
          try {
            // A collaborator may have edited the title, due date or assignees
            // while the placement dialog was open. Only apply the two axes.
            const changed = { ...task, priority: draft.priority }
            if (draft.urgency) changed.urgency = draft.urgency
            else delete changed.urgency
            const issue = await commit(changed)
            if (issue) report(issue)
            else close()
          } finally {
            saving.current = false
          }
        }}
      >
        <SheetHeader name={tr('Đổi ô')} back={dismiss} close={dismiss} pending={pending} />
        <div className="pg-display-body">
          <strong className="pg-placement-name" data-user-content>
            {task.title}
          </strong>
          <div className="pg-destinations" role="group" aria-label="Eisenhower">
            {quadrants.map((key) => {
              const Icon = icons[key]
              return (
                <button
                  type="button"
                  key={key}
                  aria-pressed={selected === key}
                  aria-label={tr(quadrantLabels[key])}
                  title={subtitle(key, tr)}
                  aria-describedby={description + key}
                  onClick={() => {
                    if (key !== selected) set(retarget(task, draft, key, today))
                  }}
                  disabled={pending}
                >
                  <strong>
                    <Icon size={16} />
                    {tr(quadrantLabels[key])}
                    <Check size={16} aria-hidden="true" />
                  </strong>
                  <span id={description + key} className="visually-hidden">
                    {subtitle(key, tr)}
                  </span>
                </button>
              )
            })}
          </div>
          <div inert={pending}>
            <PriorityControls task={draft} change={set} today={today} showDestination={false} />
          </div>
          <p className="pt-hint">{tr('Giữ nguyên hạn và người phụ trách.')}</p>
          {error && (
            <p role="alert" className="form-error">
              {error}
            </p>
          )}
        </div>
        <footer>
          <button type="button" className="pt-quiet" onClick={dismiss} disabled={pending}>
            {tr('Hủy')}
          </button>
          <button
            type="submit"
            className="primary-action"
            disabled={
              pending || (task.priority === draft.priority && task.urgency === draft.urgency)
            }
          >
            {tr('Áp dụng')}
          </button>
        </footer>
      </form>
    </BoardDialog>
  )
}

export default function Eisenhower({
  tasks,
  today,
  lookup,
  sorted,
  commit,
  open,
  toggle,
  restricted,
  pending,
}: Props) {
  const tr = useLanguage()
  const { groups, finished } = arrange(tasks, today, sorted)
  const [move, choose] = useState<{ id: string; to: Quadrant } | null>(null)
  const [guide, setGuide] = useState(false)
  const [limit, setLimit] = useState<Record<string, number>>({})
  const [drag, setDrag] = useState('')
  const [over, highlight] = useState<Quadrant | null>(null)
  const moving = move ? lookup.byId.get(move.id) : null
  function clear() {
    setDrag('')
    highlight(null)
  }
  function acceptDrop(e: DragEvent<HTMLElement>, key: Quadrant) {
    if (!drag || !commit || pending) return
    // A fast pointer may enter the last element just before release, without
    // a second dragover. Accept both events and keep each cell a single target.
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
    highlight(key)
  }
  function cards(key: Quadrant | 'done', items: PlanTask[]) {
    const count = limit[key] ?? 30
    return (
      <>
        {items.slice(0, count).map((task) => {
          const waiting = waitingFor(task, lookup)
          const person = task.assigneeIds.map((id) => lookup.people.get(id)?.name).filter(Boolean)
          const percent = task.subtasks ? metrics(task.subtasks, task.workflow).percent : null
          const Score = important(task) ? SignalHigh : SignalLow
          const draggable = !!commit && key !== 'done' && !pending
          return (
            <article
              key={task.id}
              className="pg-matrix-row"
              data-done={task.status === 'done'}
              data-dragging={drag === task.id}
              draggable={draggable}
              onDragStart={(e) => {
                if (!draggable || (e.target as Element).closest('label,input')) {
                  e.preventDefault()
                  return
                }
                e.dataTransfer.effectAllowed = 'move'
                e.dataTransfer.setData('text/plain', 'Purrgress')
                setDrag(task.id)
              }}
              onDragEnd={clear}
            >
              <TaskTick
                task={task}
                lookup={lookup}
                onOpen={open}
                restricted={restricted(task)}
                onToggle={() => toggle(task)}
              />
              <button
                type="button"
                className="pg-matrix-main"
                onClick={() => open(task.id)}
                aria-label={task.title}
                aria-haspopup="dialog"
              >
                <strong data-user-content>{task.title}</strong>
                <span>
                  {percent !== null && (
                    <span>
                      <ListChecks size={14} />
                      {percent}%
                    </span>
                  )}
                  {task.dueDate && (
                    <span data-late={isLate(task, today)}>
                      <CalendarDays size={14} />
                      <time dateTime={task.dueDate} data-user-content>
                        {timeLabel(task.dueDate, tr.language, false)}
                      </time>
                    </span>
                  )}
                  {person.length > 0 && <bdi data-user-content>{person.join(', ')}</bdi>}
                  {key !== 'done' && (
                    <span title={tr('Ưu tiên') + ' · ' + score(task.priority) + '/100'}>
                      <Score size={16} />
                      <span className="visually-hidden">{tr('Ưu tiên')}</span>
                      <bdi data-user-content>{score(task.priority)}</bdi>
                    </span>
                  )}
                </span>
              </button>
              {commit && key !== 'done' && (
                <button
                  className="pg-matrix-move"
                  type="button"
                  disabled={pending}
                  onClick={() => choose({ id: task.id, to: key })}
                  title={tr('Đổi ô')}
                  aria-label={tr('Đổi ô') + ' · ' + task.title}
                  aria-haspopup="dialog"
                >
                  <ArrowRightLeft size={16} />
                </button>
              )}
              <WaitingLink waiting={waiting} lookup={lookup} onOpen={open} />
            </article>
          )
        })}
        {count < items.length && (
          <button
            className="pt-link pg-matrix-more"
            type="button"
            onClick={() => setLimit({ ...limit, [key]: count + 30 })}
          >
            {tr('Xem thêm {0} việc', Math.min(30, items.length - count))}
          </button>
        )}
      </>
    )
  }
  return (
    <section className="pg-matrix" aria-label="Eisenhower">
      {tasks.length > finished.length && (
        <>
          <button
            className="pg-matrix-help"
            type="button"
            aria-haspopup="dialog"
            onClick={() => setGuide(true)}
          >
            <CircleHelp size={16} />
            {tr('Cách xếp việc')}
            <ChevronRight size={16} />
          </button>
          {guide && <PriorityGuide close={() => setGuide(false)} />}
          <div className="pg-quadrants" data-dragging={!!drag}>
            {quadrants.map((key) => {
              const Icon = icons[key]
              return (
                <section
                  key={key}
                  className="pg-quadrant"
                  data-q={key}
                  data-drop={over === key}
                  aria-label={tr(quadrantLabels[key])}
                  onDragEnter={(e) => acceptDrop(e, key)}
                  onDragOver={(e) => acceptDrop(e, key)}
                  onDragLeave={(e) => {
                    if (
                      !(e.relatedTarget instanceof Node) ||
                      !e.currentTarget.contains(e.relatedTarget)
                    )
                      highlight((current) => (current === key ? null : current))
                  }}
                  onDrop={(e) => {
                    if (!drag || !commit || pending) return
                    e.preventDefault()
                    const task = lookup.byId.get(drag)
                    if (task && quadrant(task, today) !== key) choose({ id: drag, to: key })
                    clear()
                  }}
                >
                  <header title={subtitle(key, tr)}>
                    <span>
                      <Icon size={18} />
                    </span>
                    <div>
                      <h3>{tr(quadrantLabels[key])}</h3>
                      <p className="visually-hidden">{subtitle(key, tr)}</p>
                    </div>
                    <b>{groups[key].length}</b>
                  </header>
                  {groups[key].length ? (
                    cards(key, groups[key])
                  ) : (
                    <p className="pg-empty-quadrant">
                      <span className="visually-hidden">{tr('Chưa có việc ở ô này')}</span>
                    </p>
                  )}
                </section>
              )
            })}
          </div>
        </>
      )}
      {finished.length > 0 && (
        <details
          className="pg-matrix-finished"
          open={tasks.length === finished.length || undefined}
        >
          <summary>
            <Check size={16} />
            {tr('Đã xong')} <span>{finished.length}</span>
            <ChevronDown size={16} />
          </summary>
          {cards('done', finished)}
        </details>
      )}
      {commit && moving && move && (
        <Placement
          key={JSON.stringify([moving.id, moving.dueDate, moving.priority, moving.urgency])}
          task={moving}
          target={move.to}
          today={today}
          close={() => choose(null)}
          pending={pending}
          commit={commit}
        />
      )}
    </section>
  )
}
