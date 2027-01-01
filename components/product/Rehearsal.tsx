'use client'
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import {
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  GitBranchPlus,
  Hourglass,
  Pause,
  Play,
  RotateCcw,
  Undo2,
  UsersRound,
  X,
} from 'lucide-react'
import { useLanguage } from '../Language'
import {
  printRun,
  deposits,
  quoteSize,
  runTime,
  screening,
  trialFrame,
  trialBoard,
  type Scene,
  type TrialFrame,
  type TrialBoard,
  type FilmMark,
} from '@/lib/rehearsal'
import { scheduleTrial } from '@/lib/practice'
import { scheduleExample } from '@/lib/sample-plan'
import { DateChoices } from '@/web/tour/DateChoices'
import { dayNumber } from '@/lib/timeline'
import BoardDialog from '../board/BoardDialog'
import NightCover from '../NightCover'
import PhotoPrint from './PhotoPrint'

export type TakeOver = (trial: TrialBoard) => void
const team = scheduleExample()
// Layout, playback and manual scrubbing all read the same five simulations.
// Don't run the scheduling engine on every animation tick.
const dates = ['05', '06', '08', '09', '10'] as const
const schedules = Object.fromEntries(dates.map((day) => [day, scheduleTrial(team, day)]))
const shifting = [
  schedules['05'].initial.task,
  ...schedules['10'].result.changes.map((c) => c.before),
]
// The simulated people are the assignees of the affected downstream tasks.
// Changes to the source alone (5 → 6 March) should show nobody waiting.
const waitingOnPrint = Object.fromEntries(
  dates.map((d) => {
    const ids = new Set(schedules[d].result.changes.flatMap((change) => change.before.assigneeIds))
    return [
      d,
      team.people
        .filter((p) => ids.has(p.id))
        .map((p) => p.name)
        .join(' · '),
    ]
  }),
)
const timelineWidth = dayNumber('2027-03-18') - dayNumber('2027-03-03') + 1
const clock = (time: number) => '0:' + String(Math.floor(time)).padStart(2, '0')
const palette = ['#793723', '#be4c23', '#dd8442', '#e4af72', '#c16b3e', '#814631']

