import { useState } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Check,
  GitBranchPlus,
  MessageCircleQuestion,
  ShieldCheck,
  Undo2,
  Users,
} from 'lucide-react'
import { captionExample, scheduleTrial } from '@/lib/practice'
import { examplePlan } from '@/lib/example-language'
import { scheduleExample, SAMPLE_PLAN } from '@/lib/sample-plan'
import { duration } from '@/lib/duration'
import { timeLabel } from '@/lib/calendar-format'
import { assessWorkload } from '@/lib/workload'
import { reviewChoice, reviewReceipt } from '@/lib/report-trial'
import { usePractice } from '@/web/tour/PracticeState'
import { DateChoices } from '@/web/tour/DateChoices'
import { PeerStrength } from './evidence/Receipt'
import Tracking from './board/Tracking'
import { useLanguage } from './Language'

export function WorkflowPreview() {
  const t = useLanguage()
  const { captions, setCaptions, reviewCaptions, addReview } = usePractice()
  const { task, written } = captionExample(t, captions, reviewCaptions)
  return (
    <>
      <Tracking
        parts={[written]}
        heading={written.title}
        compactTitle={task.title}
        locked={false}
        pending={false}
        onProgress={(_, count) => setCaptions(count)}
      />
      <div className="pg-book-workflow" data-review={reviewCaptions}>
        <div role="status">
          {reviewCaptions ? (
            <>
              <strong>{t('Giữ nguyên {0}/12 chú thích đã viết.', captions)}</strong>
              <div className="pg-book-steps">
                {t('Duyệt')} <ArrowRight size={13} aria-hidden />
                <span>{t('Sửa nếu cần')}</span> <ArrowRight size={13} aria-hidden />
                {t('Gửi bản cuối')}
              </div>
            </>
          ) : (
            t('Nhóm duyệt trước khi in. Chỉ sửa khi có góp ý.')
          )}
        </div>
        <button className="pt-quiet" type="button" onClick={() => addReview(!reviewCaptions)}>
          {reviewCaptions ? <Undo2 size={15} /> : <GitBranchPlus size={15} />}
          {reviewCaptions ? t('Hoàn tác') : t('Thêm bước duyệt')}
        </button>
      </div>
    </>
  )
}

export function SchedulePreview() {
  const t = useLanguage()
  const { day, pickDay } = usePractice()
  const { initial, total, result } = scheduleTrial(examplePlan(scheduleExample(), t.language), day)
  return (
    <>
      <div>
        <strong>{initial.task.title}</strong>
        <small className="pg-original-date">
          {t(
            'Hạn ban đầu {0}. Dời cả những việc phải chờ.',
            timeLabel(initial.task.dueDate!, t.language, false),
          )}
        </small>
      </div>
      <DateChoices day={day} update={pickDay} />
      <div role="status" className="pg-book-outcome">
        <span>
          {t('Tổng số việc đổi lịch')} <b>{total}</b>
        </span>
        <span>
          {t('Mốc có thể trễ')} <b>{result.milestones.length}</b>
        </span>
      </div>
    </>
  )
}

export function WorkloadPreview({ tasks }: { tasks?: typeof SAMPLE_PLAN.tasks }={}) {
  const t = useLanguage()
  const plan = examplePlan(SAMPLE_PLAN, t.language)
  const { rows } = assessWorkload(tasks ? {...plan,tasks} : plan)
  const people = rows.filter(row=>row.assignments.length>0).map(({ person, assignments }) => ({
    person,
    minutes: assignments.reduce((sum, a) => sum + a.minutes, 0),
  }))
  const longest = Math.max(1, ...people.map((row) => row.minutes))
  return (
    <>
      <strong>{tasks?t('Giờ dự kiến'):t('Ai cần nhiều thời gian nhất?')}</strong>
      <ul className="pg-book-load">
        {people.map(({ person, minutes }) => (
          <li key={person.id}>
            <span>{person.name}</span>
            <i aria-hidden>
              <i style={{ width: (minutes / longest) * 100 + '%' }} />
            </i>
            <b>{duration(minutes, t.language)}</b>
          </li>
        ))}
      </ul>
      <small>{t('Chia đều giờ làm chung.')}</small>
    </>
  )
}

