import { useLayoutEffect, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { ArrowLeft, ArrowRight, ArrowUpRight, Download, Moon, RotateCcw, Sun } from 'lucide-react'
import { LanguagePicker, LanguageProvider, useLanguage } from '@/components/Language'
import Brand from '@/components/Brand'
import NightCover from '@/components/NightCover'
import CatSticker from '@/components/CatSticker'
import AppearanceSwitcher, { useSystemDark } from '@/components/AppearanceSwitcher'
import { download } from '@/components/Files'
import Tracking from '@/components/board/Tracking'
import PlanBoard from '@/components/board/PlanBoard'
import { progressExample, SAMPLE_PLAN } from '@/lib/sample-plan'
import { examplePlan } from '@/lib/example-language'
import { validateProjectPlan } from '@/lib/plan-validation'
import { advance, metrics, replaceTask } from '@/lib/subtasks'
import { colorScheme, dualCoat, isAppearance, THEMES, type Appearance, type ThemeId } from '@/lib/themes'
import { copy, priorities, roadmapPlan } from './tour/data'
import { Privacy } from '@/components/HostedTools'
import { hostedCopy } from '@/lib/hosted/copy'
import './tour.css'

const query = new URLSearchParams(location.search)
const mode = query.get('mode')
const example = progressExample()!
const defaultCat = THEMES.find((c) => c.id === 'calico-cat')!
const defaultSteps = example.plan.tasks
  .find((task) => task.id === example.taskId)!
  .subtasks!.map((part) => part.value)
  .join(',')

function PracticeBoard({ theme, logo, options }: { theme: ThemeId; logo: ReactNode; options: string }) {
  const tr = useLanguage()
  const t = copy[tr.language]
  const [roadmap, setRoadmap] = useState(() => roadmapPlan(tr.language))
  return (
    <main className="app-shell tour-practice" data-stage="demo">
      <header className="topbar tour-bar">
        {logo}
        <a className="tour-back" href={'./tour.html' + options + '#roadmap'}>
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
      </header>
      <PlanBoard
        plan={roadmap}
        role="owner"
        person={null}
        pending={false}
        activeTheme={theme}
        isSample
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
  const t = copy[tr.language]
  const [cat, setCat] = useState(() => THEMES.find((c) => c.id === query.get('theme')) ?? defaultCat)
  const [appearance, setAppearance] = useState<Appearance>(isAppearance(mode) ? mode : 'light')
  const scheme = colorScheme(cat.id, appearance, useSystemDark())
  const practice = query.get('view') === 'roadmap'
  const options = '?lang=' + tr.language + '&theme=' + cat.id + '&mode=' + appearance
  const home = './?lang=' + tr.language
  const [plan, setPlan] = useState(() => progressExample(query.get('paper'))?.plan ?? example.plan)
  const [resetCount, setResetCount] = useState(0)
  const book = examplePlan(SAMPLE_PLAN, tr.language, plan)
  const task = book.tasks.find((item) => item.id === example.taskId)!
  const parts = task.subtasks!
  const { percent } = metrics(parts)
  const steps = parts.map((item) => item.value).join(',')
  const trial =
    (cat === defaultCat && appearance === 'light' ? '?lang=' + tr.language : options) +
    (steps === defaultSteps ? '' : '&paper=' + steps)

  // Back from a demo should restore this trial without touching any saved board.
  useLayoutEffect(() => {
    if (!practice && location.search !== trial)
      history.replaceState(history.state, '', trial + location.hash)
  }, [practice, trial])

  useLayoutEffect(() => {
    const root = document.documentElement
    root.dataset.theme = cat.id
    root.dataset.scheme = scheme
    document.title = 'Purrgress · ' + (practice ? t.roadmap : t.tour)
  }, [cat, scheme, practice, t])
  useLayoutEffect(() => {
    const anchor = location.hash.slice(1)
    if (anchor && !practice) document.getElementById(anchor)?.scrollIntoView()
  }, [practice])

  const logo = (
    <a
      href={practice ? './tour.html' + trial + '#roadmap' : '#tour'}
      className="brand-lockup pg-lockup"
      aria-label="Purrgress"
    >
      <Brand theme={cat.id} scheme={scheme} perfect={false} cue={null} />
    </a>
  )

  if (practice) return <PracticeBoard theme={cat.id} logo={logo} options={trial} />

  const demo = (show = '') =>
    './' +
    options +
    (show ? '&show=' + show : '') +
    (show === 'finish' ? '' : '&paper=' + steps) +
    '#demo'
  return (
    <main className="app-shell tour-page" id="tour">
      <header className="topbar tour-bar">
        {logo}
        <span className="tour-label">{t.tour}</span>
        <nav aria-label={t.tour}>
          <a href="#features">{t.features}</a>
          <a href="#roadmap">{t.roadmap}</a>
        </nav>
        <LanguagePicker />
        <a className="tour-primary" href={home} aria-label={t.open} title={t.open}>
          {t.open} <ArrowUpRight size={16} />
        </a>
      </header>
      <section className="tour-sample" aria-labelledby="tour-title">
        <div className="tour-intro">
          <div className="tour-print" aria-hidden="true">
            <NightCover />
            <CatSticker cat={cat} />
          </div>
          <h1 id="tour-title">{book.project.name}</h1>
          <p>{t.intro}</p>
          <a className="tour-link" href={demo()}>
            {t.board} <ArrowRight size={17} />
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
            onProgress={(id, value) => setPlan(replaceTask(book, advance(task, id, value)))}
          />
          <div className="tour-hint">
            <p role="status">{percent === 100 ? t.result : t.hint}</p>
            <button
              type="button"
              onClick={() => {
                setPlan(example.plan)
                setResetCount((n) => n + 1)
              }}
            >
              <RotateCcw size={14} /> {t.reset}
            </button>
          </div>
        </div>
      </section>

      <section className="tour-themes" aria-labelledby="cats">
        <div>
          <h2 id="cats">{t.themes}</h2>
          <p>{t.themeHelp}</p>
          {dualCoat(cat.id) ? (
            <AppearanceSwitcher mode={appearance} onChange={setAppearance} />
          ) : (
            <span className="tour-mode">
              {scheme === 'dark' ? <Moon size={16} /> : <Sun size={16} />}
              {cat.name} · {scheme === 'dark' ? tr('Tối') : tr('Sáng')}
            </span>
          )}
        </div>
        <div className="tour-cats">
          {THEMES.map((item) => (
            <button
              type="button"
              key={item.id}
              aria-pressed={item.id === cat.id}
              onClick={() => setCat(item)}
            >
              <CatSticker cat={item} />
              <span>{item.name}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="tour-group" id="features">
        <div>
          <h2>{t.tryIt}</h2>
          <p>{t.fresh}</p>
        </div>
        <div className="tour-rows">
          {[
            [tr('Danh sách'), t.list, ''],
            [tr('Sơ đồ phụ thuộc'), t.graph, 'map'],
            [tr('Tiến độ từng phần'), t.mixed, 'progress'],
            [tr('Đầu vào và đầu ra'), t.io, 'io'],
            [tr('Phân bổ thời gian'), t.load, 'workload'],
            [tr('Mốc bàn giao'), t.checkpoint, 'milestone'],
            [tr('Thông tin dự án'), t.details, 'details'],
            [t.finish, t.finishText, 'finish'],
          ].map(([label, description, view]) => (
            <a key={view} href={demo(view)}>
              <strong>{label}</strong>
              <span>{description}</span>
              <ArrowUpRight size={17} />
            </a>
          ))}
        </div>
      </section>
      <section className="tour-group" id="planning">
        <h2>{t.start}</h2>
        <div className="tour-rows">
          <a href={home + '#brief'}>
            <strong>{tr('Tạo dự án')}</strong>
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
            <a href={home + '#import'}>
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
      </section>
      <section className="tour-host" id="hosting">
        <h2>{t.host}</h2>
        <div>
          <div className="tour-host-copy">
            <h3>{t.team}</h3>
            <p>{t.teamText}</p>
            <h3>{t.agent}</h3>
            <p>{t.agentText}</p>
          </div>
          <TourPhoto
            caption={'Linh · ' + tr('Lời mời')}
            src="./invitation.jpg"
            height={449}
            alt={'Linh · ' + tr('Biên tập') + ' · ' + tr('Người đóng góp')}
          />
          <TourPhoto
            caption={'An · ' + tr('Thông báo')}
            src="./notifications.jpg"
            height={422}
            alt={
              tr('{0} đã nhận vai trò', 'Linh') + '. ' + tr('{0} đã hoàn tất công việc', 'Linh') + '.'
            }
          />
        </div>
      </section>

      <section className="tour-roadmap" id="roadmap">
        <div>
          <div>
            <h2>{t.roadmap}</h2>
            <p>{t.roadmapIntro}</p>
          </div>
          <a className="tour-link" href={'./tour.html' + trial + '&view=roadmap'}>
            {t.roadBoard} <ArrowRight size={17} />
          </a>
        </div>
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
                  <th scope="row">{t[key][0]}</th>
                  <td>{t[key][1]}</td>
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </section>
      <footer className="tour-end">
        <a href="#tour">Purrgress · {t.tour}</a>
        {process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1' && <Privacy page="tour" />}
        <a className="tour-link" href={home}>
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