// The same controls work during playback, on their own on Solutions, and
// while paused. A manual change owns the scene until an explicit seek/play.
function Stage({ frame, edit }: { frame: TrialFrame; edit: (next: TrialFrame) => void }) {
  const t = useLanguage()
  if (frame.scene === 'print') {
    const { paid } = frame
    return (
      <>
        <div className="pr-books" aria-hidden>
          {Array.from({ length: printRun }, (_, i) => (
            <i
              key={i}
              style={
                {
                  '--spine': palette[i % palette.length],
                  '--i': (i % 5) * 0.018 + 's',
                } as CSSProperties
              }
              data-paid={i < paid}
            />
          ))}
        </div>
        <div className="pr-deposits">
          <strong>{t('Đã đặt cọc')}</strong>
          <div className="pc-gate" role="group" aria-label={t('Bao nhiêu người đã đặt cọc?')}>
            {deposits.map((value) => (
              <button
                type="button"
                key={value}
                onClick={() => edit({ ...frame, paid: value })}
                aria-pressed={paid === value}
              >
                {value}
              </button>
            ))}
          </div>
        </div>
        <p className="pr-remaining">{t('{0} cuốn chưa ai đặt', printRun - paid)}</p>
      </>
    )
  }
  if (frame.scene === 'move') {
    const { day } = frame
    const { total, result } = schedules[day]
    const start = dayNumber('2027-03-03')
    const names: Record<string, string> = {
      'xac-nhan': t('Xin phép'),
      'chot-anh': t('Chốt ảnh'),
      chuthich: t('Chú thích'),
      'mau-trang': t('Dàn trang'),
      pdf: t('Xuất PDF'),
      'in-thu': t('In thử'),
    }
    return (
      <>
        <DateChoices short day={day} update={(next) => edit({ ...frame, day: next })} />
        <div className="pr-timeline">
          {shifting.map((task, i) => {
            const change = result.changes.find((a) => a.before.id === task.id)
            const prior = dayNumber(task.startDate!) - start
            const shift = change
              ? dayNumber(change.after.startDate!) - dayNumber(task.startDate!)
              : 0
            const width = 1 + dayNumber(i === 0 ? '2027-03-' + day : task.dueDate!) - start - prior
            const owners = task.assigneeIds
              .map((id) => team.people.find((p) => p.id === id)?.name)
              .join(' · ')
            const moved = shift !== 0 || (i === 0 && day !== '05')
            return (
              <div key={task.id}>
                <span title={owners}>{names[task.id]}</span>
                <div>
                  {moved && (
                    <s
                      aria-hidden
                      style={{
                        marginInlineStart: (prior * 100) / timelineWidth + '%',
                        width:
                          ((1 + dayNumber(task.dueDate!) - start - prior) * 100) / timelineWidth +
                          '%',
                      }}
                    />
                  )}
                  <i
                    data-shift={moved}
                    style={{
                      marginInlineStart: ((prior + shift) * 100) / timelineWidth + '%',
                      width: (width * 100) / timelineWidth + '%',
                    }}
                  />
                </div>
              </div>
            )
          })}
        </div>
        <p className="pr-outcome" aria-live="polite">
          {total === 0 ? (
            <b>{t('Lịch ban đầu')}</b>
          ) : (
            <>
              <b>{t('{0} việc đổi lịch', total)}</b>
              <span>{t('{0} mốc có thể trễ', result.milestones.length)}</span>
            </>
          )}
        </p>
      </>
    )
  }
  const writing = frame.scene === 'write'
  const max = writing ? 12 : 20
  const done = frame.count === max
  return (
    <>
      {!writing && (
        <div className="pr-first">
          <Check size={18} />
          <s>{t('Chọn công ty')}</s>
        </div>
      )}
      <label className="pr-scale">
        <span>
          <b>{writing ? t('Viết chú thích') : t('Bạn đọc báo cáo')}</b>
          <strong>
            <span>{frame.count}</span>
            <small>
              {' '}
              / {max}
              {!writing && ' ' + t('trang')}
            </small>
          </strong>
        </span>
        <input
          type="range"
          min={0}
          max={max}
          step={1}
          value={frame.count}
          style={{ '--value': (frame.count * 100) / max + '%', '--n': max } as CSSProperties}
          aria-label={writing ? t('Viết chú thích') : t('Số trang đã đọc')}
          onChange={(e) => edit({ ...frame, count: e.currentTarget.valueAsNumber })}
        />
      </label>
      {writing ? (
        <div className="pr-change">
          {frame.review && (
            <div className="pr-ripple">
              {t('Duyệt')}
              <ArrowRight size={14} />
              {t('Sửa nếu cần')}
              <ArrowRight size={14} />
              {t('Gửi bản cuối')}
            </div>
          )}
          <button
            type="button"
            className="pt-quiet"
            onClick={() => edit({ ...frame, review: !frame.review })}
          >
            {frame.review ? <Undo2 size={15} /> : <GitBranchPlus size={15} />}
            {frame.review ? t('Hoàn tác') : t('Thêm bước duyệt')}
          </button>
        </div>
      ) : (
        <div className="pr-next" data-ready={done} role="status">
          {done ? <ArrowRight size={18} /> : <Hourglass size={16} />}
          {done ? t('An có thể làm slide') : t('An chờ làm slide')}
        </div>
      )}
    </>
  )
}

