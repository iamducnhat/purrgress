import { zoneName } from '@/lib/zone-name'
import {
  CalendarDays,
  CheckCheck,
  Clock3,
  Flag,
  Pencil,
  Target,
  X,
  type LucideIcon,
} from 'lucide-react'
import type { PlanMilestone, ProjectPlan } from '@/lib/types'
import type { assessWorkload } from '@/lib/workload'
import { ProgressDial, ProgressLine } from '../Progress'
import { periodLabel, timeLabel, type BoardIndex } from './board-logic'
import BoardDialog from './BoardDialog'
import Workload from './Workload'
import { TaskReference } from './Inspector'

type Actions = {
  edit?: () => void
  pending?: boolean
  close: () => void
}

export function SheetHeader({
  name,
  icon: Icon,
  close,
  edit,
  pending,
}: Actions & { name: string; icon?: LucideIcon }) {
  return (
    <div className="pt-sheet-head">
      <span className="pt-sheet-kind">
        {Icon && <Icon size={17} />}
        {name}
      </span>
      <div>
        {edit && (
          <button
            type="button"
            className="pt-quiet pt-edit-info"
            title="Sửa thông tin"
            aria-label="Sửa thông tin"
            disabled={pending}
            onClick={edit}
          >
            <Pencil size={15} />
            <span>Sửa thông tin</span>
          </button>
        )}
        <button type="button" className="pt-ghost" onClick={close} aria-label="Đóng" title="Đóng">
          <X size={20} />
        </button>
      </div>
    </div>
  )
}

type InfoProps = Actions & {
  plan: ProjectPlan
  load: ReturnType<typeof assessWorkload>
  person: (id: string, period?: string) => void
}

export default function ProjectInfo({ plan, load, person, close, ...controls }: InfoProps) {
  const { project, goals, tasks, periods } = plan
  const done = tasks.filter((t) => t.status === 'done').length
  return (
    <BoardDialog sheet title="Thông tin dự án" onClose={close}>
      <SheetHeader name="Thông tin dự án" close={close} {...controls} />
      <div className="pt-inspector pt-project-info">
        <div className="pt-description">
          <div className="pt-detail-title">
            <h2>{project.name}</h2>
            {!!tasks.length && <ProgressDial done={done} total={tasks.length} />}
          </div>
          <p>{project.objective}</p>
        </div>
        <div className="pt-project-dates">
          <span>
            <CalendarDays size={16} />
            {periodLabel(project.startDate, project.endDate)} · {periods.length} kỳ
          </span>
          <span>
            <Clock3 size={16} />
            {zoneName(project.timeZone)}
          </span>
        </div>
        <section className="pt-condition">
          <h3>
            <CheckCheck size={17} />
            Kết quả cần đạt
          </h3>
          <ol>
            {project.successCriteria.map((c, i) => (
              <li key={i}>{c}</li>
            ))}
          </ol>
        </section>
        <section className="pt-progress-goals">
          <h3>
            <Target size={17} />
            Tiến độ theo mục tiêu
          </h3>
          {goals.map((g) => {
            const group = tasks.filter((t) => t.goalId === g.id)
            const count = group.filter((t) => t.status === 'done').length
            return (
              <div key={g.id}>
                <div>
                  <strong>{g.name}</strong>
                  <span>{group.length ? count + '/' + group.length : 'Chưa có việc'}</span>
                </div>
                {!!group.length && <ProgressLine done={count} total={group.length} label={g.name} />}
                <p>{g.successCriteria}</p>
              </div>
            )
          })}
        </section>
        <Workload load={load} open={person} />
      </div>
    </BoardDialog>
  )
}

export function MilestoneInfo({
  item,
  lookup,
  close,
  open,
}: {
  item: PlanMilestone
  lookup: BoardIndex
  close: () => void
  open: (id: string) => void
}) {
  const work = item.taskIds.map((id) => lookup.byId.get(id)!)
  const done = work.filter((t) => t.status === 'done').length
  const period = lookup.periods.get(item.periodId)
  return (
    <BoardDialog sheet title={'Mốc ' + item.name} onClose={close}>
      <SheetHeader name="Mốc bàn giao" icon={Flag} close={close} />
      <div className="pt-inspector pt-project-info">
        <div className="pt-description">
          <div className="pt-detail-title">
            <h2>{item.name}</h2>
            {!!work.length && <ProgressDial done={done} total={work.length} />}
          </div>
          <div className="pt-project-dates">
            <span>
              <CalendarDays size={16} />
              {item.dueDate ? 'Hạn ' + timeLabel(item.dueDate) : 'Chưa đặt hạn'} · {period?.label}
            </span>
          </div>
        </div>
        <div className="pt-condition">
          <h3>
            <CheckCheck size={17} />
            Tiêu chí nghiệm thu
          </h3>
          <p>{item.criteria}</p>
        </div>
        <section>
          <h3>
            Công việc liên quan{' '}
            {work.length > 0 && (
              <small>
                {done}/{work.length}
              </small>
            )}
          </h3>
          {work.length ? (
            work.map((task) => <TaskReference key={task.id} item={task} lookup={lookup} open={open} />)
          ) : (
            <p className="pt-hint">Chưa có công việc liên quan.</p>
          )}
        </section>
      </div>
    </BoardDialog>
  )
}
