import type { ReactNode } from 'react'
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Circle,
  CircleDot,
  FileUp,
  FolderClosed,
  Hourglass,
  Play,
  Plus,
} from 'lucide-react'
import { THEMES, type ThemeId } from '@/lib/themes'
import type { ProjectPlan } from '@/lib/types'
import { useLanguage } from './Language'
import { indexPlan } from './board/board-logic'
import { taskState, taskStateLabels } from './board/view'
import CatSticker from './CatSticker'
import NightCover from './NightCover'
import { ProgressLine } from './Progress'

type Props = {
  onImport: () => void
  quickDraft: boolean
  onTemplates: () => void
  returning: boolean
  onProjects: () => void
  onNew: () => void
  film: () => void
  onResume?: () => void
  onResumeTrial?: () => void
  theme: ThemeId
  sample: ProjectPlan
  onSample: (task?: string, period?: string) => void
  onTheme: () => void
  discover?: ReactNode
}
const marks = { done: CheckCircle2, ready: Circle, blocked: Hourglass, in_progress: CircleDot }

export default function Home({
  returning,
  onProjects,
  onNew,
  film,
  onResume,
  onResumeTrial,
  quickDraft,
  onImport,
  onTemplates,
  theme,
  sample,
  onSample,
  onTheme,
  discover,
}: Props) {
  const tr = useLanguage()
  const cat = THEMES.find((t) => t.id === theme) ?? THEMES[0]
  // Keep the same two real tasks in view when the demo unlocks the second.
  // Sorting by the next action here would replace the handoff with another task.
  const index = indexPlan(sample)
  const { tasks } = sample
  const done = tasks.filter((t) => t.status === 'done').length
  const first = index.byId.get('xac-nhan') ?? tasks.find((t) => t.status !== 'done') ?? tasks[0]
  const after = first && (index.next.get(first.id)?.[0] ?? tasks.find((t) => t.id !== first.id))
  const open = () => onSample()
  const demo = (
    <button
      type="button"
      className={returning ? 'pt-link pc-play' : 'pt-quiet pc-play'}
      aria-haspopup="dialog"
      onClick={film}
    >
      <Play size={15} fill="currentColor" /> {tr('Xem demo')} {!returning && <span>0:24</span>}
    </button>
  )
  return (
    <section className="pt-welcome pc-opening">
      <div className="pt-hello">
        <h1>
          {tr('Bạn đang làm')} <span>{tr('dự án gì?')}</span>
        </h1>
        <p>
          <span className="pt-wide-lead">
            {tr('Chia việc, theo dõi tiến độ và biết ai phải chờ khi một việc bị chậm.')}
          </span>
          <span className="pt-mobile-lead">
            {tr('Chia việc, theo dõi tiến độ và xem ai đang chờ ai.')}
          </span>
        </p>
        <div className="pg-returning">
          {returning && (
            <button type="button" className="primary-action" onClick={onProjects}>
              <FolderClosed size={16} /> {tr('Dự án của bạn')} <ArrowRight size={16} />
            </button>
          )}
          <button
            type="button"
            className={returning ? 'pt-quiet' : 'primary-action'}
            aria-haspopup="dialog"
            onClick={onNew}
          >
            <Plus size={16} /> {quickDraft ? tr('Tiếp tục tạo dự án') : tr('Tạo dự án')}
          </button>
          {!returning && demo}
        </div>
        <div className="pg-start-links">
          {returning && demo}
          {onResume && (
            <button type="button" className="pt-link" onClick={onResume}>
              {tr('Tiếp tục bản nháp')} <ArrowRight size={15} />
            </button>
          )}
          {onResumeTrial && (
            <button type="button" className="pt-link" onClick={onResumeTrial}>
              {tr('Tiếp tục bản thử')} <ArrowRight size={15} />
            </button>
          )}
          <button type="button" className="pt-link" onClick={onImport}>
            <FileUp size={16} /> {tr('Dán danh sách')}
          </button>
          <button type="button" className="pt-link" onClick={onTemplates}>
            <BookOpen size={16} /> {tr('Thư viện mẫu')}
          </button>
        </div>
        {discover}
      </div>
      <div className="pt-sample">
        <div className="pt-book">
          <button
            type="button"
            className="pt-cover"
            onClick={open}
            aria-label={tr('Mở bảng mẫu {0}', sample.project.name)}
          >
            <NightCover />
          </button>
          <button
            type="button"
            className="pt-perch"
            onClick={onTheme}
            title={tr('Chọn giao diện')}
            aria-label={tr('Đổi giao diện {0}', cat.name)}
            aria-haspopup="dialog"
          >
            <CatSticker cat={cat} />
          </button>
          <div className="pt-book-body">
            <div className="pt-book-title">
              <strong>{sample.project.name}</strong>
              <span>{tr('Đã xong {0}/{1}', done, tasks.length)}</span>
            </div>
            <ProgressLine label={tr('Tiến độ bảng mẫu')} done={done} total={tasks.length} />
            <div className="pt-peek">
              {[first, after].map((task) => {
                if (!task) return null
                const state = taskState(task, index)
                const Icon = marks[state]
                return (
                  <button
                    key={task.id}
                    type="button"
                    onClick={() => onSample(task.id, task.periodId)}
                    aria-haspopup="dialog"
                    data-state={state}
                  >
                    <Icon size={16} aria-hidden />
                    <strong>{task.title}</strong>
                    <span>{tr.message(taskStateLabels[state])}</span>
                    <ChevronRight size={15} aria-hidden />
                  </button>
                )
              })}
            </div>
          </div>
          <button type="button" className="pt-try" onClick={open}>
            {tr('Mở dự án mẫu')} <ArrowRight size={17} />
          </button>
        </div>
      </div>
    </section>
  )
}
