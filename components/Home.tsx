import { tabHref } from '@/lib/browser-storage'
import { useLanguage } from '@/components/Language'
import CatSticker from '@/components/CatSticker'
import {
  ArrowDown,
  ArrowRight,
  Plus,
  BookOpen,
  FileUp,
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
import { ProgressLine } from './Progress'

type Props = {
  onImport: () => void
  signedIn: boolean
  quickDraft: boolean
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
  signedIn,
  quickDraft,
  sample,
  onImport,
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
        <p>
          {returning
            ? tr('Mở lại dự án để xem việc tiếp theo, hoặc bắt đầu với một ý tưởng mới.')
            : tr('Xem việc nào làm được ngay, ai đang chờ và điều gì thay đổi nếu bạn dời hạn.')}
        </p>
        <div className="pg-returning">
          {returning && (
            <button type="button" className="primary-action" onClick={onProjects}>
              <FolderClosed size={17} /> {tr('Dự án của bạn')} <ArrowRight size={16} />
            </button>
          )}
          <button type="button" className={returning ? 'pt-quiet' : 'primary-action'}
            aria-haspopup="dialog" onClick={onNew}>
            <Plus size={17} /> {quickDraft ? tr('Tiếp tục tạo dự án') : tr('Tạo dự án')}
          </button>
          {onResume && (
            <button type="button" className="pt-link" onClick={onResume}>
              {tr('Tiếp tục bản nháp')}
            </button>
          )}
          {!returning && (
            <button type="button" className="pt-quiet" onClick={onImport}>
              <FileUp size={17} /> {tr('Nhập kế hoạch')}
            </button>
          )}
        </div>
        <div className="pg-start-links">
          {returning && (
            <button type="button" className="pt-link" onClick={onImport}>
              <FileUp size={16} /> {tr('Nhập kế hoạch')}
            </button>
          )}
          <button type="button" className="pt-link" onClick={onTemplates}>
            <BookOpen size={16} /> {tr('Thư viện mẫu')}
          </button>
          {!signedIn && !returning && <span>{tr('Không cần đăng nhập để tạo dự án.')}</span>}
        </div>
        {showExercises && (
          <a className="pg-preview-jump" href="#book">
            {tr('Thử dời hạn, xem ai bận và xác minh đóng góp')} <ArrowDown size={15} />
          </a>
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
              demo={tabHref('./?lang=' + tr.language + '&theme=' + theme + '&mode=' + mode) + '&show='}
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
