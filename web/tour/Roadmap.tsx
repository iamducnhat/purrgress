'use client'
import { TemporaryBar } from '@/components/TemporarySession'
import { temporaryTab, tabHref } from '@/lib/browser-storage'
import { useEffect, useState, type ReactNode } from 'react'
import { ArrowLeft, Download } from 'lucide-react'
import { useAccountLanguage, useLanguage } from '@/components/Language'
import Brand from '@/components/Brand'
import { useThemeSurface } from '@/components/useThemeSurface'
import { useSystemDark } from '@/components/AppearanceSwitcher'
import { download } from '@/components/Files'
import PlanBoard from '@/components/board/PlanBoard'
import { validateProjectPlan } from '@/lib/plan-validation'
import { colorScheme, isAppearance, THEMES, type ThemeId } from '@/lib/themes'
import { copy, roadmapPlan } from './data'
import { routeSearch } from '@/lib/site-navigation'
import { usePreferences } from '@/components/usePreferences'
import { useCloud, type Cloud } from '@/lib/cloud/use-cloud'
import { enabled } from '@/lib/cloud/client'
import AccountNav from '@/components/cloud/AccountNav'
import CloudLibrary from '@/components/cloud/Library'

// Open a real board from an inbox without putting its name or tasks in a URL.
function TourAccount({ cloud }: { cloud: Cloud }) {
  const tr = useLanguage()
  const [opened, show] = useState(false)
  const [move, leave] = useState<{ id?: string; task?: string }>()
  const id = move?.id ?? cloud.current?.id
  function settings(target: 'account' | 'author') {
    history.pushState({}, '', tabHref('./?lang=' + tr.language + '&settings=' + target + '#account'))
    location.reload()
  }
  useEffect(() => {
    if (!move || !id) return
    history.pushState(
      { pt: { screen: 'cloud', entry: id }, focusTask: move.task },
      '',
      tabHref('./?lang=' + tr.language + '#board'),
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
        <a className="tour-back" href={'./' + options + '#roadmap'}>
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
      {temporaryTab && <TemporaryBar cloud={cloud} />}
      <p className="tour-sandbox-note">{t.sandbox}</p>
      <PlanBoard
        plan={roadmap}
        role="owner"
        person={null}
        pending={false}
        activeTheme={theme}
        isSample
        undatedSample
        initialTaskId={new URLSearchParams(location.search).get('idea') ?? undefined}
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

export default function Roadmap() {
  const [query] = useState(() => new URLSearchParams(location.search))
  const mode = query.get('mode')
  const cloud = useCloud()
  const prefs = usePreferences(cloud.hydrated, cloud.account?.id)
  useAccountLanguage(prefs.personal.language)
  const theme = THEMES.find((c) => c.id === query.get('theme'))?.id ?? prefs.defaultTheme.theme
  const scheme = colorScheme(
    theme,
    isAppearance(mode) ? mode : prefs.defaultTheme.mode,
    useSystemDark(),
  )
  useThemeSurface(theme, scheme)
  const back = routeSearch('home', query.toString())
  const logo = (
    <a
      href={'./' + routeSearch('link', query.toString())}
      className="brand-lockup pg-lockup"
      aria-label="Purrgress"
    >
      <Brand theme={theme} scheme={scheme} perfect={false} cue={null} />
    </a>
  )
  return <PracticeBoard cloud={cloud} theme={theme} logo={logo} options={back} />
}
