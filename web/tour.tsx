import { useEffect, useLayoutEffect, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ChevronDown,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Download,
  Moon,
  RotateCcw,
  Sun,
} from 'lucide-react'
import {
  LanguagePicker,
  LanguageProvider,
  useAccountLanguage,
  useLanguage,
} from '@/components/Language'
import { TOUR_PATH } from '@/lib/public-links'
import SampleStep from '@/components/SampleStep'
import Brand from '@/components/Brand'
import NightCover from '@/components/NightCover'
import { useThemeSurface } from '@/components/useThemeSurface'
import CatSticker from '@/components/CatSticker'
import AppearanceSwitcher, { useSystemDark } from '@/components/AppearanceSwitcher'
import { download } from '@/components/Files'
import Tracking from '@/components/board/Tracking'
import PlanBoard from '@/components/board/PlanBoard'
import ActivityHistory from '@/components/board/ActivityHistory'
import { activityData } from '@/components/board/activity-data'
import { indexPlan, timeLabel } from '@/components/board/board-logic'
import { photoActivity, permissionExample, progressExample, SAMPLE_PLAN } from '@/lib/sample-plan'
import { examplePlan } from '@/lib/example-language'
import { validateProjectPlan } from '@/lib/plan-validation'
import { advance, metrics, progressUnits, replaceTask } from '@/lib/subtasks'
import {
  colorScheme,
  dualCoat,
  isAppearance,
  THEMES,
  type Appearance,
  type ThemeId,
} from '@/lib/themes'
import { copy, priorities, roadmapPlan } from './tour/data'
import { Privacy } from '@/components/HostedTools'
import { hostedCopy } from '@/lib/hosted/copy'
import { usePreferences } from '@/components/usePreferences'
import { useCloud, type Cloud } from '@/lib/cloud/use-cloud'
import { enabled } from '@/lib/cloud/client'
import AccountNav from '@/components/cloud/AccountNav'
import CloudLibrary from '@/components/cloud/Library'
import {printSizes} from '@/lib/print-trial'
import { trialReview, trialParameters } from '@/lib/report-trial'
import { CheckTrial, PrintTrial } from './tour/Lessons'
import './tour.css'

function Guide({
  id,
  title,
  hint,
  children,
}: {
  id: string
  title: string
  hint?: string
  children: ReactNode
}) {
  const here = () => location.hash === '#' + id
  const [open, toggle] = useState(
    () =>
      here() ||
      (id === 'features' &&
        !['#planning', '#changes', '#people', '#everyday'].includes(location.hash)),
  )
  useEffect(() => {
    const navigate = () => {
      if (location.hash === '#' + id) toggle(true)
    }
    window.addEventListener('hashchange', navigate)
    return () => window.removeEventListener('hashchange', navigate)
  }, [id])
  return (
    <section className="tour-guide" id={id} aria-labelledby={id + '-heading'}>
      <h2 id={id + '-heading'}>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id + '-topics'}
          onClick={() => toggle((value) => !value)}
        >
          <span>{title}</span>
          <ChevronDown size={20} aria-hidden />
        </button>
      </h2>
      <div className="tour-group" id={id + '-topics'} hidden={!open}>
        {hint && <p>{hint}</p>}
        {children}
      </div>
    </section>
  )
}

const query = new URLSearchParams(location.search)
const mode = query.get('mode')
const example = progressExample()!
const defaultCat = THEMES.find((c) => c.id === 'calico-cat')!
const defaultPaper = example.plan.tasks.find((task) => task.id === example.taskId)!
const defaultSteps = defaultPaper.subtasks!.map((part) => part.value).join(',')

