import CatSticker from '@/components/CatSticker'
import {
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Circle,
  CircleDot,
  FileJson2,
  Hourglass,
} from 'lucide-react'
import { THEMES, type ThemeId } from '@/lib/themes'
import type { ProjectPlan } from '@/lib/types'
import { indexPlan } from './board/board-logic'
import { byAction, filterNames, taskState } from './board/view'
import NightCover from './NightCover'
import { ProgressLine } from './Progress'

type Props = {
  theme: ThemeId
  sample: ProjectPlan
  onCreate: (name: string) => void
  onImport: () => void
  onSample: (taskId?: string, periodId?: string) => void
  onTheme: () => void
}
const marks = { done: CheckCircle2, ready: Circle, blocked: Hourglass, in_progress: CircleDot }

export default function Home({ theme, sample, onCreate, onImport, onSample, onTheme }: Props) {
  const current = THEMES.find((t) => t.id === theme) ?? THEMES[1]
  const index = indexPlan(sample)
  const tasks = byAction(sample.tasks, index, true)
  const done = tasks.filter((t) => t.status === 'done').length
  // Preview one line of work, including its hand-off where possible.
  const first = tasks.find((t) => t.status !== 'done') ?? tasks[0]
  const after =
    first &&
    (index.next.get(first.id)?.find((t) => t.status !== 'done') ?? tasks.find((t) => t.id !== first.id))
  return (
    <section className="pt-welcome">
      <div className="pt-hello">
        <h1>
          Bạn đang làm
          <br />
          dự án gì?
        </h1>
        <p>Tự chia việc hoặc nhờ AI bạn đang dùng lập kế hoạch. Theo dõi tiến độ và xem ai đang chờ ai.</p>
        <form
          className="pt-project-start"
          onSubmit={(event) => {
            event.preventDefault()
            onCreate(String(new FormData(event.currentTarget).get('name') ?? '').trim())
          }}
        >
          <label htmlFor="home-name">Tên dự án</label>
          <div>
            <input
              name="name"
              id="home-name"
              maxLength={160}
              placeholder="Mở tiệm bánh cuối tuần"
              autoComplete="off"
            />
            <button className="primary-action" type="submit">
              Tạo dự án <ArrowRight size={17} />
            </button>
          </div>
        </form>
        <button type="button" className="pt-bring" onClick={onImport}>
          <FileJson2 size={20} />
          <strong>Nhập JSON</strong>
          <span>Lấy hướng dẫn cho AI, thả tệp hoặc dán kết quả</span>
          <ArrowUpRight size={16} />
        </button>
      </div>
      <div className="pt-sample">
        <div className="pt-book">
          <button
            className="pt-cover"
            type="button"
            onClick={() => onSample()}
            aria-label={'Mở bảng mẫu ' + sample.project.name}
          >
            <NightCover />
          </button>
          <button
            className="pt-perch"
            type="button"
            onClick={onTheme}
            aria-label={'Đổi giao diện ' + current.name}
            aria-haspopup="dialog"
            title="Chọn giao diện"
          >
            <CatSticker cat={current} />
          </button>
          <div className="pt-book-body">
            <button type="button" className="pt-book-title" onClick={() => onSample()}>
              <strong>{sample.project.name}</strong>
              <span>
                {done}/{tasks.length} việc
              </span>
            </button>
            <ProgressLine done={done} total={tasks.length} label="Tiến độ bảng mẫu" />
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
                    <span>{filterNames[state]}</span>
                  </button>
                )
              })}
            </div>
          </div>
          <button type="button" className="pt-try" onClick={() => onSample()}>
            Thử một dự án mẫu <ArrowRight size={17} />
          </button>
        </div>
      </div>
    </section>
  )
}