export function ProofPreview() {
  const t = useLanguage()
  const { review, setReview } = usePractice()
  const item = reviewReceipt(t, review.votes)
  return (
    <>
      <div className="pg-book-receipt">
        <strong>
          {item.actor.name} · {item.changes[0].title}
        </strong>
        <span role="status">
          <PeerStrength item={item} />
        </span>
      </div>
      <p>{item.note}</p>
      <div className="pg-book-checks">
        {(
          [
            ['An', 'confirm', Check, t('An xác nhận')],
            ['Nam', 'question', MessageCircleQuestion, t('Nam hỏi lại')],
          ] as const
        ).map(([name, decision, Icon, label]) => (
          <button
            key={name}
            type="button"
            className="pt-quiet"
            aria-pressed={item.checks.some((c) => c.actor.key === name && c.decision === decision)}
            onClick={() =>
              setReview({ view: null, votes: reviewChoice(review.votes, name, decision) })
            }
          >
            <Icon size={15} /> {label}
          </button>
        ))}
      </div>
    </>
  )
}

export default function HomePreview({
  title,
  open,
  demo,
  protectInput,
}: {
  title: string
  open: () => void
  demo: string
  protectInput: boolean
}) {
  const t = useLanguage()
  const {
    lesson,
    pickLesson,
    day,
    pickDay,
    captions,
    reviewCaptions,
    review,
    setReview,
    bookTab: active,
    pickBookTab: select,
  } = usePractice()
  const tabs = [
    ['captions', GitBranchPlus, t('Quy trình')],
    ['dates', CalendarDays, t('Thử lịch')],
    ['workload', Users, t('Khối lượng')],
    ['proof', ShieldCheck, t('Đóng góp')],
  ] as const
  const [triedDates, setTriedDates] = useState(lesson === 'dates')
  const actions = {
    captions: [
      t('Mở công việc mẫu'),
      demo + 'captions&captions=' + captions + (reviewCaptions ? '&withReview=1' : '') + '#demo',
    ],
    dates: [t('Thử trên biểu đồ Gantt'), demo + 'gantt&shift=' + day + '#demo'],
    workload: [t('Xem phân bổ thời gian'), demo + 'workload#demo'],
    proof: [t('Xem báo cáo đóng góp'), '#practice'],
  }
  const [label, href] = actions[active]
  return (
    <>
      <div className="pt-book-body pg-book-preview">
        <button type="button" className="pt-book-title" onClick={open}>
          <strong>{title}</strong>
          <span>
            {t('Bảng mẫu')} <ArrowUpRight size={14} aria-hidden />
          </span>
        </button>
        <div className="pg-book-tabs" role="group" aria-label={t('Thử một việc')}>
          {tabs.map(([key, Icon, text]) => (
            <button
              type="button"
              key={key}
              aria-pressed={key === active}
              aria-controls="pg-book-body"
              onClick={() => {
                if (key === 'dates' && !triedDates) {
                  if (day === '05' && lesson !== 'dates') pickDay('08')
                  setTriedDates(true)
                }
                if (key !== 'workload') pickLesson(key)
                select(key)
              }}
            >
              <Icon size={15} aria-hidden />
              {text}
            </button>
          ))}
        </div>
        <div id="pg-book-body" className="pg-book-exercise">
          {active === 'captions' && <WorkflowPreview />}
          {active === 'dates' && <SchedulePreview />}
          {active === 'workload' && <WorkloadPreview />}
          {active === 'proof' && <ProofPreview />}
        </div>
      </div>
      <a
        className="pt-try"
        href={href}
        target={protectInput && active !== 'proof' ? '_blank' : undefined}
        rel="noopener noreferrer"
        onClick={(event) => {
          if (
            active !== 'proof' ||
            event.ctrlKey ||
            event.metaKey ||
            event.altKey ||
            event.shiftKey
          )
            return
          pickLesson('proof')
          setReview({ ...review, view: 'masked' })
        }}
      >
        {label} <ArrowRight size={17} />
      </a>
    </>
  )
}
