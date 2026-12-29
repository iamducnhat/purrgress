import { useLanguage } from '@/components/Language'
import CatSticker from '@/components/CatSticker'
import {
  ArrowDown,
  ArrowRight,
  Plus,
  FolderClosed,
  CheckCircle2,
  Circle,
  CircleDot,
  Hourglass,
} from 'lucide-react'
import { THEMES, type ThemeId, type Appearance } from '@/lib/themes'
import type { ProjectPlan } from '@/lib/types'
import { indexPlan } from './board/board-logic'
import { byAction, filterNames, taskState } from './board/view'
import HomePreview from './HomePreview'
import NightCover from './NightCover'
import QuickStart, { type StartProps } from './QuickStart'
import { ProgressLine } from './Progress'

type Props = StartProps & {
  onTemplates: () => void
  showExercises: boolean
  returning: boolean
  onProjects: () => void
  onNew: () => void
  onResume?: () => void
  theme: ThemeId
  mode: Appearance
  protectInput: boolean
  sample: ProjectPlan
  onSample: (taskId?: string, periodId?: string) => void
  onTheme: () => void
}
const marks = { done: CheckCircle2, ready: Circle, blocked: Hourglass, in_progress: CircleDot }

export default function Home({
  theme,
  mode,
  protectInput,
  returning,
  onProjects,
  onNew,
  onResume,
  account,
  busy,
  sample,
  onCreate,
  onImport,
  onQuick,
  signIn,
  input,
  setInput,
  onSample,
  showExercises,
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
      <CatSticker cat={current} />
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
        {returning ? (
          <>
            <p>{tr('Mở lại dự án để xem việc tiếp theo, hoặc bắt đầu với một ý tưởng mới.')}</p>
            <div className="pg-returning">
              <button type="button" className="primary-action" onClick={onProjects}>
                <FolderClosed size={17} /> {tr('Dự án của bạn')} <ArrowRight size={16} />
              </button>
              <button type="button" className="pt-quiet" aria-haspopup="dialog" onClick={onNew}>
                <Plus size={16} /> {tr('Tạo dự án')}
              </button>
              {onResume && (
                <button type="button" className="pt-link" onClick={onResume}>
                  {tr('Tiếp tục bản nháp')}
                </button>
              )}
            </div>
          </>
        ) : (
          <>
            <p>
              {tr(
                'Bắt đầu bằng một việc hoặc dán cả danh sách. Bạn có thể thêm bước duyệt sau mà vẫn giữ phần đã làm.',
              )}
            </p>
            {showExercises && (
              <a className="pg-preview-jump" href="#book">
                {tr('Thử dời hạn, xem ai bận và xác minh đóng góp')} <ArrowDown size={15} />
              </a>
            )}
            <QuickStart
              {...{
                onCreate,
                onImport,
                onQuick,
                onTemplates,
                input,
                setInput,
                signIn,
                account,
                busy,
              }}
            />
          </>
        )}
      </div>
      <div
        className="pt-sample"
        id="book"
        data-unlocked={
          showExercises && sample.tasks.some((t) => t.id === 'xac-nhan' && t.status === 'done')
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
          {showExercises ? (
            <HomePreview
              title={sample.project.name}
              open={() => onSample()}
              demo={'./?lang=' + tr.language + '&theme=' + theme + '&mode=' + mode + '&show='}
              protectInput={protectInput}
            />
          ) : (
            <>
              <div className="pt-book-body">
                <button type="button" className="pt-book-title" onClick={() => onSample()}>
                  <strong>{sample.project.name}</strong>
                  <span> {tr('{0}/{1} việc', done, tasks.length)} </span>
                </button>
                <ProgressLine done={done} total={tasks.length} label={tr('Tiến độ bảng mẫu')} />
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
              </div>
              <button type="button" className="pt-try" onClick={() => onSample()}>
                {tr('Thử bảng mẫu')} <ArrowRight size={17} />
              </button>
            </>
          )}
        </div>
      </div>
    </section>
  )
}
