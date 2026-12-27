import { useLanguage } from '@/components/Language'
import TabbyDrawing from './TabbyDrawing'
import CatSticker from '@/components/CatSticker'
import { ArrowRight, CheckCircle2, Circle, CircleDot, Hourglass } from 'lucide-react'
import { THEMES, type ThemeId } from '@/lib/themes'
import type { ProjectPlan } from '@/lib/types'
import { indexPlan } from './board/board-logic'
import { byAction, filterNames, taskState } from './board/view'
import SampleStep from './SampleStep'
import NightCover from './NightCover'
import QuickStart, { type StartProps } from './QuickStart'
import { ProgressLine } from './Progress'

type Props = StartProps & {
  onTemplates: () => void
  onPreview?: (approved: boolean) => void
  theme: ThemeId
  sample: ProjectPlan
  onSample: (taskId?: string, periodId?: string) => void
  onTheme: () => void
}
const marks = { done: CheckCircle2, ready: Circle, blocked: Hourglass, in_progress: CircleDot }

export default function Home({
  theme,
  sample,
  onCreate,
  onImport,
  onQuick,
  input,
  setInput,
  onSample,
  onPreview,
  onTemplates,
  onTheme,
}: Props) {
  const tr = useLanguage()
  const current = THEMES.find((t) => t.id === theme) ?? THEMES[1]
  const index = indexPlan(sample)
  const tasks = byAction(sample.tasks, index, true)
  const done = tasks.filter((t) => t.status === 'done').length
  // Preview one line of work, including its hand-off where possible.
  const first = tasks.find((t) => t.status !== 'done') ?? tasks[0]
  const after =
    first &&
    (index.next.get(first.id)?.find((t) => t.status !== 'done') ??
      tasks.find((t) => t.id !== first.id))
  const perch = (
    <button
      className="pt-perch"
      type="button"
      onClick={onTheme}
      aria-label={tr('Đổi giao diện {0}', current.name)}
      aria-haspopup="dialog"
      title={tr('Chọn giao diện')}
    >
      {current.id === 'tabby-cat' ? (
        <TabbyDrawing awake={done > 1} />
      ) : (
        <CatSticker cat={current} />
      )}
    </button>
  )
  return (
    <section className="pt-welcome">
      <div className="pt-hello">
        <div className="pg-greeting">
          <h1>
            {tr('Bạn đang làm')} <br />
            {tr('dự án gì?')}
          </h1>
          {perch}
        </div>
        <p>
          {tr(
            'Đặt tên dự án rồi thêm việc trong lúc làm. Nếu đã có danh sách, bạn có thể dán vào đây.',
          )}
        </p>
        <QuickStart {...{ onCreate, onImport, onQuick, onTemplates, input, setInput }} />
      </div>
      <div
        className="pt-sample"
        data-unlocked={
          !!onPreview && sample.tasks.some((t) => t.id === 'xac-nhan' && t.status === 'done')
        }
      >
        <div className="pt-book">
          <button
            className="pt-cover"
            type="button"
            onClick={() => onSample()}
            aria-label={tr('Mở bảng mẫu {0}', sample.project.name)}
          >
            <NightCover />
          </button>
          {perch}
          <div className="pt-book-body">
            <button type="button" className="pt-book-title" onClick={() => onSample()}>
              <strong>{sample.project.name}</strong>
              <span> {tr('{0}/{1} việc', done, tasks.length)} </span>
            </button>
            <ProgressLine done={done} total={tasks.length} label={tr('Tiến độ bảng mẫu')} />
            {onPreview ? (
              <SampleStep sample={sample} onChange={onPreview} />
            ) : (
              <div className="pt-peek">
                {[first, after].map((t) => {
                  if (!t) return null
                  const state = taskState(t, index),
                    Icon = marks[state]
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => onSample(t.id, t.periodId)}
                      title={t.title}
                      aria-haspopup="dialog"
                    >
                      <Icon size={16} />
                      <strong>{t.title}</strong>
                      <span>{tr.message(filterNames[state])}</span>
                    </button>
                  )
                })}
              </div>
            )}
          </div>
          <button type="button" className="pt-try" onClick={() => onSample()}>
            {tr('Thử một dự án mẫu')} <ArrowRight size={17} />
          </button>
        </div>
      </div>
    </section>
  )
}
