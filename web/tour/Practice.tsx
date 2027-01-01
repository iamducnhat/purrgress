import { ArrowRight, CalendarDays, GitBranchPlus, Undo2 } from 'lucide-react'
import { useLanguage } from '@/components/Language'
import { useState } from 'react'
import { PageTurn } from '@/components/board/PageTurn'
import { timeLabel } from '@/components/board/board-logic'
import Tracking from '@/components/board/Tracking'
import { captionExample, scheduleTrial, sampleDays } from '@/lib/practice'
import { scheduleExample } from '@/lib/sample-plan'
import { examplePlan } from '@/lib/example-language'
import { copy } from './data'
import { DateChoices } from './DateChoices'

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
        <a className="tour-link" href={href}>
          {copy[t.language].board}
          <ArrowRight size={16} />
        </a>
      </div>
      <div className="tour-test">
        <div className="tour-task">
          <h2 id="learn-captions">{task.title}</h2>
          <output aria-label={t('Tiến độ')}>{overall}%</output>
        </div>
        <Tracking
          parts={[written]}
          heading={written.title}
          compactTitle={t('Viết chú thích')}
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
        {review&&<p className="pg-trial-copy" role="status">{t('Viết chú thích chiếm 60%.')}</p>}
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
  const { result, initial, total } = scheduleTrial(plan, day)
  const date = (d: string) => timeLabel(d, t.language, false)
  const [active,select]=useState(0)
  const edits=total ? [{before:initial.task, after:{dueDate:'2027-03-'+day}},...result.changes] : []
  const index=Math.min(active,edits.length-1)
  const change=edits[index]
  return (
    <section className="tour-sample pg-date-trial" aria-labelledby="learn-dates">
      <div className="tour-intro">
        <a className="tour-link" href={href}>
          {t('Biểu đồ Gantt')}
          <ArrowRight size={16} />
        </a>
      </div>
      <div className="tour-test">
        <div className="tour-task">
          <h2 id="learn-dates">{t('Xin phép')} · {date(initial.task.dueDate!)}</h2>
          <CalendarDays aria-hidden size={20} />
        </div>
        <DateChoices short day={day} update={next=>{select(0);update(next)}} />
        <div aria-live="polite">
          <div className="pg-trial-totals">
            <span>
              <strong>{total}</strong>
              {t('Tổng số việc đổi lịch')}
            </span>
            <span>
              <strong>{result.milestones.length}</strong>
              {t('Mốc có thể trễ')}
            </span>
          </div>
          {change ? (
            <>
            <ul>
              <li>
                <span>{change.before.title}</span>
                <span>
                  <del>{date(change.before.dueDate!)}</del>
                  <ArrowRight size={13} />
                  {date(change.after.dueDate!)}
                </span>
              </li>
            </ul>
            <PageTurn index={index} pages={edits.map((_,first)=>({first}))} total={edits.length} move={select}/>
            </>
          ) : (
            <p className="pg-trial-copy">{t('Có một ngày dự phòng trước khi chốt ảnh.')}</p>
          )}
        </div>
      </div>
    </section>
  )
}
