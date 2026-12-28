import { ArrowRight, CalendarDays, GitBranchPlus, Undo2 } from 'lucide-react'
import { useLanguage } from '@/components/Language'
import { timeLabel } from '@/components/board/board-logic'
import Tracking from '@/components/board/Tracking'
import { captionExample, scheduleTrial, sampleDays } from '@/lib/practice'
import { scheduleExample } from '@/lib/sample-plan'
import { examplePlan } from '@/lib/example-language'
import { copy } from './data'

export function Captions({
  done,
  review,
  update,
  toggle,
  href,
}: {
  done: number
  review: boolean
  update: (n: number) => void
  toggle: (value: boolean) => void
  href: string
}) {
  const t = useLanguage()
  const sample = captionExample(t, done, review)
  const { written, overall, task } = sample
  return (
    <section className="tour-sample pg-count-trial" aria-labelledby="learn-captions">
      <div className="tour-intro">
        <h2 id="learn-captions">{t('Thêm bước duyệt thì tiến độ đổi thế nào?')}</h2>
        <p>
          {t(
            'Linh viết chú thích cho 12 ảnh. Kéo thanh để ghi số ảnh đã xong, rồi thêm bước duyệt.',
          )}
        </p>
        <a className="tour-link" href={href}>
          {copy[t.language].board}
          <ArrowRight size={16} />
        </a>
      </div>
      <div className="tour-test">
        <div className="tour-task">
          <h2>{task.title}</h2>
          <output aria-label={t('Tiến độ')}>{overall}%</output>
        </div>
        <Tracking
          parts={[written]}
          heading={written.title}
          locked={false}
          pending={false}
          onProgress={(_, value) => update(value)}
        />
        {review && (
          <div className="pg-caption-steps" aria-hidden="true">
            {task.subtasks!.map((part, i) => (
              <span
                key={part.id}
                style={{ flexGrow: part.weight }}
                title={task.workflow!.nodes[i].title + ' · ' + part.weight! * 10 + '%'}
              >
                <i style={{ width: (part.value / part.steps) * 100 + '%' }} />
              </span>
            ))}
          </div>
        )}
        <p className="pg-trial-copy" role="status">
          {review
            ? t(
                'Đã viết {0}/12 chú thích. Phần viết chiếm 60% công việc khi có thêm bước duyệt, sửa và bàn giao.',
                done,
              )
            : t('Khi tạo việc của bạn, thử gõ “Đọc 20 trang” rồi chọn “Theo dõi 20 trang”.')}
        </p>
        <div className="pg-trial-choices">
          <button type="button" className="pt-quiet" onClick={() => toggle(!review)}>
            {review ? <Undo2 size={16} /> : <GitBranchPlus size={16} />}
            {review ? t('Hoàn tác') : t('Thêm bước duyệt')}
          </button>
          {review && (
            <strong>
              {sample.work}% <ArrowRight size={15} /> {overall}%
            </strong>
          )}
        </div>
      </div>
    </section>
  )
}

type Day = (typeof sampleDays)[number]
export function Dates({ day, update, href }: { day: Day; update: (n: Day) => void; href: string }) {
  const t = useLanguage()
  const plan = examplePlan(scheduleExample(), t.language)
  const { result, initial } = scheduleTrial(plan, day)
  const date = (d: string) => timeLabel(d, t.language, false)
  return (
    <section className="tour-sample pg-date-trial" aria-labelledby="learn-dates">
      <div className="tour-intro">
        <h2 id="learn-dates">{t('Nếu Linh xin phép muộn thì sao?')}</h2>
        <p>
          {t(
            'Hạn ban đầu là ngày 5 tháng 3. Chọn một ngày khác để xem những việc nào phải lùi theo.',
          )}
        </p>
        <a className="tour-link" href={href}>
          {t('Biểu đồ Gantt')}
          <ArrowRight size={16} />
        </a>
      </div>
      <div className="tour-test">
        <div className="tour-task">
          <h2>{initial.task.title}</h2>
          <CalendarDays aria-hidden size={20} />
        </div>
        <div className="pg-trial-dates" role="group" aria-label={t('Hạn')}>
          {sampleDays.map((item) => (
            <button
              key={item}
              type="button"
              aria-pressed={item === day}
              onClick={() => update(item)}
            >
              {date('2027-03-' + item)}
            </button>
          ))}
        </div>
        <div aria-live="polite">
          <div className="pg-trial-totals">
            <span>
              <strong>{result.changes.length}</strong>
              {t('Việc phải dời')}
            </span>
            <span>
              <strong>{result.milestones.length}</strong>
              {t('Mốc có thể trễ')}
            </span>
          </div>
          {result.changes.length ? (
            <ul>
              {result.changes.map(({ before, after }) => (
                <li key={before.id}>
                  <span>{before.title}</span>
                  <span>
                    <del>{date(before.dueDate!)}</del>
                    <ArrowRight size={13} />
                    {date(after.dueDate!)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="pg-trial-copy">
              {t('Chưa cần dời việc nào.')}{' '}
              {day === '05' && t('Có một ngày dự phòng trước khi chốt ảnh.')}
            </p>
          )}
        </div>
      </div>
    </section>
  )
}
