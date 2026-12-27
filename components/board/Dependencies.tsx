import { useLanguage } from '@/components/Language'
import { useState } from 'react'
import { ArrowRight, ArrowUpRight, GitFork, RotateCcw, CornerDownLeft } from 'lucide-react'
import type { PlanTask } from '@/lib/types'
import { timeLabel, type BoardIndex } from './board-logic'
import { metrics } from '@/lib/subtasks'
import { StateMark, Owners } from './TaskRow'
import { waitingFor } from './view'

type Props = { tasks: PlanTask[]; lookup: BoardIndex; open: (id: string) => void }

export default function Dependencies({ tasks, lookup, open }: Props) {
  const tr = useLanguage()
  const [center, setCenter] = useState('')
  const candidate =
    tasks.find((t) => waitingFor(t, lookup).length) ??
    tasks.find((t) => t.dependsOn.length || lookup.next.has(t.id)) ??
    tasks[0]
  const focus = lookup.byId.get(center) ?? candidate
  const before = focus.dependsOn.map((id) => lookup.byId.get(id)!).filter(Boolean)
  const after = lookup.next.get(focus.id) ?? []
  const outside = !tasks.includes(focus)
  function node(t: PlanTask, main = false) {
    return (
      <article key={t.id} className={'pt-node' + (main ? ' pt-center' : '')}>
        <StateMark task={t} lookup={lookup} />
        <button className="pt-node-title" onClick={() => open(t.id)} aria-haspopup="dialog">
          {t.title}
          <ArrowUpRight size={13} />
        </button>
        <p>
          {lookup.periods.get(t.periodId)?.label}
          {t.dueDate && (
            <>
              {' '}
              ·{' '}
              <time dateTime={t.dueDate} title={timeLabel(t.dueDate, tr.language)}>
                {' '}
                {tr('Hạn {0}', timeLabel(t.dueDate, tr.language, false))}{' '}
              </time>
            </>
          )}
          {t.subtasks && <> · {metrics(t.subtasks, t.workflow).percent}%</>}
        </p>
        <div className="pt-node-foot">
          <Owners task={t} lookup={lookup} />
          {!main && (
            <button
              aria-label={tr('Theo dõi liên kết của {0}', t.title)}
              title={tr('Xem các liên kết của việc này')}
              onClick={() => setCenter(t.id)}
            >
              <GitFork size={15} />
            </button>
          )}
        </div>
      </article>
    )
  }
  return (
    <section className="pt-map" aria-label={tr('Sơ đồ phụ thuộc')}>
      <div className="pt-map-tool">
        <label>
          <GitFork size={16} />
          <span className="visually-hidden">{tr('Theo dõi liên kết của việc')}</span>
          <select value={focus.id} onChange={(e) => setCenter(e.target.value)}>
            {outside && <option value={focus.id}>{focus.title}</option>}
            {tasks.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title}
              </option>
            ))}
          </select>
        </label>
        {center && (
          <button
            type="button"
            className="pt-quiet"
            aria-label={tr('Về ban đầu')}
            title={tr('Về ban đầu')}
            onClick={() => setCenter('')}
          >
            <RotateCcw size={13} />
            <span>{tr('Về ban đầu')}</span>
          </button>
        )}
      </div>
      <div className="pt-path">
        <div>
          <h3>
            {tr('Cần xong trước')} <small>{before.length}</small>
          </h3>
          <div>{before.length ? before.map((t) => node(t)) : <p>{tr('Không chờ việc khác.')}</p>}</div>
        </div>
        <ArrowRight size={18} className="pt-edge" data-connected={before.length > 0} />
        <div>
          <h3>{tr('Đang xem')}</h3>
          <div>{node(focus, true)}</div>
        </div>
        <ArrowRight size={18} className="pt-edge" data-connected={after.length > 0} />
        <div>
          <h3>
            {tr('Việc tiếp theo')} <small>{after.length}</small>
          </h3>
          <div>
            {after.length ? after.map((t) => node(t)) : <p>{tr('Không còn việc phụ thuộc.')}</p>}
          </div>
        </div>
      </div>
      <p className="pt-map-note">
        <CornerDownLeft size={14} />
        {tr('Bấm tên việc để xem chi tiết. Dùng')} <GitFork size={14} />{' '}
        {tr('để theo dõi các việc liên quan ở kỳ khác.')}
      </p>
    </section>
  )
}
