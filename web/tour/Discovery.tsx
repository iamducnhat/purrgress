'use client'

import { tabHref } from '@/lib/browser-storage'
import { useEffect, useState, useRef, type ReactNode } from 'react'
import {
  Compass,
  BookOpen,
  Route,
  ArrowRight,
  ArrowUpRight,
  Download,
  Moon,
  RotateCcw,
  Sun,
} from 'lucide-react'
import { useLanguage } from '@/components/Language'
import { TOUR_PATH, TOUR_RESOURCES } from '@/lib/public-links'
import CatSticker from '@/components/CatSticker'
import AppearanceSwitcher from '@/components/AppearanceSwitcher'
import { download } from '@/components/Files'
import Tracking from '@/components/board/Tracking'
import ActivityHistory from '@/components/board/ActivityHistory'
import { activityData } from '@/components/board/activity-data'
import { indexPlan, timeLabel } from '@/components/board/board-logic'
import { photoActivity, permissionExample, progressExample, SAMPLE_PLAN } from '@/lib/sample-plan'
import { examplePlan } from '@/lib/example-language'
import { advance, metrics, replaceTask } from '@/lib/subtasks'
import { dualCoat, THEMES, type Appearance, type ThemeId } from '@/lib/themes'
import { copy, priorities } from './data'
import { hostedCopy } from '@/lib/hosted/copy'
import { printSizes } from '@/lib/print-trial'
import { trialParameters } from '@/lib/report-trial'
import SampleStep from '@/components/SampleStep'
import { usePractice } from './PracticeState'
import type { ReportReturn } from '@/components/evidence/ReportView'
import { CheckTrial, PrintTrial } from './Lessons'
import { Captions, Dates } from './Practice'
import { WorkloadPreview } from '@/components/HomePreview'
import { PageTurn } from '@/components/board/PageTurn'
import FocusPanel, { leavePanel } from '@/components/board/FocusPanel'
import { practiceKeys } from '@/lib/site-navigation'

const topics = [
  'practice',
  'features',
  'people',
  'changes',
  'planning',
  'everyday',
  'hosting',
  'future',
] as const
type Panel = (typeof topics)[number] | 'directory' | 'more' | 'templates'
const atPanel = (book = false) =>
  book && typeof location !== 'undefined' && location.hash === '#book'
    ? ('practice' as const)
    : topics.find((id) => typeof location !== 'undefined' && location.hash === '#' + id)

const example = progressExample()!
const defaultPaper = example.plan.tasks.find((task) => task.id === example.taskId)!
const defaultSteps = defaultPaper.subtasks!.map((part) => part.value).join(',')

function TourPhoto({
  caption,
  src,
  alt,
  height,
}: {
  caption: string
  src: string
  alt: string
  height: number
}) {
  return (
    <figure>
      <figcaption>{caption}</figcaption>
      <a href={src} target="_blank" rel="noopener noreferrer">
        {/* eslint-disable-next-line @next/next/no-img-element -- Local capture in the standalone static site. */}
        <img src={src} width={580} height={height} loading="lazy" alt={alt} />
      </a>
    </figure>
  )
}