// Open a real board from an inbox without putting its name or tasks in a URL.
function TourAccount({ cloud }: { cloud: Cloud }) {
  const tr = useLanguage()
  const [opened, show] = useState(false)
  const [move, leave] = useState<{ id?: string; task?: string }>()
  const id = move?.id ?? cloud.current?.id
  function settings(target: 'account' | 'author') {
    history.pushState({}, '', './?lang=' + tr.language + '&settings=' + target + '#account')
    location.reload()
  }
  useEffect(() => {
    if (!move || !id) return
    history.pushState(
      { pt: { screen: 'cloud', entry: id }, focusTask: move.task },
      '',
      './?lang=' + tr.language + '#board',
    )
    location.reload()
  }, [move, id, tr.language])
  return (
    <>
      <AccountNav
        cloud={cloud}
        account={() => show(true)}
        enter={async (id, task) => {
          leave({ id, task })
          return null
        }}
      />
      {opened && (
        <CloudLibrary
          key={cloud.account?.id ?? 'auth'}
          cloud={cloud}
          join={false}
          onSettings={() => settings('account')}
          onAuthor={() => settings('author')}
          close={() => show(false)}
          enter={() => leave({})}
        />
      )}
    </>
  )
}
function PracticeBoard({
  cloud,
  theme,
  logo,
  options,
}: {
  cloud: Cloud
  theme: ThemeId
  logo: ReactNode
  options: string
}) {
  const tr = useLanguage()
  const t = copy[tr.language]
  const [roadmap, setRoadmap] = useState(() => roadmapPlan(tr.language))
  return (
    <main className="app-shell tour-practice" data-stage="demo">
      <header className="topbar tour-bar">
        {logo}
        <a className="tour-back" href={TOUR_PATH + options + '#roadmap'}>
          <ArrowLeft size={15} />
          {t.roadmap}
        </a>
        <button
          className="pt-quiet"
          aria-label={tr('Tải JSON')}
          title={tr('Tải JSON')}
          onClick={() => download(roadmap, 'purrgress-roadmap.json')}
        >
          <Download size={16} />
          <span>{tr('Tải JSON')}</span>
        </button>
        {enabled && <TourAccount cloud={cloud} />}
      </header>
      <p className="tour-sandbox-note">{t.sandbox}</p>
      <PlanBoard
        plan={roadmap}
        role="owner"
        person={null}
        pending={false}
        activeTheme={theme}
        isSample
        undatedSample
        initialTaskId={query.get('idea') ?? undefined}
        reviewing={false}
        onUpdate={async (next) => {
          const checked = validateProjectPlan(next)
          if (!checked.plan)
            return tr('Nội dung vượt giới hạn hoặc không còn hợp lệ. Hãy kiểm tra tệp JSON.')
          setRoadmap(checked.plan)
          return null
        }}
      />
    </main>
  )
}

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