type Props = {
  resume?: FilmMark
  mark?: (value: FilmMark | undefined) => void
  take: TakeOver
  scene?: Scene
  close?: () => void
  viewReport?: (count: number) => void
}
function Film({ take, scene, close, viewReport, resume, mark }: Props) {
  const t = useLanguage()
  const scenes: readonly Scene[] = scene ? [scene] : screening
  const length = scenes.length * runTime
  // On the team page the same 5 March baseline is already on the chart.
  // Start at a three-day delay to show the consequence before the first tap.
  const [seconds, seek] = useState(resume?.seconds ?? (scene === 'move' ? 2.5 : 0))
  const [playing, play] = useState(
    () =>
      !!close &&
      !resume &&
      typeof window !== 'undefined' &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  )
  const [hand, hold] = useState<TrialFrame | undefined>(resume?.hand)
  const panel = useRef<HTMLDivElement>(null)
  const [chosen, remember] = useState(
    () => new Map<Scene, { choice: TrialFrame; at: number }>(resume?.chosen),
  )
  const index = Math.min(Math.floor(seconds / runTime), scenes.length - 1)
  const current = scenes[index]
  const frame = hand ?? trialFrame(current, seconds - index * runTime)
  const labels = {
    move: t('Xin phép in ảnh'),
    write: t('Viết chú thích'),
    print: t('Có nên in đủ {0} cuốn?', printRun),
    read: t('Báo cáo tài chính'),
  }
  const label = labels[current]
  const jumps = {
    write: t('Chú thích'),
    move: t('Xin phép'),
    print: t('Số bản in'),
    read: labels.read,
  }
  function stop() {
    play(false)
  }
  function jump(to: number) {
    stop()
    hold(undefined)
    seek(Math.max(0, Math.min(length, to)))
  }
  function sceneAt(next: number) {
    const scene = scenes[next]
    const seen = chosen.get(scene)
    stop()
    seek(seen?.at ?? next * runTime)
    hold(seen?.choice)
  }
  function interact(choice: TrialFrame) {
    stop()
    remember((previous) => new Map(previous).set(current, { choice, at: seconds }))
    hold(choice)
  }
  function toggle() {
    if (playing) return stop()
    if (seconds >= length || hand) {
      remember((previous) => {
        if (!hand) return new Map()
        const next = new Map(previous)
        next.delete(current)
        return next
      })
      jump(hand ? index * runTime : 0)
    }
    play(true)
  }
  useEffect(() => {
    if (!playing) return
    let last = performance.now()
    const timer = window.setInterval(() => {
      const now = performance.now()
      const advance = Math.min(0.25, (now - last) / 1000)
      last = now
      seek((s) => Math.min(length, s + advance))
    }, 65)
    function pauseHidden() {
      if (document.hidden) play(false)
    }
    const sight = new IntersectionObserver(([item]) => {
      if (!item.isIntersecting) play(false)
    })
    if (panel.current) sight.observe(panel.current)
    document.addEventListener('visibilitychange', pauseHidden)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', pauseHidden)
      sight.disconnect()
    }
  }, [playing, length])
  const ended = seconds >= length
  const running = playing && !ended
  useLayoutEffect(() => {
    if (!mark) return
    // A finished film starts over. A visitor's own choices stay paused.
    mark(ended && !hand && !chosen.size ? undefined : { seconds, hand, scene, chosen })
  }, [mark, seconds, hand, ended, scene, chosen])
  useEffect(() => {
    if (!ended || !playing) return
    const id = requestAnimationFrame(() => play(false))
    return () => cancelAnimationFrame(id)
  }, [ended, playing])
  const title = ended || hand ? t('Phát lại') : running ? t('Tạm dừng') : t('Phát')
  return (
    <div
      className="pr-film"
      data-reel={scene ? undefined : true}
      ref={panel}
      data-scene={current}
      data-playing={running}
    >
      {(close || current !== 'move') && (
        <div className="pr-caption">
          <strong>{current === 'write' ? t('In {0} cuốn sách ảnh', printRun) : label}</strong>
          {!scene && (
            <span className="pr-position">
              {index + 1}/{scenes.length}
            </span>
          )}
          {close && (
            <button type="button" className="pt-ghost" onClick={close} aria-label={t('Đóng')}>
              <X size={18} />
            </button>
          )}
        </div>
      )}
      {!scene && (
        <div className="pr-jumps" role="group" aria-label={t('Chọn cảnh')}>
          {scenes.map((part, i) => (
            <button
              type="button"
              key={part}
              aria-pressed={part === current}
              onClick={() => {
                if (part === current) stop()
                else sceneAt(i)
              }}
            >
              {jumps[part]}
            </button>
          ))}
        </div>
      )}
      {current !== 'read' && (
        <div
          className="pr-cover"
          aria-hidden
          style={
            {
              '--train': 50 + Math.min(1, Math.max(0, seconds / length)) * 495 + 'px',
            } as CSSProperties
          }
        >
          {scene ? <NightCover spread /> : <PhotoPrint frame={frame} />}
        </div>
      )}
      <div
        key={current}
        className="pr-scene"
        onPointerDownCapture={stop}
        onFocusCapture={stop}
        onKeyDownCapture={stop}
      >
        <Stage frame={frame} edit={interact} />
      </div>
      <div className="pr-scrub">
        <button type="button" className="pr-play" aria-label={title} title={title} onClick={toggle}>
          {hand || ended ? (
            <RotateCcw size={16} />
          ) : running ? (
            <Pause size={16} fill="currentColor" />
          ) : (
            <Play size={16} fill="currentColor" />
          )}
        </button>
        <div className="pr-track">
          <input
            aria-label={t('Tua bản mẫu')}
            type="range"
            min={0}
            step={0.1}
            max={length}
            value={seconds}
            aria-valuetext={label + ' · ' + clock(seconds) + ' / ' + clock(length)}
            onPointerDown={stop}
            onKeyDown={stop}
            onChange={(e) => jump(e.currentTarget.valueAsNumber)}
            style={
              { '--value': (seconds * 100) / length + '%', '--n': scenes.length } as CSSProperties
            }
          />
        </div>
        <span>
          {!scene && <>{clock(seconds)} / </>}
          {clock(length)}
        </span>
        {!scene && (
          <div>
            <button
              type="button"
              aria-label={
                t('Quay lại') + ' · ' + labels[scenes[(index + scenes.length - 1) % scenes.length]]
              }
              onClick={() => sceneAt((index + scenes.length - 1) % scenes.length)}
            >
              <ChevronLeft size={16} />
            </button>
            <button
              type="button"
              aria-label={t('Tiếp theo') + ' · ' + labels[scenes[(index + 1) % scenes.length]]}
              onClick={() => sceneAt((index + 1) % scenes.length)}
            >
              <ChevronRight size={16} />
            </button>
          </div>
        )}
      </div>
      <div className="pr-take">
        {frame.scene === 'read' && viewReport ? (
          <button
            type="button"
            className="pt-link"
            onFocus={stop}
            onPointerDown={stop}
            onClick={() => viewReport(frame.count)}
          >
            {t('Xem đóng góp')}
          </button>
        ) : (
          <small>
            {frame.scene === 'print' ? (
              t('Hỏi giá {0} và {1} cuốn', quoteSize(frame.paid), printRun)
            ) : frame.scene === 'write' && frame.review ? (
              t('Giữ nguyên {0}/12', frame.count)
            ) : frame.scene === 'move' ? (
              waitingOnPrint[frame.day] ? (
                <span className="pr-waiting" title={t('Người cần đổi lịch')}>
                  <UsersRound size={16} aria-label={t('Người cần đổi lịch')} />
                  {waitingOnPrint[frame.day]}
                </span>
              ) : (
                t('Chọn ngày duyệt')
              )
            ) : hand || ended ? (
              t('Thử trên bảng mẫu')
            ) : (
              t('Thử kéo thanh tiến độ')
            )}
          </small>
        )}
        <button
          type="button"
          className="primary-action"
          onPointerDown={stop}
          onFocus={stop}
          onClick={() => {
            stop()
            take({
              ...trialBoard(t, frame),
              film: { scene, seconds, hand, chosen: new Map(chosen) },
            })
            close?.()
          }}
        >
          {t('Dùng ngay')}
          <ArrowRight size={16} />
        </button>
      </div>
    </div>
  )
}

// A visitor can step into a film from the hero, or interact with a
// single, stationary example without ever opening a dialog.
export default function Rehearsal(props: Props) {
  const t = useLanguage()
  return props.close ? (
    <BoardDialog title={t('Xem thử')} onClose={props.close}>
      <Film {...props} />
    </BoardDialog>
  ) : (
    <Film {...props} />
  )
}