export default function Discovery({
  theme,
  openSample,
  appearance,
  scheme,
  choose,
  approved: boardApproved,
  onPermission,
  trialTheme,
  beforeRoadmap,
  protectInput,
}: {
  theme: ThemeId
  openSample?: () => void
  appearance: Appearance
  scheme: 'light' | 'dark'
  choose: (theme: ThemeId, mode: Appearance) => void
  approved: boolean
  onPermission?: (approved: boolean) => void
  trialTheme: boolean
  beforeRoadmap: ReactNode
  protectInput: boolean
}) {
  const tr = useLanguage()
  const t = copy[tr.language]
  // Older #book and #practice links enter the same exercise. The standalone
  // edition still has an inline book, so its original anchor keeps working.
  const single = !!openSample
  const [panel, selectPanel] = useState<Panel | undefined>(() => atPanel(single))
  const [source, restore] = useState<Panel>()
  const [historyIndex, readEvent] = useState(0)
  const [partIndex, readPart] = useState(0)
  const [tip, setTip] = useState('grow')
  const [article, setArticle] = useState('team')
  const [period, choosePeriod] = useState(0)
  useEffect(() => {
    function deepLink() {
      restore(undefined)
      selectPanel(atPanel(single))
    }
    window.addEventListener('hashchange', deepLink)
    return () => window.removeEventListener('hashchange', deepLink)
  }, [single])
  // Public fragments should always open the requested example. Replace the
  // in-panel destination without writing exercise text into the address.
  function select(next?: Panel) {
    restore(panel)
    selectPanel(next)
    const fragment =
      next && next !== 'directory' && next !== 'more' && next !== 'templates' && next !== 'future'
        ? '#' + next
        : ''
    if (atPanel(single) || fragment)
      history.replaceState(history.state, '', location.pathname + location.search + fragment)
  }
  const close = () => select()

  const {
    query,
    lesson,
    pickLesson,
    captions,
    setCaptions,
    reviewCaptions,
    addReview,
    day,
    pickDay,
    review,
    setReview,
    bookTab,
  } = usePractice()
  // A separate exercise must not reset someone’s modified sample board.
  const [trialApproved, markApproved] = useState(() => query.get('permission') === '1')
  const approved = onPermission ? boardApproved : trialApproved
  const cat = THEMES.find((c) => c.id === theme)!
  const triedCat = trialTheme
  const lessons = [
    ['captions', tr('Đếm số ảnh')],
    ['paper', tr('Chia nhỏ')],
    ['print', tr('Dùng lại quy trình')],
    ['dates', tr('Dời lịch')],
    ['history', tr('Bàn giao')],
    ['proof', tr('Minh chứng')],
    ['workload', tr('Khối lượng')],
  ]
  const [printSize, choosePrintSize] = useState(() => {
    const v = printSizes(query.get('samplePrint'))
    return v ? v.pages + 'x' + v.languages : '2x2'
  })
  const language = tabHref('?lang=' + tr.language)
  const options = language + '&theme=' + cat.id + '&mode=' + appearance
  const entry = triedCat ? options + '&trial=1' : language
  const home = './' + entry
  const start = home + '&start=1#home'
  // Keep only the paper task in this state. Storing the rendered board would
  // also copy the permission checkbox and freeze the current translation.
  const [paper, setPaper] = useState(
    () =>
      progressExample(query.get('paper'))?.plan.tasks.find((t) => t.id === example.taskId) ??
      defaultPaper,
  )
  const plan = replaceTask(example.plan, paper)
  const [resetCount, setResetCount] = useState(0)
  const book = examplePlan(SAMPLE_PLAN, tr.language, permissionExample(plan, approved))
  const task = book.tasks.find((item) => item.id === example.taskId)!
  const permission = book.tasks.find((item) => item.id === 'xac-nhan')!
  const story = activityData(
    book.tasks,
    photoActivity(book)!.events,
    book.project.timeZone,
  ).changes.filter(
    (e) =>
      (e.id === permission.id || e.id === 'tuyen-anh') &&
      (e.kind === 'started' || e.kind === 'moved' || e.kind === 'done'),
  )
  const parts = task.subtasks!
  const { percent } = metrics(parts)
  const steps = parts.map((item) => item.value).join(',')
  const trial =
    entry +
    (steps === defaultSteps ? '' : '&paper=' + steps) +
    (approved ? '&permission=1' : '') +
    (lesson === 'captions' && steps === defaultSteps ? '' : '&lesson=' + lesson) +
    (bookTab === 'workload' ? '&book=workload' : '') +
    (captions === 3 ? '' : '&captions=' + captions) +
    (reviewCaptions ? '&withReview=1' : '') +
    (day === '05' ? '' : '&shift=' + day) +
    (printSize === '2x2' ? '' : '&samplePrint=' + printSize) +
    (lesson === 'proof' ? trialParameters(review) : '')

  // Preserve only public sample choices on Back. Keep personal project state
  // and unrelated search parameters out of redirects to the example board.
  useEffect(() => {
    const updates = new URLSearchParams(trial)
    const here = new URL(location.href)
    for (const key of practiceKeys) {
      const value = updates.get(key)
      if (value) here.searchParams.set(key, value)
      else here.searchParams.delete(key)
    }
    if (here.href !== location.href) history.replaceState(history.state, '', here)
  }, [trial])
  const demo = (show = '') =>
    './' +
    options +
    (triedCat ? '&trial=1' : '') +
    (show ? '&show=' + show : '') +
    (['finish', 'eisenhower', 'gantt', 'deadline', 'assist', 'assign', 'workflow'].includes(show)
      ? ''
      : '&paper=' + steps + (approved ? '&permission=1' : '')) +
    '#demo'
  const sections = [
    {
      id: 'features',
      title: t.tryIt,
      rows: [
        [tr('Danh sách'), ''],
        [tr('Sơ đồ phụ thuộc'), 'map'],
        [tr('Tiến độ từng phần'), 'progress'],
        [tr('Mốc bàn giao'), 'milestone'],
        [t.finish, 'finish'],
      ],
    },
    {
      id: 'people',
      title: t.who,
      rows: [
        [tr('Tổng quan dự án'), 'overview'],
        [tr('Phân bổ thời gian'), 'workload'],
        [t.capacity[0], 'assign'],
        [tr('Đầu vào và đầu ra'), 'io'],
        [tr('Gắn quy trình'), 'workflow'],
      ],
    },
    {
      id: 'changes',
      title: t.changes,
      rows: [
        [tr('Thông tin dự án'), 'details'],
        ['Eisenhower', 'eisenhower'],
        [tr('Biểu đồ Gantt'), 'gantt'],
        [t.sources[0], 'deadline'],
        [t.replan[0], 'assist'],
      ],
    },
  ] as const
  const directory: [Panel, string][] = [
    ['practice', tr('Thử một việc')],
    ...sections.map(({ id, title }): [Panel, string] => [id, title]),
    ['more', tr('Bài hướng dẫn')],
  ]
  const more: [Panel, string][] = [
    ['planning', t.start],
    ['everyday', t.everyday],
    ['hosting', t.host],
  ]
  const tips: [string, string, string, string[]?][] = [
    [
      'grow',
      tr('Từ một việc đến cả quy trình'),
      tr(
        'Thử nhập “Quay 6 cảnh”. Purrgress gợi ý một thanh có 6 nấc. Khi cần người duyệt, thêm bước duyệt và bàn giao mà vẫn giữ số cảnh đã quay.',
      ),
    ],
    [
      'estimate',
      tr('Thay đổi mỗi ngày'),
      tr(
        'Sau vài ngày cập nhật đều đặn, bạn có thể xem ngày dự kiến hoàn thành. Hạn đã đặt vẫn giữ nguyên.',
      ),
    ],
    [
      'language',
      tr('Bản dịch và phiên bản'),
      tr(
        'Cho phép người khác dịch mẫu. Bạn duyệt từng bản dịch, còn người dịch tự chọn tên ghi công. Người đã dùng mẫu có thể chọn phần muốn cập nhật.',
      ),
    ],
    ['today', t.today[0], t.today[1], [tr('Dự án'), tr('Hôm nay')]],
    ['repeat', t.repeat[0], t.repeat[1], [tr('Sửa công việc'), tr('Lặp lại')]],
    ['undo', t.undo[0], t.undo[1], [tr('Hoàn tác')]],
    ['templates', t.templates[0], t.templates[1], [tr('Cài đặt dự án'), tr('Dùng làm mẫu')]],
    ['calendar', t.calendar[0], t.calendar[1], [tr('Tìm thao tác'), tr('Tải lịch (.ics)')]],
  ]
  const hint = tips.find(([id]) => id === tip) ?? tips[0]
  const articles: [string, string, string?][] = [
    ['team', t.team],
    ['proof', tr('Minh chứng và xác nhận')],
    ['contacts', t.contacts, t.contactText],
    ['comments', t.comments[0], t.comments[1]],
    ['account', t.accounts[0], t.accounts[1]],
    ['agent', t.agent, t.agentText],
  ]
  const reader = useRef<ReportReturn>(null)
  const reading = panel === 'practice' && lesson === 'proof' && !!review.view
  const heading = reading
    ? tr('Báo cáo mẫu')
    : panel === 'practice'
      ? tr('Dùng thử')
      : ([...directory, ...more].find(([key]) => key === panel)?.[1] ??
        (panel === 'future' ? t.roadmap : tr('Tất cả ví dụ')))
  const roadmap = priorities[period]
  return (
    <div
      className="tour-page pg-discovery"
      id="tour"
      onClick={(e) => {
        if (!protectInput || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)
          return
        const anchor = e.target instanceof Element ? e.target.closest('a') : null
        if (
          !anchor ||
          anchor.hasAttribute('download') ||
          anchor.target ||
          anchor.getAttribute('href')?.startsWith('#')
        )
          return
        e.preventDefault()
        window.open(anchor.href, '_blank', 'noopener,noreferrer')
      }}
    >
      <div className="pg-try-index">
        <button type="button" aria-haspopup="dialog" onClick={() => select('directory')}>
          <Compass size={18} />
          {tr('Khám phá tính năng')}
          <ArrowRight size={16} />
        </button>
      </div>
      <section className="tour-themes" aria-labelledby="cats">
        <div className="tour-theme-settings">
          <div className="tour-theme-heading">
            <h2 id="cats">{t.themes}</h2>
          </div>
          {dualCoat(cat.id) ? (
            <AppearanceSwitcher
              mode={appearance}
              onChange={(mode) => {
                choose(cat.id, mode)
              }}
            />
          ) : (
            <span className="tour-mode" title={scheme === 'dark' ? tr('Tối') : tr('Sáng')}>
              {scheme === 'dark' ? <Moon size={16} /> : <Sun size={16} />}
              <span>{scheme === 'dark' ? tr('Tối') : tr('Sáng')}</span>
            </span>
          )}
        </div>
        <div className="tour-cats" role="group" aria-label={tr('Chọn giao diện')}>
          {THEMES.map((item) => (
            <button
              type="button"
              key={item.id}
              data-coat={item.id}
              title={item.name}
              aria-label={item.name}
              aria-pressed={item.id === cat.id}
              onClick={() => {
                choose(item.id, appearance)
              }}
            >
              <CatSticker cat={item} compact />
              <span>{item.name}</span>
            </button>
          ))}
        </div>
      </section>
      {beforeRoadmap}
      <section id="roadmap" className="pc-future" aria-labelledby="roadmap-heading">
        <button
          id="roadmap-heading"
          aria-label={t.roadmap}
          type="button"
          aria-haspopup="dialog"
          onClick={() => select('future')}
        >
          <Route size={20} />
          {tr('Dự kiến')}
          <ArrowRight size={17} />
        </button>
        <a href={TOUR_PATH + trial + '&view=roadmap&idea=mobile'}>
          {'iOS · Android · Widget'} <ArrowUpRight size={15} />
        </a>
      </section>
      {panel && (
        <FocusPanel
          key={panel}
          title={heading}
          back={
            reading
              ? () => {
                  if (!reader.current?.back()) setReview({ ...review, view: null })
                }
              : panel === 'directory' || panel === 'future'
                ? undefined
                : () => select(more.some(([key]) => key === panel) ? 'more' : 'directory')
          }
          close={close}
        >
          <div className="pc-tour-focus tour-page">
            {(panel === 'directory' || panel === 'more') && (
              <div className="pc-catalog">
                {panel === 'directory' &&
                  (openSample ? (
                    <button type="button" onClick={() => leavePanel(close, openSample)}>
                      {tr('Mở bảng mẫu')}
                      <BookOpen size={17} />
                    </button>
                  ) : (
                    <a href="#book" onClick={close}>
                      <span>{tr('Mở bảng mẫu')}</span>
                      <BookOpen size={17} />
                    </a>
                  ))}
                {(panel === 'directory' ? directory : more).map(([key, title]) => (
                  <button
                    key={key}
                    type="button"
                    data-start-focus={key === source || undefined}
                    onClick={() => select(key)}
                  >
                    {title}
                    <ArrowRight size={16} />
                  </button>
                ))}
              </div>
            )}
            {panel === 'practice' && (
              <div id="practice" className="pg-tour-lessons">
                {!reading && (
                  <select
                    aria-label={tr('Thử một việc')}
                    value={lesson}
                    onChange={(e) => pickLesson(e.target.value)}
                  >
                    {lessons.map(([key, label]) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    ))}
                  </select>
                )}
                <div id="lesson-captions" hidden={lesson !== 'captions'}>
                  {lesson === 'captions' && (
                    <Captions
                      done={captions}
                      update={setCaptions}
                      review={reviewCaptions}
                      toggle={addReview}
                      href={
                        './' +
                        entry +
                        '&show=captions&captions=' +
                        captions +
                        (reviewCaptions ? '&withReview=1' : '') +
                        '#demo'
                      }
                    />
                  )}
                </div>
                <div id="lesson-dates" hidden={lesson !== 'dates'}>
                  {lesson === 'dates' && (
                    <Dates
                      day={day}
                      update={pickDay}
                      href={'./' + entry + '&show=gantt&shift=' + day + '#demo'}
                    />
                  )}
                </div>
                <div id="lesson-paper" hidden={lesson !== 'paper'}>
                  <section className="tour-sample pg-paper">
                    <div className="tour-intro">
                      <a className="tour-link" href={demo('progress')}>
                        {tr('Mở bảng mẫu')} <ArrowRight size={16} />
                      </a>
                    </div>
                    <div className="tour-test">
                      <div className="tour-task">
                        <h2>{task.title}</h2>
                        <output aria-label={tr('Tiến độ')}>{percent}%</output>
                      </div>
                      <div className="pt-rollup" aria-hidden="true">
                        <i style={{ width: percent + '%' }} />
                      </div>
                      <Tracking
                        key={resetCount}
                        parts={parts}
                        shownPart={parts[partIndex].id}
                        locked={false}
                        pending={false}
                        onProgress={(id, value) =>
                          setPaper((current) => advance(current, id, value))
                        }
                      />
                      <div className="tour-hint">
                        <PageTurn
                          pages={parts.map((_, first) => ({ first }))}
                          index={partIndex}
                          total={parts.length}
                          move={readPart}
                        />
                        <button
                          type="button"
                          aria-label={t.reset + ' · ' + task.title}
                          onClick={() => {
                            readPart(0)
                            setPaper(defaultPaper)
                            setResetCount((n) => n + 1)
                          }}
                        >
                          <RotateCcw size={14} /> {t.reset}
                        </button>
                      </div>
                    </div>
                  </section>
                </div>
                <div id="lesson-print" hidden={lesson !== 'print'}>
                  <PrintTrial
                    size={printSize}
                    onSize={choosePrintSize}
                    key={tr.language}
                    reset={t.reset}
                    href={
                      process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1'
                        ? './templates' + entry
                        : home
                    }
                  />
                </div>
                {lesson === 'workload' && (
                  <section className="pg-book-exercise pg-share-time">
                    <WorkloadPreview />
                    <a className="tour-link" href={demo('workload')}>
                      {tr('Phân bổ thời gian')}
                      <ArrowRight size={16} />
                    </a>
                  </section>
                )}
                <div id="lesson-history" hidden={lesson !== 'history'}>
                  <section className="tour-sample pg-history-trial" aria-labelledby="history-title">
                    <div className="tour-intro">
                      <h2 className="visually-hidden" id="history-title">
                        {t.historyTitle}
                      </h2>

                      <SampleStep
                        compact
                        sample={book}
                        onChange={(value) => {
                          readEvent(0)
                          ;(onPermission ?? markApproved)(value)
                        }}
                      />
                      <a className="tour-link" href={demo('overview')}>
                        {tr('Mở tổng quan')} <ArrowRight size={16} />
                      </a>
                    </div>
                    <div className="tour-test">
                      <div className="tour-task">
                        <h2>{tr('Lịch sử')}</h2>
                        <PageTurn
                          pages={story.map((_, first) => ({ first }))}
                          index={Math.min(historyIndex, story.length - 1)}
                          total={story.length}
                          move={readEvent}
                        />
                      </div>
                      <ActivityHistory
                        lookup={indexPlan(book)}
                        changes={[story[Math.min(historyIndex, story.length - 1)]].filter(Boolean)}
                        team={book.people.map((p) => p.id)}
                        timeZone={book.project.timeZone}
                        date={(d) => timeLabel(d, tr.language, false)}
                        linkFor={(id) => demo(id === permission.id ? 'permission' : 'selection')}
                      />
                    </div>
                  </section>
                </div>
                <div id="lesson-proof" hidden={lesson !== 'proof'}>
                  <CheckTrial route={reader} reset={t.reset} trial={review} onChange={setReview} />
                </div>
              </div>
            )}
            {sections.map(
              ({ id, rows }) =>
                id === panel && (
                  <div key={id} className="pc-catalog" id={id}>
                    {rows.map(([label, view]) => (
                      <a key={view} href={demo(view)}>
                        {label}
                        <ArrowRight size={17} />
                      </a>
                    ))}
                  </div>
                ),
            )}
            {panel === 'planning' && (
              <div id="planning" className="pc-catalog">
                <a href={start}>
                  <strong>{t.quickTitle}</strong>
                  <ArrowUpRight size={17} />
                </a>
                <a
                  href={
                    process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1'
                      ? './templates' + entry
                      : home + '#templates'
                  }
                >
                  <strong>{tr('Thư viện mẫu')}</strong>
                  <ArrowUpRight size={17} />
                </a>
                <a
                  href={
                    (process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1'
                      ? './templates' + entry
                      : home) + '#template=release-check'
                  }
                >
                  <strong>{tr('Bộ quy trình')}</strong>
                  <ArrowUpRight size={17} />
                </a>
                <a href={home + '#brief'}>
                  <strong>{tr('Lên lịch và phân công')}</strong>
                  <ArrowUpRight size={17} />
                </a>
                <a
                  href={TOUR_RESOURCES + 'plan.' + tr.language + '.txt'}
                  download={'purrgress-' + tr.language + '.txt'}
                >
                  <strong>{t.ai}</strong>
                  <Download size={17} />
                </a>
                <a href={home + '#import'}>
                  <strong>{tr('Nhập dự án')}</strong>
                  <ArrowUpRight size={17} />
                </a>
                {process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1' && (
                  <a href={home + '&focus=mcp#import'}>
                    <strong>{hostedCopy[tr.language].connect}</strong>
                    <ArrowUpRight size={17} />
                  </a>
                )}
                <button onClick={() => download(book, 'hanoi-' + tr.language + '.json')}>
                  <strong>{t.save}</strong>
                  <Download size={17} />
                </button>
              </div>
            )}

            {panel === 'everyday' && (
              <div id="everyday" className="tour-tips">
                <select
                  aria-label={t.everyday}
                  value={tip}
                  onChange={(e) => setTip(e.target.value)}
                >
                  {tips.map(([key, name]) => (
                    <option key={key} value={key}>
                      {name}
                    </option>
                  ))}
                </select>
                <p data-reading>{hint[2]}</p>
                {hint[3] && <small>{hint[3].join(' → ')}</small>}
              </div>
            )}
            {panel === 'hosting' && (
              <section className="tour-host" id="hosting">
                <select
                  aria-label={t.host}
                  value={article}
                  onChange={(e) => setArticle(e.target.value)}
                >
                  {articles.map(([value, name]) => (
                    <option value={value} key={value}>
                      {name}
                    </option>
                  ))}
                </select>
                {article === 'team' && (
                  <>
                    <div data-reading className="tour-host-copy">
                      <p>{t.hostedTeam}</p>
                      <p>{t.teamText}</p>
                      <p>{t.rolePair}</p>
                    </div>
                    <details className="pg-reader-note tour-photos">
                      <summary>{tr('Xem ví dụ')}</summary>
                      <TourPhoto
                        caption={tr('Chia sẻ dự án')}
                        src={TOUR_RESOURCES + 'invitation.jpg'}
                        height={838}
                        alt={
                          tr('Chia sẻ dự án') +
                          ' · ' +
                          tr('Quyền trên bảng') +
                          ' · ' +
                          tr('Tạo liên kết và QR')
                        }
                      />
                      <TourPhoto
                        caption={'An · ' + tr('Thông báo')}
                        src={TOUR_RESOURCES + 'notifications.jpg'}
                        height={838}
                        alt={
                          tr('Thông báo') +
                          ' · ' +
                          tr('Kết nối') +
                          ' · ' +
                          tr('Lời mời') +
                          ' · ' +
                          tr('Nhận vai trò')
                        }
                      />
                    </details>
                  </>
                )}
                {article === 'proof' && (
                  <div className="tour-host-copy">
                    <p data-reading>
                      {tr(
                        'Trên dự án chung, chủ dự án có thể yêu cầu minh chứng mỗi khi sửa việc. Mỗi người chỉ xác nhận được phần của người khác.',
                      )}
                    </p>
                    <p data-reading>
                      {tr(
                        'Gửi giảng viên một bản chỉ đọc. Họ thấy ai cập nhật, ai xác nhận và những điểm còn cần làm rõ. Bạn chọn nội dung cần ẩn, đặt hạn xem và có thể thu hồi liên kết.',
                      )}
                    </p>
                    <a
                      className="tour-link"
                      href="#practice"
                      onClick={(event) => {
                        event.preventDefault()
                        pickLesson('proof')
                        select('practice')
                      }}
                    >
                      {tr('Ai đã kiểm tra?')} <ArrowRight size={16} />
                    </a>
                  </div>
                )}
                {article !== 'team' && article !== 'proof' && (
                  <p data-reading>{articles.find(([value]) => value === article)?.[2]}</p>
                )}
              </section>
            )}
            {panel === 'future' && (
              <div className="pc-previews">
                <select
                  aria-label={t.priority}
                  value={period}
                  onChange={(e) => choosePeriod(Number(e.target.value))}
                >
                  {priorities.map(({ id }, i) => (
                    <option value={i} key={id}>
                      {t[id]}
                    </option>
                  ))}
                </select>
                <p data-reading="">{t.roadmapIntro}</p>
                <div className="pc-catalog">
                  {roadmap.items.map((key) => (
                    <a key={key} href={TOUR_PATH + trial + '&view=roadmap&idea=' + key}>
                      <span>
                        {t[key][0]}
                        <small data-reading="">{t[key][1]}</small>
                      </span>
                      <ArrowRight size={16} />
                    </a>
                  ))}
                </div>
                <a className="tour-link" href={TOUR_PATH + trial + '&view=roadmap'}>
                  {t.roadBoard}
                  <ArrowRight size={17} />
                </a>
              </div>
            )}
          </div>
        </FocusPanel>
      )}
    </div>
  )
}