function Tour() {
  const tr = useLanguage()
  const cloud = useCloud()
  const prefs = usePreferences(cloud.hydrated, cloud.account?.id)
  useAccountLanguage(prefs.personal.language)
  const [failed, issue] = useState(false)
  const t = copy[tr.language]
  const [previewCat, setCat] = useState(
    () => THEMES.find((c) => c.id === query.get('theme')) ?? defaultCat,
  )
  const [previewMode, setAppearance] = useState<Appearance>(isAppearance(mode) ? mode : 'light')
  const [triedCat, setTriedCat] = useState(() => THEMES.some((c) => c.id === query.get('theme')))
  // Follow account defaults until someone actually tries a theme. A preview
  // belongs to the tour URL and never becomes an account preference.
  const saved = !triedCat && prefs.personal.theme
  const cat = (saved && THEMES.find((c) => c.id === saved)) || previewCat
  const appearance = saved && !isAppearance(mode) ? prefs.defaultTheme.mode : previewMode
  const scheme = colorScheme(cat.id, appearance, useSystemDark())
  useThemeSurface(cat.id, scheme)
  const lessons = [
    ['paper', tr('Chọn giấy')],
    ['print', tr('Soát bản in')],
    ['history', tr('Bàn giao')],
    ['proof', tr('Minh chứng')],
  ]
  const [lesson, pickLesson] = useState(
    () => lessons.find(([key]) => key === query.get('lesson'))?.[0] ?? 'paper',
  )
  const [review, setReview] = useState(() => trialReview(query))
  const [printSize,choosePrintSize]=useState(()=>{const v=printSizes(query.get('samplePrint'));return v?v.pages+'x'+v.languages:'2x2'})
  const practice = query.get('view') === 'roadmap'
  const options = '?lang=' + tr.language + '&theme=' + cat.id + '&mode=' + appearance
  const entry = triedCat ? options + '&trial=1' : '?lang=' + tr.language
  const home = './' + entry
  const start = home + '&start=1#home'
  const [approved, setApproved] = useState(query.get('permission') === '1')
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
  const done = book.tasks.filter((t) => t.status === 'done').length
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
    (!triedCat && previewMode === 'light' ? '?lang=' + tr.language : options) +
    (steps === defaultSteps ? '' : '&paper=' + steps) +
    (approved ? '&permission=1' : '') +
    (lesson === 'paper' ? '' : '&lesson=' + lesson)+(printSize==='2x2'?'':'&samplePrint='+printSize) +
    (lesson === 'proof' ? trialParameters(review) : '')

  // Back from a demo should restore this trial without touching any saved board.
  useLayoutEffect(() => {
    if (!practice && location.search !== trial)
      history.replaceState(history.state, '', trial + location.hash)
  }, [practice, trial])

  useLayoutEffect(() => {
    document.title = 'Purrgress · ' + (practice ? t.roadmap : t.tour)
  }, [practice, t])
  useLayoutEffect(() => {
    const anchor = location.hash.slice(1)
    if (anchor && !practice) document.getElementById(anchor)?.scrollIntoView()
  }, [practice])

  const logo = (
    <a
      href={practice ? TOUR_PATH + trial + '#roadmap' : '#tour'}
      className="brand-lockup pg-lockup"
      aria-label="Purrgress"
    >
      <Brand theme={cat.id} scheme={scheme} perfect={false} cue={null} />
    </a>
  )

  if (practice) return <PracticeBoard cloud={cloud} theme={cat.id} logo={logo} options={trial} />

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
      intro: t.fresh,
      rows: [
        [
          tr('Danh sách'),
          approved ? tr('Bỏ tích “{0}”. Việc nào phải chờ?', permission.title) : t.list,
          '',
        ],
        [tr('Sơ đồ phụ thuộc'), t.graph, 'map'],
        [tr('Tiến độ từng phần'), t.mixed, 'progress'],
        [tr('Mốc bàn giao'), t.checkpoint, 'milestone'],
        [t.finish, t.finishText, 'finish'],
      ],
    },
    {
      id: 'people',
      title: t.who,
      rows: [
        [tr('Tổng quan dự án'), t.overview, 'overview'],
        [tr('Phân bổ thời gian'), t.load, 'workload'],
        [t.capacity[0], t.capacity[1], 'assign'],
        [tr('Đầu vào và đầu ra'), t.io, 'io'],
        [tr('Gắn quy trình'), t.batch, 'workflow'],
      ],
    },
    {
      id: 'changes',
      title: t.changes,
      rows: [
        [tr('Thông tin dự án'), t.details, 'details'],
        ['Eisenhower', t.eisenhower, 'eisenhower'],
        [
          tr('Biểu đồ Gantt'),
          tr(
            'Dời một việc trên biểu đồ. Ghim lịch mới, thử một ngày khác rồi xem những việc nào phải dời theo trước khi lưu.',
          ),
          'gantt',
        ],
        [t.sources[0], t.sources[1], 'deadline'],
        [t.replan[0], t.replan[1], 'assist'],
      ],
    },
  ]
  return (
    <main className="app-shell tour-page" id="tour">
      <header className="topbar tour-bar">
        {logo}
        <span className="tour-label">{t.tour}</span>
        <nav aria-label={t.tour}>
          <a href="#features">{t.features}</a>
          <a href="#roadmap">{t.roadmap}</a>
        </nav>
        <LanguagePicker
          disabled={!prefs.ready || prefs.saving}
          onSelect={
            cloud.account
              ? (language) => {
                  void prefs
                    .save(
                      'account',
                      { kind: 'language', value: language },
                      prefs.revision('account'),
                    )
                    .then((status) => issue(status !== 'ok'))
                }
              : undefined
          }
        />
        <a className="tour-primary" href={start}>
          {tr('Tạo dự án')} <ArrowUpRight size={16} />
        </a>
        {enabled && <TourAccount cloud={cloud} />}
      </header>
      {(failed || prefs.offline) && (
        <div className="pg-pref-retry" role="status">
          {failed
            ? tr('Chưa lưu được lên tài khoản. Kiểm tra kết nối rồi thử lại.')
            : tr('Chưa tải được cài đặt từ tài khoản.')}
          <button
            type="button"
            className="pt-link"
            onClick={() => {
              issue(false)
              void prefs.refresh()
            }}
          >
            {tr('Thử lại')}
          </button>
        </div>
      )}
      <section className="tour-themes" aria-labelledby="cats">
        <div className="tour-theme-settings">
          <h2 id="cats">{t.themes}</h2>
          {dualCoat(cat.id) ? (
            <AppearanceSwitcher
              mode={appearance}
              onChange={(mode) => {
                setCat(cat)
                setAppearance(mode)
                setTriedCat(true)
              }}
            />
          ) : (
            <span className="tour-mode">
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
                setAppearance(appearance)
                setCat(item)
                setTriedCat(true)
              }}
            >
              <CatSticker cat={item} compact />
              <span>{item.name}</span>
            </button>
          ))}
        </div>
      </section>
      <section className="tour-sample" aria-labelledby="tour-title">
        <div className="tour-intro">
          <div className="tour-print" aria-hidden="true">
            <NightCover />
            <CatSticker cat={cat} />
          </div>
          <h1 id="tour-title">{tr('Làm gì tiếp theo?')}</h1>
          <p>{approved ? t.approved : t.intro}</p>
        </div>
        <div className="tour-test pg-lesson">
          <div className="tour-task">
            <h2>{book.project.name}</h2>
            <output>{tr('{0}/{1} việc', done, book.tasks.length)}</output>
          </div>
          <div className="pt-rollup" aria-hidden="true">
            <i style={{ width: (100 * progressUnits(book.tasks)) / book.tasks.length + '%' }} />
          </div>
          <SampleStep sample={book} onChange={setApproved} />
          <div className="pg-tour-actions">
            <a href={demo()} className="tour-link">
              {t.board}
              <ArrowRight size={16} />
            </a>
            <a href={start} className="tour-primary">
              {tr('Tạo dự án riêng')}
              <ArrowUpRight size={15} />
            </a>
          </div>
        </div>
      </section>
      <nav className="tour-links-compact" aria-label={t.tour}>
        <a href="#features">
          {t.features}
          <ArrowRight size={14} />
        </a>
        <a href="#roadmap">
          {t.roadmap}
          <ArrowRight size={14} />
        </a>
      </nav>
      <div id="practice" className="pg-tour-lessons">
        <div className="pg-lesson-choose" role="group" aria-label={tr('Thử một việc')}>
          {lessons.map(([key, label]) => (
            <button
              type="button"
              key={key}
              onClick={() => pickLesson(key)}
              aria-pressed={lesson === key}
              aria-controls={'lesson-' + key}
            >
              {label}
            </button>
          ))}
        </div>
        <div id="lesson-paper" hidden={lesson !== 'paper'}>
          <section className="tour-sample pg-paper">
            <div className="tour-intro">
              <h2>{tr('Tiến độ từng phần')}</h2>
              <p>{t.hint}</p>
              <a className="tour-link" href={demo('progress')}>
                {t.board} <ArrowRight size={16} />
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
                locked={false}
                pending={false}
                onProgress={(id, value) => setPaper((current) => advance(current, id, value))}
              />
              <div className="tour-hint">
                <p role="status">
                  {percent === 100
                    ? t.result
                    : tr(
                        '{0}/{1} việc đã xong',
                        parts.filter((p) => p.value === p.steps).length,
                        parts.length,
                      )}
                </p>
                <button
                  type="button"
                  aria-label={t.reset + ' · ' + task.title}
                  onClick={() => {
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
          <PrintTrial size={printSize} onSize={choosePrintSize}
            key={tr.language}
            reset={t.reset}
            href={
              (process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1' ? './templates' + entry : home)
            }
          />
        </div>
        <div id="lesson-history" hidden={lesson !== 'history'}>
          <section className="tour-sample pg-history-trial" aria-labelledby="history-title">
            <div className="tour-intro">
              <h2 id="history-title">{t.historyTitle}</h2>
              <p>{t.historyText}</p>
              <a className="tour-link" href={demo('overview')}>
                {tr('Mở tổng quan')} <ArrowRight size={16} />
              </a>
            </div>
            <div className="tour-test">
              <div className="tour-task">
                <h2>{tr('Lịch sử')}</h2>
                <output>{tr('{0} thay đổi', story.length)}</output>
              </div>
              <ActivityHistory
                lookup={indexPlan(book)}
                changes={story}
                team={book.people.map((p) => p.id)}
                timeZone={book.project.timeZone}
                date={(d) => timeLabel(d, tr.language, false)}
                linkFor={(id) => demo(id === permission.id ? 'permission' : 'selection')}
              />
            </div>
          </section>
        </div>
        <div id="lesson-proof" hidden={lesson !== 'proof'}>
          <CheckTrial reset={t.reset} trial={review} onChange={setReview} />
        </div>
      </div>
      {sections.map(({ id, title, intro, rows }) => (
        <Guide key={id} id={id} title={title} hint={intro}>
          <div className="tour-rows">
            {rows.map(([label, description, view]) => (
              <a key={view} href={demo(view)}>
                <strong>{label}</strong>
                <span>{description}</span>
                <ArrowUpRight size={17} />
              </a>
            ))}
          </div>
        </Guide>
      ))}
      <Guide id="planning" title={t.start}>
        <div className="tour-rows">
          <a href={start}>
            <strong>{t.quickTitle}</strong>
            <span>{t.quick}</span>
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
            <span>{t.hub}</span>
            <ArrowUpRight size={17} />
          </a>
          <a
            href={
              (process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1' ? './templates' + entry : home) +
              '#template=release-check'
            }
          >
            <strong>{tr('Bộ quy trình')}</strong>
            <span>{t.bundle}</span>
            <ArrowUpRight size={17} />
          </a>
          <a href={home + '#brief'}>
            <strong>{tr('Lên lịch và phân công')}</strong>
            <span>{t.brief}</span>
            <ArrowUpRight size={17} />
          </a>
          <a href={'./plan.' + tr.language + '.txt'} download={'purrgress-' + tr.language + '.txt'}>
            <strong>{t.ai}</strong>
            <span>{t.aiText}</span>
            <Download size={17} />
          </a>
          <a href={home + '#import'}>
            <strong>{tr('Nhập JSON')}</strong>
            <span>{t.json}</span>
            <ArrowUpRight size={17} />
          </a>
          {process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1' && (
            <a href={home + '&focus=mcp#import'}>
              <strong>{hostedCopy[tr.language].connect}</strong>
              <span>{hostedCopy[tr.language].teaser}</span>
              <ArrowUpRight size={17} />
            </a>
          )}
          <button onClick={() => download(book, 'hanoi-' + tr.language + '.json')}>
            <strong>{t.save}</strong>
            <span>{t.saveText}</span>
            <Download size={17} />
          </button>
        </div>
      </Guide>
      <Guide id="everyday" title={t.everyday}>
        <div className="tour-rows tour-tips">
          <div>
            <strong>{tr('Từ một việc đến cả quy trình')}</strong>
            <span>
              {tr(
                'Thử nhập “Quay 6 cảnh”. Purrgress gợi ý một thanh có 6 nấc. Khi cần người duyệt, thêm bước duyệt và bàn giao mà vẫn giữ số cảnh đã quay.',
              )}
            </span>
          </div>
          <div>
            <strong>{tr('Thay đổi mỗi ngày')}</strong>
            <span>
              {tr(
                'Sau vài ngày cập nhật đều đặn, bạn có thể xem ngày dự kiến hoàn thành. Hạn đã đặt vẫn giữ nguyên.',
              )}
            </span>
          </div>
          <div>
            <strong>{tr('Bản dịch và phiên bản')}</strong>
            <span>
              {tr(
                'Cho phép người khác dịch mẫu. Bạn duyệt từng bản dịch, còn người dịch tự chọn tên ghi công. Người đã dùng mẫu có thể chọn phần muốn cập nhật.',
              )}
            </span>
          </div>
          {(
            [
              ['today', [tr('Dự án'), tr('Hôm nay')]],
              ['repeat', [tr('Sửa công việc'), tr('Lặp lại')]],
              ['undo', [tr('Hoàn tác')]],
              ['templates', [tr('Tiến độ dự án'), tr('Thông tin dự án'), tr('Dùng làm mẫu')]],
              ['calendar', [tr('Tiến độ dự án'), tr('Thông tin dự án'), tr('Tải lịch (.ics)')]],
            ] as const
          ).map(([id, path]) => (
            <div key={id}>
              <strong>{t[id][0]}</strong>
              <span>
                {t[id][1]}
                <small>{path.join('  →  ')}</small>
              </span>
            </div>
          ))}
        </div>
      </Guide>
      <section className="tour-host" id="hosting">
        <h2>{t.host}</h2>
        <div>
          <div className="tour-host-copy">
            <h3>{t.team}</h3>
            <p>{t.hostedTeam}</p>
            <p>{t.teamText}</p>
            <p>{t.rolePair}</p>
          </div>
          <TourPhoto
            caption={tr('Chia sẻ dự án')}
            src="./invitation.jpg"
            height={838}
            alt={
              tr('Chia sẻ dự án') + ' · ' + tr('Quyền trên bảng') + ' · ' + tr('Tạo liên kết và QR')
            }
          />
          <TourPhoto
            caption={'An · ' + tr('Thông báo')}
            src="./notifications.jpg"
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
          <div className="tour-host-copy">
            <h3>{tr('Minh chứng và xác nhận')}</h3>
            <p>
              {tr(
                'Trên dự án chung, chủ dự án có thể yêu cầu minh chứng mỗi khi sửa việc. Mỗi người chỉ xác nhận được phần của người khác.',
              )}
            </p>
            <p>
              {tr(
                'Gửi giảng viên một bản chỉ đọc. Họ thấy ai cập nhật, ai xác nhận và những điểm còn cần làm rõ. Bạn chọn nội dung cần ẩn, đặt hạn xem và có thể thu hồi liên kết.',
              )}
            </p>
            <a className="tour-link" href="#practice" onClick={() => pickLesson('proof')}>
              {tr('Ai đã kiểm tra?')} <ArrowRight size={16} />
            </a>
          </div>
          <div className="tour-host-copy">
            <h3>{t.contacts}</h3>
            <p>{t.contactText}</p>
            <h3>{t.comments[0]}</h3>
            <p>{t.comments[1]}</p>
          </div>
          <div className="tour-host-copy">
            <h3>{t.accounts[0]}</h3>
            <p>{t.accounts[1]}</p>
            <h3>{t.agent}</h3>
            <p>{t.agentText}</p>
          </div>
        </div>
      </section>

      <section className="tour-roadmap" id="roadmap" aria-labelledby="roadmap-heading">
        <div>
          <div>
            <h2 id="roadmap-heading">{t.roadmap}</h2>
            <p>{t.roadmapIntro}</p>
          </div>
          <a className="tour-link" href={TOUR_PATH + trial + '&view=roadmap'}>
            {t.roadBoard} <ArrowRight size={17} />
          </a>
        </div>
        <div className="tour-plans">
          <table>
            <thead>
              <tr>
                <th>{t.priority}</th>
                <th>{t.feature}</th>
                <th>{t.outcome}</th>
              </tr>
            </thead>
            {priorities.map(({ id, items }) => (
              <tbody key={id}>
                {items.map((key, i) => (
                  <tr key={key}>
                    {i === 0 && (
                      <th scope="rowgroup" rowSpan={items.length}>
                        {t[id]}
                      </th>
                    )}
                    <th scope="row">
                      <a href={TOUR_PATH + trial + '&view=roadmap&idea=' + key}>
                        {t[key][0]} <ArrowRight size={15} aria-hidden="true" />
                      </a>
                    </th>
                    <td>{t[key][1]}</td>
                  </tr>
                ))}
              </tbody>
            ))}
          </table>
        </div>
      </section>
      <footer className="tour-end">
        <a href="#tour">Purrgress · {t.tour}</a>
        {process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1' && <Privacy page="tour" />}
        <a className="tour-link" href={home + '#home'}>
          {t.open} <ArrowUpRight size={16} />
        </a>
      </footer>
    </main>
  )
}

createRoot(document.getElementById('purrgress')!).render(
  <LanguageProvider>
    <Tour />
  </LanguageProvider>,
)
