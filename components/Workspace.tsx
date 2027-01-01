'use client'

import { TemporaryBar } from './TemporarySession'
import { browserStorage, draftStorage, temporaryTab, tabHref } from '@/lib/browser-storage'
import type { ComponentProps, ContextType } from 'react'
import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { draftKey, writeCapture } from '@/lib/capture-draft'
import { DisplayProvider, DisplayButton } from './Display'
import { LanguageProvider, LanguagePicker, useLanguage, useAccountLanguage } from './Language'
import { offers } from '@/lib/cloud/offers'
import { usePreferences } from './usePreferences'
import { finderAccess } from '@/lib/action-suggestions'
import FocusPanel from './board/FocusPanel'
import { AccountSettings, ProjectCopyPanel, preferenceError } from './SettingsPanels'
import { overrideKey } from '@/lib/library'
import { presets, mergeDisplay } from '@/lib/display'
import { saveLocalOverride, scopedWrite, type Preferences } from '@/lib/preferences'
import type { Result, Scope } from '@/lib/preferences'
import {
  captionCount,
  captionExample,
  shiftDay,
  type SamplePlace,
  keepSamplePlace,
} from '@/lib/practice'
import { translator } from '@/lib/i18n'
import { browserLanguage, type Language } from '@/lib/languages'
import { REPOSITORY_URL } from '@/lib/public-links'
import { freeToolsName, freeToolsHref, syncPageMeta } from '@/lib/page-meta'
import { examplePlan } from '@/lib/example-language'
import CatSticker from '@/components/CatSticker'
import { completion, sample, targetPeriod } from '@/brand/purrgress/sample.mjs'
import { duration } from '@/brand/purrgress/motion.mjs'
import Brand, { type Celebration } from './Brand'
import {
  ArrowUpRight,
  ArrowRight,
  ArrowRightLeft,
  FolderPlus,
  X,
  ChevronDown,
  ChevronRight,
  Download,
  FolderClosed,
  CloudCheck,
  RefreshCw,
  CirclePlay,
  UserRoundPlus,
} from 'lucide-react'
import {
  DEFAULT_THEME,
  isThemeId,
  THEMES,
  type ThemeId,
  APPEARANCE_KEY,
  DEFAULT_APPEARANCE,
  isAppearance,
  colorScheme,
  dualCoat,
  type Appearance,
} from '@/lib/themes'
import { carriesTourTheme, type ThemeChoice } from '@/lib/theme-settings'
import { homeSection } from '@/lib/site-navigation'
import { useSystemDark } from './AppearanceSwitcher'
import {
  DRAFT_KEY,
  restoreDraft,
  encodeDraft,
  draftMode,
  type DraftMode,
  type Origin,
} from '@/lib/draft'
import { newBrief, basicPlan, promptForPlan, type Brief } from '@/lib/intake'
import { parseProjectPlanJson, validateProjectPlan } from '@/lib/plan-validation'
import {
  LAUNCH_PLAN,
  SAMPLE_PLAN,
  permissionExample,
  progressExample,
  matrixExample,
  scheduleExample,
} from '@/lib/sample-plan'
import {
  ACTIVE_KEY,
  readLibrary,
  libraryChanged,
  removeEntry,
  saveEntry,
  STORAGE_ERROR,
  THEME_KEY,
  type Entry,
} from '@/lib/library'
import type { ProjectPlan } from '@/lib/types'
import type { Coverage } from '@/lib/planning/proposal'
import { download } from './Files'
import { ReviewBar, ReviewChecks } from './setup/Review'
import { enabled, sandbox, hostedCodes, roleText, rpc, type Change } from '@/lib/cloud/client'
import { useCloud } from '@/lib/cloud/use-cloud'
import CloudLibrary from './cloud/Library'
import Sharing from './cloud/Sharing'
import LinkedRole from './cloud/LinkedRole'
import LocalSave from './cloud/LocalSave'
import StorageTransfer, {
  type NextStep,
  type StorageChoice,
  type TransferResult,
} from './cloud/StorageTransfer'
import CopyProjects, { type CopyChoice } from './cloud/CopyProjects'
import AccountNav from './cloud/AccountNav'
import { fragment, type Ticket } from '@/lib/cloud/links'
import Account from './cloud/Account'
import Library from './Library'
import Home from './Home'
import { type FilmMark, type TrialBoard } from '@/lib/rehearsal'
import { useThemeSurface } from './useThemeSurface'
import ThemePicker from './ThemePicker'
import BoardDialog from './board/BoardDialog'
import PlanBoard, { type DemoView, type ReviewBoard } from './board/PlanBoard'
import Onboarding from './setup/Onboarding'
import { fetchProposal } from './setup/Agent'
import { fetchReview } from '@/lib/hosted/review'
import { planReturn } from '@/lib/hosted/plan-return'
import { Privacy } from './HostedTools'
import {
  allowed,
  measure,
  onBoardSave,
  onCreated,
  onReview,
  example as sampleBoard,
} from '@/lib/hosted/usage'
import ImportPlan from './setup/ImportPlan'
import QuickStart, { type QuickInput } from './QuickStart'
import QuickImport from './setup/QuickImport'
import type { ImportSource } from '@/lib/plan-file'
import { taskCandidate, looksLikePlanJson } from '@/lib/quick-plan'
import { PracticeProvider } from '@/web/tour/PracticeState'

import { lazy, Suspense } from 'react'
import { TemplatesContext } from './templates/LibraryLink'
import { readTemplate, type Template } from '@/lib/templates'
import { readProposal, fingerprint, type Proposal } from '@/lib/changes'
import { fetchItem } from '@/lib/hosted/review'
import {
  directScreen,
  hubEntry,
  Navigation,
  SiteLink,
  useTrackerHistory,
  type Stage,
  type Place,
} from './Navigation'

import { ReviewContext, ProofPrompt, useProofRequest } from './evidence/Entry'
import { hasReports } from '@/lib/cloud/reports'
const SharePanel = lazy(() => import('./evidence/SharePanel'))
const WorkPanel = lazy(() => import('./evidence/WorkPanel'))
const Rehearsal = lazy(() => import('./product/Rehearsal'))
const Discovery = lazy(() => import('@/web/tour/Discovery'))
const Pricing = lazy(() => import('./cloud/Billing'))

function PricingLoading({ compact = false }: { compact?: boolean }) {
  const tr = useLanguage()
  const Title = compact ? 'h2' : 'h1'
  return (
    <section id="plans" className="pg-pricing" aria-busy="true">
      <header className="pg-plan-intro">
        <Title>{compact ? tr('So sánh các gói') : tr('Bảng giá')}</Title>
      </header>
      <p className="pg-plans-loading" role="status">
        {tr('Đang tải…')}
      </p>
    </section>
  )
}

// A shared tour link can arrive before the requested section has loaded.
// Honour it once, unless the visitor has started doing something else.
function followHomeLinks(play: (open: boolean) => void) {
  let cancel: (() => void) | undefined
  function follow() {
    cancel?.()
    const id = homeSection(location.hash)
    // #watch owns a dialog. It has no scroll target, and should not keep
    // a MutationObserver alive while a visitor is editing the example.
    if (id === 'watch') {
      play(true)
      return
    }
    play(false)
    if (!id) return
    const target = document.getElementById(id)
    if (target) {
      target.scrollIntoView({ block: 'start' })
      return
    }
    const controller = new AbortController()
    const observer = new MutationObserver(() => {
      const section = document.getElementById(id)
      if (!section) return
      stop()
      if (homeSection(location.hash) === id) section.scrollIntoView({ block: 'start' })
    })
    function stop() {
      observer.disconnect()
      controller.abort()
      cancel = undefined
    }
    cancel = stop
    for (const event of [
      'input',
      'focusin',
      'keydown',
      'pointerdown',
      'touchstart',
      'wheel',
      'scroll',
    ]) {
      window.addEventListener(event, stop, { signal: controller.signal, passive: true })
    }
    observer.observe(document.querySelector('main') ?? document.body, {
      childList: true,
      subtree: true,
    })
  }
  // Re-selecting the same fragment doesn't fire hashchange.
  function retry(event: MouseEvent) {
    const anchor = event.target instanceof Element && event.target.closest('a')
    if (
      anchor &&
      !event.defaultPrevented &&
      anchor.getAttribute('href') === location.hash &&
      !event.metaKey &&
      !event.ctrlKey &&
      !event.shiftKey &&
      !event.altKey
    )
      follow()
  }
  follow()
  window.addEventListener('hashchange', follow)
  window.addEventListener('click', retry)
  return () => {
    cancel?.()
    window.removeEventListener('hashchange', follow)
    window.removeEventListener('click', retry)
  }
}
const TemplateHub = lazy(() => import('./templates/TemplateHub'))
function describeError(error: unknown) {
  if (error instanceof Error && error.message === 'stale')
    return 'Dự án đã thay đổi ở thẻ khác. Mở bản mới nhất trước khi tiếp tục.'
  if (error instanceof Error && error.message === 'invalid')
    return 'Nội dung vượt giới hạn hoặc không còn hợp lệ. Hãy kiểm tra tệp JSON.'
  return STORAGE_ERROR
}

// A reversible preview for the pristine sample only. Edits in the full board
// produce a different plan and must never be replaced by a one-click reset.
const unlockedSample = permissionExample(SAMPLE_PLAN, true)

type PromptProps = { prompts: Record<Language, string> }

function WorkspaceProviders({
  guards,
  ...display
}: ComponentProps<typeof DisplayProvider> & { guards: ContextType<typeof Navigation> }) {
  return (
    <Navigation.Provider value={guards}>
      <DisplayProvider {...display} />
    </Navigation.Provider>
  )
}

export default function Workspace(props: PromptProps) {
  return (
    <LanguageProvider>
      <Editor {...props} />
    </LanguageProvider>
  )
}

function Editor({ prompts }: PromptProps) {
  const tr = useLanguage()
  const [displayPanel, setDisplayPanel] = useState<string | null>(null)
  const [quickOpen, setQuickOpen] = useState(false)
  const [input, setInput] = useState<QuickInput>({ name: '', tasks: '' })
  const [cue, setCue] = useState<Celebration | null>(null)
  useEffect(() => {
    if (!cue) return
    const end = setTimeout(() => setCue(null), duration[cue.kind])
    return () => clearTimeout(end)
  }, [cue])
  const [ready, setReady] = useState(false)
  const cloud = useCloud()
  const proof = useProofRequest(cloud.account?.id ?? '')
  const [evidence, setEvidence] = useState<{
    id: string
    account: string
    task?: string
    share?: boolean
    sharing?: boolean
  }>()
  const [reopen, setReopen] = useState('')
  const [hubId, setHubId] = useState<string>()
  const [hubSeed, setSeed] = useState<ProjectPlan | Template>()
  const [route, setStage] = useState<Stage>('home')
  const draftFrom = useRef<'home' | 'projects' | 'demo'>('home')
  const [fromProjectSettings, setFromProjectSettings] = useState(false)
  const [accountPanel, setAccountPanel] = useState<
    | 'link'
    | 'account'
    | 'return-settings'
    | 'return-author'
    | 'join'
    | 'settings'
    | 'display-name'
    | 'passkeys'
    | 'author'
    | null
  >(null)
  const [arrival, setArrival] = useState<Ticket | null>(null)
  const [loginHere, setLoginHere] = useState<false | 'save' | { id: string; next?: NextStep }>(
    false,
  )
  const [awaitingStorage, setAwaitingStorage] = useState<{ id: string; next?: NextStep }>()
  const [resumeRequest, setResumeRequest] = useState<{
    board: string
    account: string
    next: NextStep
  }>()
  const [creatingLogin, setCreatingLogin] = useState(false)
  const [storage, setStorage] = useState<StorageChoice | null>(null)
  const [transferNotice, setTransferNotice] = useState('')
  useEffect(() => {
    if (!transferNotice || resumeRequest) return
    const timer = setTimeout(() => setTransferNotice(''), 6500)
    return () => clearTimeout(timer)
  }, [transferNotice, resumeRequest])
  const [localNotice, setLocalNotice] = useState('')
  const [transfer, setTransfer] = useState<CopyChoice | null>(null)
  const [sharing, setSharing] = useState(false)
  const stage = route === 'cloud' && !cloud.current ? 'projects' : route
  const publicHome = ready && stage === 'home'
  const libraryPage = stage === 'projects'
  const launching = stage === 'home' || libraryPage
  const [returnFromPolar, setReturnFromPolar] = useState<'return' | 'sandbox'>()
  const [homeCoat, tryCoat] = useState<ThemeChoice>()
  const remote = stage === 'cloud' ? cloud.current : null
  function openLog(task?: string, share = false) {
    if (remote && cloud.account)
      setEvidence({ id: remote.id, account: cloud.account.id, task, share })
  }
  const hasNewer =
    !!remote &&
    !!cloud.info?.projects.some((p) => p.id === remote.id && p.revision > remote.revision)
  const [browserTheme, setTheme] = useState<ThemeId>(DEFAULT_THEME)
  const [demoTheme, setDemoTheme] = useState<ThemeId | null>(null)
  const [browserMode, setMode] = useState<Appearance>(DEFAULT_APPEARANCE)
  const [demoMode, setDemoMode] = useState<Appearance | null>(null)
  const [preview, setPreview] = useState<(ThemeChoice & { scope: Scope; revision: string }) | null>(
    null,
  )
  const [themeIssue, setThemeIssue] = useState<Result>('ok')
  const prefersDark = useSystemDark()
  const [entries, setEntries] = useState<Entry[]>([])
  const [active, setActive] = useState<Entry | null>(null)
  const [example, setDemo] = useState(SAMPLE_PLAN)
  const mark = useRef<FilmMark | undefined>(undefined)
  const watchAgain = useRef<FilmMark | undefined>(undefined)
  const [film, setFilm] = useState<{ resume?: FilmMark }>()
  const [tried, markEdited] = useState(false)
  type NewTrial = TrialBoard | { plain: true; task?: string; period?: string }
  const [replacement, askTrial] = useState<NewTrial>()
  const [trialAction, chooseTrial] = useState<'pick' | 'save' | 'copy'>()
  const [trialError, showTrialError] = useState('')
  const [trial, setTrial] = useState<TrialBoard>()
  const showExercises = example === SAMPLE_PLAN || example === unlockedSample
  const photo = useMemo(
    () => examplePlan(SAMPLE_PLAN, tr.language, example),
    [example, tr.language],
  )
  const demo = trial?.plan ?? photo

  const project = remote
    ? { id: remote.id, name: remote.plan.project.name, cloud: true }
    : stage === 'board' && active
      ? { id: active.id, name: active.plan.project.name, cloud: false, sample: active.sample }
      : stage === 'demo'
        ? { id: 'demo', name: demo.project.name, cloud: false, sample: true }
        : undefined
  const prefs = usePreferences(ready && cloud.hydrated, cloud.account?.id, project, {
    theme: browserTheme,
    mode: browserMode,
  })
  useAccountLanguage(prefs.personal.language)
  const { theme, mode } = prefs.currentTheme
  const showSave = !temporaryTab && active && !cloud.account && localNotice === active.id
  const latest = active && entries.find((e) => e.id === active.id)
  const changed = stage === 'board' && active && active.revision !== latest?.revision
  const [generation, setGeneration] = useState(0)
  const [initialPeriod, setInitialPeriod] = useState<string>()
  const [initialTask, setInitialTask] = useState<string>()
  const [demoView, setDemoView] = useState<DemoView>()
  const samplePositionRef = useRef<SamplePlace | undefined>(undefined)
  const [sampleShift, setSampleShift] = useState<ReturnType<typeof shiftDay>>()
  type ImportRequest = ImportSource & { quickInput?: typeof input; accountId?: string }
  const [restart, setRestart] = useState<{ kind: 'brief' | 'import'; file?: ImportRequest } | null>(
    null,
  )
  const [carriedInput, setCarriedInput] = useState<typeof input>()
  const [incomingFile, setIncomingFile] = useState<string>()
  const [draft, setDraft] = useState<ProjectPlan | null>(null)
  const [incoming, setIncoming] = useState('')
  const [received, receive] = useState<Proposal>()
  const [keep, setKeep] = useState(false)
  const [lastDraftMode, setLastDraftMode] = useState<DraftMode>('brief')
  const [origin, setOrigin] = useState<Origin>('brief')
  const [brief, setBrief] = useState<Brief | null>(null)
  const reviewBoard = useRef<ReviewBoard>(null)
  const [coverage, setCoverage] = useState<Coverage[]>([])
  const [notes, setNotes] = useState<string[]>([])
  const [step, setStep] = useState(0)
  const [source, setSource] = useState('')
  const [importName, setImportName] = useState<string>()
  const [importOrder, setImportOrder] = useState<number[]>()
  const listSource = useMemo(
    () =>
      stage === 'review' &&
      origin === 'import' &&
      !source.trimStart().startsWith('{') &&
      !!taskCandidate(source, true),
    [stage, origin, source],
  )
  const [customPrompt, setCustomPrompt] = useState('')
  const [warning, setWarning] = useState('')
  const [storageWarning, setStorageWarning] = useState('')
  const navigation = useTrackerHistory(
    ready,
    {
      // A direct link can reopen the account screen. Opening a sheet from the
      // library should not push a new page each time it is inspected.
      screen: stage === 'home' && accountPanel === 'link' ? 'account' : stage,
      step,
      entry: stage === 'templates' ? hubId : (remote?.id ?? active?.id),
    },
    visit,
    cloud.busy,
  )
  const trying = stage === 'home' && homeCoat
  const activeTheme = trying ? trying.theme : stage === 'demo' && demoTheme ? demoTheme : theme
  const activeMode = trying ? trying.mode : stage === 'demo' && demoMode ? demoMode : mode
  const displayTheme = preview?.theme ?? activeTheme
  const scheme = colorScheme(displayTheme, preview?.mode ?? activeMode, prefersDark)
  useThemeSurface(displayTheme, scheme, ready)
  function openTheme(scope: Scope) {
    const initial =
      scope === 'account' && project ? prefs.defaultTheme : { theme: activeTheme, mode: activeMode }
    setThemeIssue('ok')
    setPreview({ ...initial, scope, revision: prefs.revision(scope) })
  }
  function chooseTheme() {
    openTheme(project ? 'project' : 'account')
  }
  async function saveTheme(reset = false) {
    if (!preview || prefs.saving) return
    const { scope, revision } = preview
    const value = { theme: preview.theme, mode: preview.mode }
    const result = await prefs.save(scope, { kind: 'theme', value: reset ? null : value }, revision)
    if (result !== 'ok') {
      setThemeIssue(result)
      return
    }
    if (
      process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1' &&
      stage !== 'demo' &&
      !reset &&
      preview.theme !== theme
    )
      measure('theme_saved', preview.theme)
    if (!prefs.userId && scope === 'account') {
      setTheme(preview.theme)
      if (dualCoat(preview.theme)) setMode(preview.mode)
    }
    tryCoat(undefined)
    setDemoTheme(null)
    setDemoMode(null)
    setPreview(null)
  }
  async function saveLanguage(language: Language) {
    return prefs.save('account', { kind: 'language', value: language }, prefs.revision('account'))
  }
  const current = THEMES.find((t) => t.id === displayTheme) ?? THEMES[1]

  useEffect(() => {
    let alive = true
    const controller = new AbortController()
    Promise.resolve().then(async () => {
      if (!alive) return
      const landing = new URL(window.location.href)
      const billingLanding =
        process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1' && enabled && planReturn(landing)
      const scanned = enabled ? fragment(landing.hash) : null
      if (!billingLanding && !scanned && landing.hash.startsWith('#display=')) {
        setDisplayPanel(landing.hash)
        landing.hash = ''
        window.history.replaceState(window.history.state, '', landing)
      }
      if (scanned) {
        window.history.replaceState({}, '', landing.pathname + landing.search)
        setArrival(scanned)
        setAccountPanel('join')
      }
      const screen = scanned
        ? 'projects'
        : billingLanding
          ? 'pricing'
          : directScreen(landing.hash, landing.pathname)
      if (screen === 'projects' || screen === 'pricing') setStage(screen)
      const requested = window.history.state?.pt
      let restored = false
      try {
        const selected = browserStorage().getItem(THEME_KEY)
        if (isThemeId(selected)) setTheme(selected)
        const selectedMode = browserStorage().getItem(APPEARANCE_KEY)
        if (isAppearance(selectedMode)) setMode(selectedMode)
        const library = readLibrary(browserStorage())
        const remembered =
          (screen === 'board' && requested?.entry) || browserStorage().getItem(ACTIVE_KEY)
        const current = library.entries.find((e) => e.id === remembered)
        setEntries(library.entries)
        if (current && screen === 'board' && requested?.screen !== 'cloud') {
          setActive(current)
          setStage('board')
        }
        if (library.skipped)
          setStorageWarning(
            'Một số bản lưu không đọc được. Các bản đó vẫn còn nguyên trên trình duyệt.',
          )
      } catch {
        setStorageWarning(STORAGE_ERROR)
      }
      const ticket =
        process.env.NEXT_PUBLIC_PURRGRESS_STATIC === '1' &&
        process.env.NEXT_PUBLIC_PURRGRESS_HOSTED !== '1'
          ? undefined
          : /^#review=([\w-]{43})$/.exec(window.location.hash)?.[1]
      const extra =
        process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1'
          ? /^#(recipe|changes)=([\w-]{43})$/.exec(landing.hash)
          : null
      if (!ticket && !extra) {
        try {
          const backup = restoreDraft(draftStorage().getItem(DRAFT_KEY))
          if (backup) {
            restored = true
            setKeep(true)
            setDraft(backup.plan)
            setBrief(backup.brief)
            setOrigin(backup.origin)
            setSource(backup.source)
            setImportName(backup.listName)
            setImportOrder(backup.listOrder)
            setStep(backup.step)
            setNotes(backup.notes)
            setCoverage(backup.coverage)
            setLastDraftMode(backup.mode)
            if (backup.mode === 'import' && backup.brief) {
              try {
                const plain = validateProjectPlan(basicPlan(backup.brief)).plan
                if (plain)
                  setCustomPrompt(
                    promptForPlan(prompts[backup.brief.language], plain, backup.brief, false),
                  )
              } catch {
                /* An unfinished calendar can still return to editing. */
              }
            }
            const next =
              screen === 'brief' && backup.brief
                ? 'brief'
                : screen === 'import'
                  ? 'import'
                  : screen === 'review' && backup.plan
                    ? 'review'
                    : backup.mode
            if (screen && draftMode(screen))
              setStage((previous) => (previous === 'board' ? previous : next))
          }
        } catch {
          setStorageWarning(
            'Chưa khôi phục được bản nháp của thẻ này. Các dự án đã tạo vẫn được giữ riêng.',
          )
        }
      }
      // A tour can arrive at any planning entry. Never carry trial settings
      // onto a direct board, sign-in, invitation or billing link.
      if (!scanned && !billingLanding && carriesTourTheme(screen, landing.searchParams)) {
        const url = new URL(window.location.href)
        const params = url.searchParams
        const start = screen === 'home' && params.get('start') === '1'
        if (start && url.hash !== '#watch') setQuickOpen(true)
        const cat = params.get('theme')
        const appearance = params.get('mode')
        if (isThemeId(cat)) {
          if (screen === 'home') {
            tryCoat({
              theme: cat,
              mode: isAppearance(appearance) ? appearance : DEFAULT_APPEARANCE,
            })
          } else {
            setTheme(cat)
            if (dualCoat(cat) && isAppearance(appearance)) setMode(appearance)
          }
        }
        for (const key of ['start', 'trial', 'theme', 'mode']) params.delete(key)
        window.history.replaceState(window.history.state, '', url)
      }
      if (screen === 'home' && landing.searchParams.get('permission') === '1')
        setDemo(unlockedSample)
      if (screen === 'demo') {
        // Share only a synthetic example. Query options never modify the saved
        // preferences, account, project selection or draft in this browser.
        const url = new URL(window.location.href)
        const coat = url.searchParams.get('theme')
        if (isThemeId(coat)) setDemoTheme(coat)
        const requestedMode = url.searchParams.get('mode')
        if (isAppearance(requestedMode)) setDemoMode(requestedMode)
        const show = url.searchParams.get('show')
        if (
          show === 'assign' ||
          show === 'workflow' ||
          show === 'deadline' ||
          show === 'assist' ||
          show === 'eisenhower' ||
          show === 'gantt' ||
          show === 'map' ||
          show === 'io' ||
          show === 'workload' ||
          show === 'overview' ||
          show === 'milestone' ||
          show === 'details'
        ) {
          setDemoView(show)
          if (show === 'eisenhower' || show === 'gantt' || show === 'map' || show === 'io')
            setInitialPeriod('')
        }
        if (show === 'workflow') setInitialPeriod(SAMPLE_PLAN.periods[1].id)
        if (show === 'eisenhower') setDemo(matrixExample())
        else if (show === 'gantt') {
          setDemo(scheduleExample())
          setSampleShift(shiftDay(url.searchParams.get('shift')))
        } else if (show === 'captions') {
          const trial = captionExample(
            translator(browserLanguage()),
            captionCount(url.searchParams.get('captions')),
            url.searchParams.get('withReview') === '1',
          )
          setDemo(trial.plan)
          setInitialTask(trial.task.id)
          setInitialPeriod(trial.task.periodId)
        } else if (show === 'product-hunt') {
          setDemo(LAUNCH_PLAN)
          setInitialPeriod(targetPeriod(LAUNCH_PLAN, 'project'))
          setDemoTheme('calico-cat')
          setDemoMode('light')
        } else if (show === 'finish') {
          setDemo(sample(SAMPLE_PLAN, 'project'))
          setInitialPeriod(targetPeriod(SAMPLE_PLAN, 'project'))
        } else if (show === 'progress' || url.searchParams.has('paper')) {
          const paper = progressExample(url.searchParams.get('paper'))
          if (paper) {
            setDemo(permissionExample(paper.plan, url.searchParams.get('permission') === '1'))
            if (show === 'progress') setInitialTask(paper.taskId)
            if (show === 'permission') setInitialTask('xac-nhan')
            if (show === 'selection') setInitialTask('tuyen-anh')
          }
        }
        url.searchParams.delete('trial')
        url.searchParams.delete('paper')
        url.searchParams.delete('permission')
        url.searchParams.delete('theme')
        url.searchParams.delete('mode')
        // Keep the launch board selected so a reload restores its last checkbox.
        if (show !== 'product-hunt') url.searchParams.delete('show')
        window.history.replaceState(window.history.state, '', url)
        setStage('demo')
      }
      if (screen === 'templates') {
        setHubId(hubEntry(landing.hash))
        setStage('templates')
      }
      if (screen === 'account' && enabled) {
        const focus = landing.searchParams.get('settings')
        setAccountPanel(focus === 'account' ? 'settings' : focus === 'author' ? 'author' : 'link')
        if (focus) {
          const cleaned = new URL(location.href)
          cleaned.searchParams.delete('settings')
          window.history.replaceState(window.history.state, '', cleaned)
        }
      }
      if (
        screen === 'board' &&
        requested?.screen === 'cloud' &&
        enabled &&
        typeof requested.entry === 'string' &&
        /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(requested.entry)
      ) {
        const focus = window.history.state?.focusTask
        if (typeof focus === 'string' && focus.length <= 100) setInitialTask(focus)
        setReopen(requested.entry)
        return
      }
      if (screen === 'brief' && !restored) {
        setBrief(newBrief(browserLanguage()))
        setStage('brief')
      }
      if (screen === 'import' && !restored) setStage('import')
      if (
        (process.env.NEXT_PUBLIC_PURRGRESS_STATIC !== '1' ||
          process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1') &&
        ticket
      ) {
        // Remove the private review key before starting any asynchronous work.
        window.history.replaceState({}, '', window.location.pathname + window.location.search)
        try {
          const plan =
            process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1'
              ? await fetchReview(ticket, controller.signal)
              : await fetchProposal(ticket, controller.signal)
          if (!alive) return
          setActive(null)
          setDraft(plan)
          setOrigin('agent')
          if (process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1') onReview(measure, plan, 'agent')
          setStage('review')
        } catch {
          if (!alive) return
          if (process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1') measure('problem', 'draft')
          setWarning(
            'Không mở được bản nháp từ agent. Đường dẫn có thể đã hết hạn. Bạn vẫn có thể nhập tệp JSON.',
          )
          setActive(null)
          setStage('import')
        }
      }
      if (process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1' && extra) {
        window.history.replaceState({}, '', landing.pathname + landing.search)
        setActive(null)
        setStage('projects')
        try {
          const kind = extra[1] === 'recipe' ? 'template' : 'changes'
          const data = await fetchItem(kind, extra[2], controller.signal)
          if (!alive) return
          if (kind === 'template') {
            setSeed(readTemplate(data))
            setHubId(undefined)
            setStage('templates')
          } else {
            const suggestion = readProposal(data)
            receive(suggestion)
            try {
              const library = readLibrary(browserStorage())
              const matching = []
              for (const entry of library.entries) {
                if ((await fingerprint(entry.plan)) === suggestion.base) matching.push(entry)
              }
              if (!alive) return
              if (matching.length === 1) {
                setActive(matching[0])
                setStage('board')
              }
            } catch {
              /* Let the user pick the cloud or local board. */
            }
          }
        } catch {
          if (!alive) return
          setWarning(
            'Không mở được bản nháp từ agent. Đường dẫn có thể đã hết hạn. Bạn vẫn có thể nhập tệp JSON.',
          )
        }
      }
      if (billingLanding && !scanned) {
        setReturnFromPolar(landing.searchParams.get('billing') === 'sandbox' ? 'sandbox' : 'return')
        landing.searchParams.delete('billing')
        window.history.replaceState(window.history.state, '', landing)
      }
      setReady(true)
    })
    return () => {
      alive = false
      controller.abort()
    }
  }, [prompts])

  // The server checks the signed-in person's membership before returning a
  // board. A reload never substitutes a local project for a shared one.
  const openShared = useEffectEvent(async (id: string) => {
    if (cloud.account) {
      if (!(await cloud.open(id))) setStage('cloud')
    } else setWarning('Hãy đăng nhập để mở lại dự án trên tài khoản.')
    setReopen('')
    setReady(true)
  })
  useEffect(() => {
    if (!reopen || !cloud.hydrated) return
    let alive = true
    queueMicrotask(() => {
      if (alive) void openShared(reopen)
    })
    return () => {
      alive = false
    }
  }, [reopen, cloud.hydrated])
  useEffect(() => {
    if (!ready) return
    function displayLink() {
      if (!window.location.hash.startsWith('#display=')) return
      const hash = window.location.hash
      const state = window.history.state
      const screen = state?.pt?.screen
      const old = screen && screen !== 'home' ? '#' + (screen === 'cloud' ? 'board' : screen) : ''
      window.history.replaceState(
        state,
        '',
        window.location.pathname + window.location.search + old,
      )
      if (!document.querySelector('[aria-modal="true"]')) setDisplayPanel(hash)
    }
    window.addEventListener('hashchange', displayLink)
    return () => window.removeEventListener('hashchange', displayLink)
  }, [ready])
  useEffect(() => {
    if (
      !ready ||
      (process.env.NEXT_PUBLIC_PURRGRESS_STATIC === '1' &&
        process.env.NEXT_PUBLIC_PURRGRESS_HOSTED !== '1')
    )
      return
    function receive() {
      const code = /^#(review|changes|recipe)=([\w-]{43})$/.exec(window.location.hash)?.[0]
      const invite = enabled ? fragment(window.location.hash) : null
      if (!code && !invite) return
      if (invite) {
        setArrival(invite)
        setAccountPanel('join')
      } else if (code) setIncoming(code)
      window.history.replaceState(
        window.history.state,
        '',
        window.location.pathname +
          window.location.search +
          (window.history.state?.pt?.screen && window.history.state.pt.screen !== 'home'
            ? '#' +
              (window.history.state.pt.screen === 'cloud'
                ? 'board'
                : window.history.state.pt.screen)
            : ''),
      )
    }
    window.addEventListener('hashchange', receive)
    return () => window.removeEventListener('hashchange', receive)
  }, [ready])
  useEffect(() => {
    if (!keep || !ready || (!draftMode(stage) && stage !== 'home' && stage !== 'projects')) return
    let active = true
    const data = {
      mode: draftMode(stage) ? stage : lastDraftMode,
      brief,
      plan: draft,
      source,
      listName: importName,
      listOrder: importOrder,
      origin,
      notes,
      coverage,
      step,
    }
    function write() {
      if (!active) return
      try {
        const raw = encodeDraft(data)
        if (raw.length > 4 * 1024 * 1024) throw new Error()
        draftStorage().setItem(DRAFT_KEY, raw)
      } catch {
        try {
          draftStorage().removeItem(DRAFT_KEY)
        } catch {}
        setKeep(false)
        setStorageWarning(
          'Không giữ được bản nháp sau khi tải lại. Bạn vẫn có thể tiếp tục trong thẻ đang mở.',
        )
      }
    }
    const timer = window.setTimeout(write, 220)
    window.addEventListener('pagehide', write)
    return () => {
      active = false
      window.clearTimeout(timer)
      window.removeEventListener('pagehide', write)
    }
  }, [
    keep,
    ready,
    stage,
    lastDraftMode,
    brief,
    draft,
    origin,
    source,
    importName,
    importOrder,
    coverage,
    notes,
    step,
  ])
  useEffect(() => {
    if (!ready) return
    function syncLibrary(event: StorageEvent) {
      if (!libraryChanged(event.key)) return
      try {
        if (event.storageArea !== browserStorage()) return
        const library = readLibrary(browserStorage())
        setEntries(library.entries)
        if (library.skipped)
          setStorageWarning('Một số bản lưu không đọc được. Hãy kiểm tra bản sao trước khi sửa.')
      } catch {
        setStorageWarning(STORAGE_ERROR)
      }
    }
    window.addEventListener('storage', syncLibrary)
    return () => window.removeEventListener('storage', syncLibrary)
  }, [ready])
  useLayoutEffect(() => {
    if (publicHome) return followHomeLinks((on) => setFilm(on ? {} : undefined))
  }, [publicHome])
  useLayoutEffect(() => {
    if (!ready) return
    if (document.activeElement?.matches('.pg-capture textarea')) return
    if (stage === 'import' && process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1') {
      const url = new URL(window.location.href)
      if (url.searchParams.get('focus') === 'mcp') {
        // ImportPlan consumes this once, on mount. Let the dialog own focus.
        url.searchParams.delete('focus')
        window.history.replaceState(window.history.state, '', url)
        return
      }
    }
    if (stage === 'home' && homeSection(window.location.hash)) return
    window.scrollTo(0, 0)
    const title = document.querySelector<HTMLElement>('main h1')
    if (title && !title.closest('[inert]')) {
      title.tabIndex = -1
      title.focus({ preventScroll: true })
    }
  }, [ready, stage, step])

  useEffect(() => {
    if (ready) syncPageMeta(stage, tr.language, tr('Dự án của bạn'))
  }, [ready, stage, tr])
  function forgetDraft() {
    if (!keep) return
    setKeep(false)
    try {
      draftStorage().removeItem(DRAFT_KEY)
    } catch {
      setStorageWarning('Không thể gỡ bản nháp tạm. Hãy đóng thẻ khi đã xong.')
    }
  }
  function remember(id: string) {
    try {
      browserStorage().setItem(ACTIVE_KEY, id)
    } catch {
      setStorageWarning('Không thể ghi nhớ màn hình đang mở trên trình duyệt này.')
    }
  }
  function visit(place: Place, fromHistory: boolean) {
    if (draftMode(stage)) setLastDraftMode(stage)
    setArrival(null)
    setAccountPanel(null)
    setInitialPeriod(undefined)
    setInitialTask(undefined)
    setDemoView(undefined)
    if (stage === 'cloud' && place.screen !== 'cloud') cloud.leave()
    if (stage === 'board') remember('')
    setActive(null)
    switch (place.screen) {
      case 'projects':
      case 'pricing':
        go(place.screen)
        return
      case 'templates':
        setHubId(place.entry)
        setSeed(undefined)
        go('templates')
        return
      case 'demo':
        go('demo')
        return
      case 'brief': {
        if (!brief && fromHistory) break
        if (!brief && hasDraft) {
          openDraft()
          return
        }
        if (!brief) setBrief(newBrief(tr.language))
        const saved = place.step ?? (brief ? step : 0)
        setStep(Number.isInteger(saved) && saved >= 0 && saved <= 3 ? saved : 0)
        go('brief')
        return
      }
      case 'import': {
        if (fromHistory && !hasDraft) break
        go('import')
        return
      }
      case 'review':
        if (draft) {
          go('review')
          return
        }
        break
      case 'cloud': {
        if (cloud.current?.id === place.entry && cloud.current) {
          go('cloud')
          return
        }
        if (
          cloud.account &&
          place.entry &&
          cloud.info?.projects.some((p) => p.id === place.entry)
        ) {
          setReopen(place.entry)
          setReady(false)
          return
        }
        break
      }
      case 'board': {
        const item = entries.find((e) => e.id === (place.entry ?? active?.id))
        if (item) {
          resume(item)
          return
        }
        break
      }
      case 'account':
        if (enabled) setAccountPanel('link')
        break
    }
    go(place.screen === 'board' || place.screen === 'cloud' ? 'projects' : 'home')
  }
  function go(next: Stage) {
    // Typing the first line makes hasDraft true. That must not change where
    // Back leads, even after switching between planning, import and review.
    if (draftMode(next) && (stage === 'home' || stage === 'projects' || stage === 'demo'))
      draftFrom.current = stage
    setTransferNotice('')
    setResumeRequest(undefined)
    setWarning('')
    if (next !== 'demo') chooseTrial(undefined)
    setFilm(undefined)
    askTrial(undefined)
    setStage(next)
  }
  function openHub(source?: ProjectPlan | Template, destination?: string) {
    if (cloud.busy || !navigation.allow()) return
    if (stage === 'board') remember('')
    if (stage === 'cloud') cloud.leave()
    setHubId(destination)
    setSeed(source)
    setAccountPanel(null)
    setActive(null)
    setQuickOpen(false)
    setInitialTask(undefined)
    setInitialPeriod(undefined)
    go('templates')
  }
  function home() {
    navigatePage('home')
  }
  function backFromDraft() {
    if (draftFrom.current !== 'demo') {
      navigatePage(draftFrom.current)
      return
    }
    if (cloud.busy || !navigation.allow()) return
    if (draftMode(stage)) setLastDraftMode(stage)
    go('demo')
  }
  function navigatePage(page: 'home' | 'projects' | 'pricing') {
    if (cloud.busy || !navigation.allow()) return
    setAccountPanel(null)
    if (stage === 'cloud') {
      setEvidence(undefined)
      setSharing(false)
      cloud.leave()
    }
    if (stage === 'board') remember('')
    if (draftMode(stage)) setLastDraftMode(stage)
    setActive(null)
    setInitialTask(undefined)
    setInitialPeriod(undefined)
    setDemoView(undefined)
    if (page === 'home' && stage === 'home') {
      if (homeSection(window.location.hash))
        window.history.replaceState(window.history.state, '', location.pathname + location.search)
      window.scrollTo(0, 0)
    }
    setQuickOpen(false)
    go(page)
  }
  function resume(entry: Entry, taskId?: string, periodId?: string) {
    setInitialPeriod(periodId)
    setInitialTask(taskId)
    setActive(entry)
    remember(entry.id)
    go('board')
  }
  function showReview(
    plan: ProjectPlan,
    from: Origin,
    advice: string[] = [],
    evidence: Coverage[] = [],
  ) {
    if (process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1') onReview(measure, plan, from)
    setCoverage(evidence)
    setNotes(advice)
    setDraft(plan)
    setOrigin(from)
    go('review')
  }
  function reviseManual(plan: ProjectPlan) {
    if (!draft || origin === 'import' || origin === 'agent' || !draft.tasks.length) {
      showReview(plan, 'brief')
      return
    }
    const oldLinks = new Map(draft.milestones.map((m) => [m.id, m.taskIds]))
    const milestones = plan.milestones.map((m) => ({ ...m, taskIds: oldLinks.get(m.id) ?? [] }))
    // Tasks entered before choosing a schedule have no dates or assignments yet.
    const initialList =
      origin === 'brief' &&
      draft.periods.length === 1 &&
      draft.goals.length === 1 &&
      draft.project.name === draft.project.objective &&
      draft.tasks.every(
        (t) =>
          t.description === t.title &&
          t.definitionOfDone === t.title &&
          !t.dueDate &&
          !t.assigneeIds.length &&
          !t.dependsOn.length &&
          !t.subtasks &&
          t.status === 'todo',
      )
    const tasks = initialList
      ? draft.tasks.map((t) => ({ ...t, periodId: plan.periods[0].id, goalId: plan.goals[0].id }))
      : draft.tasks
    const kept = { ...plan, schemaVersion: draft.schemaVersion, tasks, milestones }
    const checked = validateProjectPlan(kept)
    if (!checked.plan) {
      setWarning(
        'Lịch, người hoặc mục tiêu mới không còn khớp các việc đã nhập. Hãy khôi phục lựa chọn cũ hoặc về danh sách để mở bản nháp trước.',
      )
      return
    }
    const preserved = coverage.length
      ? plan.project.successCriteria.map(
          (criterion) =>
            coverage.find((row) => row.criterion === criterion) ?? { criterion, tasks: [] },
        )
      : []
    showReview(kept, origin, notes, preserved)
  }
  function backToEdit() {
    if (!draft) return
    if (origin !== 'import' && origin !== 'agent') {
      setStep(3)
      go('brief')
      return
    }
    if (!listSource) setSource(JSON.stringify(draft, null, 2))
    go('import')
  }
  function store(entry: Entry, onSaved?: (at: number) => void): string | null {
    try {
      const saved = saveEntry(browserStorage(), entry)
      onSaved?.(saved.updated)
      setActive(saved)
      setEntries((items) => [saved, ...items.filter((i) => i.id !== entry.id)])
      setStorageWarning('')
      setWarning('')
      return null
    } catch (error) {
      if (
        process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1' &&
        !entry.sample &&
        !sampleBoard(entry.plan)
      )
        measure('problem', 'save')
      const message = describeError(error)
      setWarning(message)
      return message
    }
  }
  async function confirmPlan() {
    if (stage !== 'review' || !draft || cloud.busy) return
    const id = crypto.randomUUID()
    const online = !!cloud.destination && !!cloud.account
    const error = online
      ? await cloud.create(draft)
      : store({ id, plan: draft, revision: 0, updated: 0, sample: false })
    if (!error) {
      navigation.freshDraft()
      navigation.replaceNext()
      forgetDraft()
      if (!online) {
        if (process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1' && allowed())
          onCreated(measure, draft, origin, document.referrer)
        remember(id)
        if (!cloud.account) setLocalNotice(id)
        else cloud.dismissOffer()
      }
      setDraft(null)
      // Keep the quick-start form on Back, a failed save or another import.
      // Clear only the exact input that led to the project just saved.
      if (origin === 'import' && carriedInput) {
        setInput((current) => (current === carriedInput ? { name: '', tasks: '' } : current))
      }
      setCarriedInput(undefined)
      setImportName(undefined)
      setImportOrder(undefined)
      setSource('')
      setBrief(null)
      setStep(0)
      setCustomPrompt('')
      go(online ? 'cloud' : 'board')
    }
  }
  async function openFromInbox(id: string, taskId?: string, showLog?: boolean) {
    if (draftMode(stage)) return tr('Hoàn tất bản nháp trước khi mở bảng khác.')
    const error = await cloud.open(id)
    if (error) return error
    if (stage === 'board') remember('')
    setInitialPeriod(undefined)
    setInitialTask(showLog ? undefined : taskId)
    setEvidence(
      showLog && cloud.account ? { id, account: cloud.account.id, task: taskId } : undefined,
    )
    setActive(null)
    setSharing(false)
    setGeneration((i) => i + 1)
    go('cloud')
    void cloud.refresh()
    return null
  }
  function chooseCopies(view: () => void) {
    if (!cloud.account || !cloud.info || cloud.busy) return
    const projects = entries.filter((e) => !e.sample)
    if (projects.length)
      setTransfer({ user: cloud.account, personal: cloud.info.personal, projects, view })
  }
  function chooseStorage(source: StorageChoice['source'], next?: NextStep) {
    if (cloud.busy || changed || ('sample' in source && source.sample)) return
    if (!launching && !navigation.allowStorage()) return
    if (!cloud.account) {
      setLoginHere({ id: source.id, next })
      return
    }
    if (!cloud.info) return
    setStorage({ user: cloud.account, personal: cloud.info.personal, source, next })
  }
  // A sign-in initiated by Project settings returns to the choice. It never
  // starts a transfer and cannot attach a different project after navigation.
  useEffect(() => {
    if (!awaitingStorage) return
    const account = cloud.account,
      info = cloud.info,
      busy = cloud.busy
    const eligible =
      stage === 'board' && active?.id === awaitingStorage.id && !changed && !active.sample
    if (eligible && (!account || !info || busy)) return
    let current = true
    queueMicrotask(() => {
      if (!current) return
      setAwaitingStorage(undefined)
      if (eligible && account && info) {
        setStorage({
          user: account,
          personal: info.personal,
          source: active,
          next: awaitingStorage.next,
        })
      }
    })
    return () => {
      current = false
    }
  }, [awaitingStorage, active, stage, changed, cloud.account, cloud.info, cloud.busy])

  function finishTransfer(result: TransferResult) {
    setStorage(null)
    setLocalNotice('')
    setSharing(false)
    setInitialTask(undefined)
    setInitialPeriod(undefined)
    setDemoView(undefined)
    setWarning('')
    cloud.dismissOffer()
    if (result.removed && !launching) navigation.replaceNext()
    if (result.place === 'account') {
      if (result.removed) {
        writeCapture(draftKey(result.removed), null)
        setEntries((items) => items.filter((i) => i.id !== result.removed))
      }
      if (result.retained) {
        setStorageWarning(
          'Đã lưu trên tài khoản. Bản trên trình duyệt vẫn còn. Hãy kiểm tra cả hai bản trước khi xóa.',
        )
      }
      remember('')
      setActive(null)
      void cloud.refresh()
      go('cloud')
      if (storage?.next && storage.user.id === cloud.account?.id && !result.retained) {
        setResumeRequest({ board: result.id, account: storage.user.id, next: storage.next })
      }
    } else {
      if (result.removed) writeCapture(draftKey(result.removed, cloud.account?.id), null)
      cloud.leave()
      resume(result.saved)
    }
    if (result.place !== 'account' || !result.retained) {
      setTransferNotice(
        result.removed
          ? result.place === 'account'
            ? 'Đã chuyển lên tài khoản.'
            : 'Đã chuyển về trình duyệt này.'
          : 'Đang mở bản sao. Bản gốc vẫn ở nơi cũ.',
      )
    }
  }
  async function update(next: ProjectPlan, change?: Change) {
    const result = parseProjectPlanJson(JSON.stringify(next))
    if (!result.plan) {
      const issue = result.issues.find((i) => i.severity === 'error')
      return (
        (issue?.path ?? '') +
        ' ' +
        (issue ? tr.issue(issue.message) : tr('Không thể lưu kế hoạch.'))
      )
    }
    if (stage === 'review') {
      // The original checklist can't express board edits (dates, assignments,
      // dependencies). Keep a lossless source if the user goes back to edit.
      if (listSource) {
        setSource(JSON.stringify(result.plan, null, 2))
        setImportName(undefined)
        setImportOrder(undefined)
      }
      setDraft(result.plan)
      setWarning('')
      return null
    }
    let error: string | null = null
    let savedAt = 0
    if (stage === 'cloud' && remote) {
      const attachment = await proof.ask(remote, result.plan)
      if (attachment === null) return tr('Bạn đã hủy. Thay đổi chưa được lưu.')
      error = await cloud.update(result.plan, change, attachment)
    } else if (stage === 'board' && active)
      error = store({ ...active, plan: result.plan }, (at) => {
        savedAt = at
      })
    else if (stage === 'demo') {
      markEdited(true)
      if (trial) {
        setTrial({ ...trial, plan: result.plan, shift: undefined })
      } else setDemo(result.plan)
    } else return tr('Không tìm thấy dự án đang mở.')

    // An unsaved edit, a deletion and a preview must never claim a win.
    if (!error) {
      if (stage === 'board' && showSave) setLocalNotice('')
      if (
        process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1' &&
        stage === 'board' &&
        active &&
        !active.sample &&
        allowed()
      ) {
        onBoardSave(measure, active.plan, result.plan, change?.taskId, {
          revision: active.revision,
          updated: active.updated,
          savedAt,
        })
      }
      const kind = plan && completion(plan, result.plan, change?.taskId)
      setCue(kind ? { kind, board: boardKey } : null)
    }
    return error
  }
  const hasDraft = !!(
    draft ||
    source.trim() ||
    keep ||
    (brief && (step || brief.name.trim() || brief.objective.trim() || brief.criteria.trim()))
  )
  const canKeepDraft = draftMode(stage) || (launching && hasDraft)
  const returning = entries.length > 0 || hasDraft || !!cloud.info?.projects.length
  const follow =
    resumeRequest &&
    remote?.id === resumeRequest.board &&
    remote.role === 'owner' &&
    !remote.archived &&
    cloud.account?.id === resumeRequest.account
      ? resumeRequest.next
      : undefined
  const showPlans = () => navigatePage('pricing')
  const showProjects = () => navigatePage('projects')
  function discard() {
    navigation.freshDraft()
    forgetDraft()
    setDraft(null)
    setCarriedInput(undefined)
    setImportName(undefined)
    setImportOrder(undefined)
    setSource('')
    setNotes([])
    setCoverage([])
    setBrief(null)
    setCustomPrompt('')
    setStep(0)
    cloud.setDestination('')
  }
  function start(kind: 'brief' | 'import', replace = false, name = '', file?: ImportRequest) {
    if (hasDraft && !replace) {
      setRestart({ kind, file })
      return
    }
    discard()
    setRestart(null)
    if (process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1')
      measure('planning_started', kind === 'import' ? 'json' : 'manual')
    setIncomingFile(file?.filename)
    if (kind === 'import' && file) {
      setSource(file.text)
      setCarriedInput(file.quickInput)
      setImportName(file.quickInput?.name.trim() || undefined)
      setImportOrder(file.quickInput?.listOrder)
      if (file.accountId && file.accountId === cloud.account?.id && cloud.info)
        cloud.setDestination(cloud.info.personal)
    }
    if (kind === 'brief') setBrief({ ...newBrief(tr.language), name })
    go(kind)
  }
  function remove(entry: Entry) {
    try {
      removeEntry(browserStorage(), entry)
      writeCapture(draftKey(entry.id), null)
      setEntries((items) => items.filter((i) => i.id !== entry.id))
      return null
    } catch (error) {
      return describeError(error)
    }
  }
  async function quickOnAccount(plan: ProjectPlan, preserveForm = false) {
    if (!cloud.account || !cloud.info) return tr('Chưa kết nối được tài khoản.')
    if (process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1') measure('planning_started', 'manual')
    const error = await cloud.create(plan, cloud.info.personal)
    if (error) return tr.message(error)
    setInitialPeriod(undefined)
    setInitialTask(undefined)
    setDemoView(undefined)
    setAccountPanel(null)
    if (!preserveForm) setInput({ name: '', tasks: '' })
    setQuickOpen(false)
    go('cloud')
    return null
  }
  function onQuick(
    plan: ProjectPlan,
    taskId?: string,
    look?: Template['appearance'],
    preserveForm = false,
  ) {
    const id = crypto.randomUUID()
    if (process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1') measure('planning_started', 'manual')
    const issue = store({ id, plan, revision: 0, updated: 0, sample: false })
    if (issue) return tr.message(issue)
    if (look) {
      const { theme, mode, preset, view } = look
      const applied = saveLocalOverride(browserStorage(), overrideKey(id), null, {
        theme,
        mode,
        layout: mergeDisplay(presets[preset], { start: view }),
      })
      if (applied !== 'ok') setWarning('Đã lưu dự án nhưng chưa áp dụng được giao diện.')
    }
    if (process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1' && allowed())
      onCreated(measure, plan, 'brief', document.referrer)
    setInitialPeriod(undefined)
    setInitialTask(taskId)
    setDemoView(undefined)
    setAccountPanel(null)
    if (!preserveForm) setInput({ name: '', tasks: '' })
    setQuickOpen(false)
    remember(id)
    if (!cloud.account) setLocalNotice(id)
    else cloud.dismissOffer()
    go('board')
    return null
  }
  function importQuickInput(onAccount = false) {
    const { tasks } = input
    const carry = looksLikePlanJson(tasks) || taskCandidate(tasks, true)
    start('import', false, '', {
      text: carry ? tasks : '',
      quickInput: carry ? input : undefined,
      accountId: onAccount ? cloud.account?.id : undefined,
    })
  }
  // Open a real editor on the displayed frame. The existing sample, local
  // library, connected project and any unfinished creation form stay separate.
  function saveTrial() {
    if (temporaryTab || stage !== 'demo') return
    // A saved demo can be edited locally, but can never authorize a
    // cloud copy, member invite, or real contribution.
    const id = crypto.randomUUID()
    const issue = store({ id, plan: demo, revision: 0, updated: 0, sample: true })
    if (issue) {
      showTrialError(tr.message(issue))
      return
    }
    if (samplePositionRef.current) keepSamplePlace(id, samplePositionRef.current)
    markEdited(false)
    setInitialTask(undefined)
    setInitialPeriod(undefined)
    setDemoView(undefined)
    remember(id)
    go('board')
  }
  function openFilm() {
    setFilm({ resume: mark.current })
  }
  function closeFilm() {
    setFilm(undefined)
    if (window.location.hash === '#watch')
      window.history.replaceState(
        window.history.state,
        '',
        window.location.pathname + window.location.search,
      )
  }
  function enterTrial(next: NewTrial, resume = false) {
    const source = 'plain' in next ? undefined : next
    const task = source?.plan.tasks.find((t) => t.id === next.task)
    if (!resume) {
      if (tried && !trial && source) setDemo(SAMPLE_PLAN)
      watchAgain.current = source?.film
      markEdited(false)
    }
    // Switching examples while the board is mounted must reset the
    // open task, graph, calendar and undo stack as a single operation.
    if (stage === 'demo') {
      setGeneration((g) => g + 1)
      window.scrollTo(0, 0)
    }
    setTrial(source)
    setDemoTheme(trying ? trying.theme : null)
    setDemoMode(trying ? trying.mode : null)
    setDemoView(source?.view)
    setSampleShift(source?.shift)
    setInitialPeriod('plain' in next ? next.period : (task?.periodId ?? ''))
    setInitialTask('plain' in next ? next.task : task?.id)
    setActive(null)
    go('demo')
  }
  function takeOver(next: NewTrial) {
    closeFilm()
    if (tried && (trial || !('plain' in next))) {
      askTrial(next)
      return
    }
    enterTrial(next, tried)
  }
  function resumeTrial() {
    // Canceling a replacement also preserves the current scroll and selection.
    if (stage === 'demo') {
      askTrial(undefined)
      return
    }
    enterTrial(trial ?? { plain: true }, true)
  }
  const launch = {
    onCreate: (name = '', seed?: ProjectPlan) => {
      start('brief', false, name)
      if (!hasDraft) setInput({ name: '', tasks: '' })
      if (seed && !hasDraft) {
        setBrief({
          ...newBrief(seed.project.language),
          name,
          objective: name,
          criteria: seed.project.successCriteria[0],
          cadence: 'phase',
          count: 1,
        })
        setDraft(seed)
        setOrigin('brief')
        setStep(1)
      }
    },
    onImport: () => start('import'),
    onSample: (task?: string, period?: string) => takeOver({ plain: true, task, period }),
  }
  const plan = remote
    ? remote.plan
    : stage === 'board'
      ? active?.plan
      : stage === 'review'
        ? draft
        : stage === 'demo'
          ? demo
          : null
  const boardKey = (remote?.id ?? (stage === 'board' ? active?.id : stage)) + '-' + generation
  const complete =
    stage !== 'review' && !!plan?.tasks.length && plan.tasks.every((t) => t.status === 'done')
  const celebrate = cue?.board === boardKey && (cue.kind === 'project') === complete ? cue : null
  const isSample = stage === 'demo' || (stage === 'board' && !!active?.sample)
  function exportPlan(content: ProjectPlan) {
    download(content, 'project-plan.json')
    if (
      process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1' &&
      stage === 'board' &&
      !isSample &&
      !sampleBoard(content)
    )
      measure('board_action', 'export')
  }
  const openDraft = () => {
    if (lastDraftMode === 'brief' && brief) go('brief')
    else if (lastDraftMode === 'import') go('import')
    else if (draft) go('review')
    else if (source) go('import')
    else if (brief) go('brief')
  }
  const repositoryLink = publicHome && (
    <a
      className="pg-repo"
      onClick={() => {
        if (process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1') measure('tool_used', 'github')
      }}
      href={REPOSITORY_URL}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={'GitHub · Purrgress · ' + tr('Mở ở thẻ mới ↗')}
    >
      GitHub <ArrowUpRight size={15} aria-hidden="true" />
    </a>
  )
  const keepOption = canKeepDraft && !temporaryTab && (
    <label className="pt-keep">
      <input
        type="checkbox"
        checked={keep}
        aria-label={tr('Giữ nháp khi tải lại thẻ này')}
        aria-describedby="draft-hint"
        onChange={(e) => (e.target.checked ? setKeep(true) : forgetDraft())}
      />
      <span className="keep-long">{tr('Giữ nháp khi tải lại thẻ này')}</span>
      <span className="keep-short">{tr('Giữ nháp')}</span>
      <small id="draft-hint">
        {keep
          ? tr('Chỉ trong thẻ này. Bạn cần chọn lại tài liệu.')
          : tr('Tải lại trang sẽ mất bản nháp.')}
      </small>
    </label>
  )
  return (
    <WorkspaceProviders
      guards={navigation.guards}
      panel={ready ? displayPanel : null}
      setPanel={setDisplayPanel}
      prefs={prefs}
      theme={openTheme}
    >
      {proof.request && <ProofPrompt request={proof.request} />}
      <TemplatesContext.Provider
        value={{
          open: openHub,
          account: cloud.account?.id,
          used: cloud.account ? () => openHub(undefined, 'used-templates') : undefined,
        }}
      >
        <main
          className="app-shell"
          data-stage={stage}
          onClickCapture={(event) => {
            // WebKit can leave focus on the document after a pointer click. Give
            // dialogs a real return target before the portal moves focus inside.
            if (!(event.target instanceof Element)) return
            const button = event.target.closest<HTMLButtonElement>('button[aria-haspopup="dialog"]')
            if (button && button !== document.activeElement && event.currentTarget.contains(button))
              button.focus({ preventScroll: true })
          }}
        >
          <span className="sr-only" role="status">
            {celebrate?.kind === 'project'
              ? tr('Purrfect. Bạn đã hoàn thành dự án!')
              : celebrate
                ? tr('Bạn đã hoàn thành kỳ này!')
                : ''}
          </span>
          <header className="topbar pg-nav">
            <div className="pt-breadcrumb">
              <SiteLink
                page="home"
                visit={home}
                className="brand-lockup pg-lockup"
                aria-label={tr('Purrgress · Trang chủ')}
              >
                <Brand theme={displayTheme} scheme={scheme} cue={celebrate} perfect={complete} />
              </SiteLink>
              {(stage === 'projects' || stage === 'pricing') && (
                <>
                  <ChevronRight size={14} />
                  <span className="pt-current">
                    {stage === 'projects' ? tr('Dự án') : tr('Bảng giá')}
                  </span>
                </>
              )}
              {!launching && stage !== 'pricing' && (
                <>
                  <ChevronRight size={14} />
                  <SiteLink
                    page="projects"
                    visit={showProjects}
                    className="pt-home-link"
                    aria-label={tr('Dự án · Về danh sách')}
                  >
                    <FolderClosed size={15} />
                    <span>{tr('Dự án')}</span>
                  </SiteLink>
                  <ChevronRight size={14} />
                  <span
                    className="pt-current"
                    data-user-content={stage === 'board' || !!remote || undefined}
                  >
                    {stage === 'templates'
                      ? tr('Thư viện mẫu')
                      : stage === 'demo'
                        ? tr('Bảng mẫu')
                        : stage === 'review'
                          ? tr('Duyệt bản nháp')
                          : stage === 'brief'
                            ? tr('Tạo dự án')
                            : stage === 'import'
                              ? tr('Nhập dự án')
                              : plan?.project.name}
                  </span>
                </>
              )}
            </div>
            {stage === 'demo' && (
              <aside className="pg-trial">
                <span title={tr('Mất khi tải lại')}>
                  <RefreshCw size={13} aria-hidden="true" />
                  <span className="pr-unsaved">{tr('Chưa lưu')}</span>
                  <span className="pr-guest">{tr('Bản thử · Chưa lưu')}</span>
                  <span className="visually-hidden">{tr('Mất khi tải lại')}</span>
                </span>
                {trial?.film && (
                  <button
                    type="button"
                    className="pr-again pt-ghost"
                    aria-haspopup="dialog"
                    title={tr('Xem lại video')}
                    aria-label={tr('Xem lại video')}
                    onClick={() => {
                      if (navigation.allow()) setFilm({ resume: watchAgain.current ?? trial.film })
                    }}
                  >
                    <CirclePlay size={18} aria-hidden="true" />
                    <span>{tr('Video')}</span>
                  </button>
                )}
                <button
                  type="button"
                  className="pt-quiet"
                  aria-haspopup="dialog"
                  onClick={() => {
                    showTrialError('')
                    chooseTrial('pick')
                  }}
                >
                  {tr('Lưu')} <ChevronDown size={15} />
                </button>
              </aside>
            )}
            <div className="topbar-actions">
              {!launching && keepOption}
              {remote?.role === 'owner' && (
                <button
                  className="pt-quiet pg-invite-button"
                  aria-haspopup="dialog"
                  aria-label={tr('Chia sẻ')}
                  title={tr('Chia sẻ')}
                  type="button"
                  disabled={cloud.busy}
                  onClick={() => setSharing(true)}
                >
                  <UserRoundPlus size={16} />
                  <span>{tr('Chia sẻ')}</span>
                </button>
              )}
              {plan && (
                <button
                  type="button"
                  className="pt-quiet export-action"
                  aria-label={tr('Tải JSON')}
                  title={tr('Tải JSON')}
                  onClick={() => exportPlan(plan)}
                >
                  <Download size={16} />
                  <span>{tr('Tải JSON')}</span>
                </button>
              )}
              {publicHome && (
                <nav className="pg-public-nav" aria-label={tr('Trang chủ')}>
                  <a className="pt-link pg-explore" href="#tour">
                    {tr('Khám phá')}
                  </a>
                  <SiteLink className="pt-link pg-price-link" page="pricing" visit={showPlans}>
                    {tr('Bảng giá')}
                  </SiteLink>
                </nav>
              )}
              {(publicHome || stage === 'pricing') && (
                <SiteLink
                  page="projects"
                  className="pt-quiet pg-open-projects"
                  aria-label={tr('Dự án')}
                  title={tr('Dự án của bạn')}
                  visit={showProjects}
                >
                  <FolderClosed size={16} />
                  <span>{tr('Dự án')}</span>
                </SiteLink>
              )}
              {repositoryLink}
              {ready &&
                cloud.hydrated &&
                !project &&
                !cloud.account &&
                !publicHome &&
                stage !== 'pricing' && <DisplayButton />}
              <LanguagePicker
                disabled={!prefs.ready || prefs.saving}
                onSelect={
                  cloud.account
                    ? (language) => {
                        void saveLanguage(language).then((status) => {
                          if (status !== 'ok') setWarning(preferenceError(tr, status))
                        })
                      }
                    : undefined
                }
              />
              <button
                type="button"
                className="choose-theme"
                disabled={!prefs.ready || prefs.saving}
                aria-haspopup="dialog"
                aria-label={tr('{0} · Chọn giao diện', current.name)}
                title={tr('Chọn giao diện')}
                onClick={chooseTheme}
              >
                <CatSticker cat={current} compact />
                <span>{current.name}</span>
                <ChevronDown size={14} />
              </button>
              {ready && enabled && (
                <AccountNav
                  cloud={cloud}
                  account={() => setAccountPanel('account')}
                  canEnter={!draftMode(stage)}
                  enter={openFromInbox}
                />
              )}
            </div>
          </header>
          {ready && temporaryTab && <TemporaryBar cloud={cloud} />}
          {(process.env.NEXT_PUBLIC_PURRGRESS_STATIC !== '1' ||
            process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1') &&
            incoming && (
              <div className="control-panel draft-row" role="status">
                <strong>{tr('Agent vừa gửi một bản nháp.')}</strong>
                <div className="tool-line">
                  <a
                    className="action"
                    rel="noreferrer noopener"
                    target="_blank"
                    href={tabHref(incoming.startsWith('#recipe=') ? '/templates' : '/') + incoming}
                  >
                    {tr('Mở ở thẻ mới ↗')}
                  </a>
                  <button className="text-action" type="button" onClick={() => setIncoming('')}>
                    {tr('Bỏ qua')}
                  </button>
                </div>
              </div>
            )}
          {changed && (
            <div className="pt-version" role="status">
              <RefreshCw size={17} />
              <span>
                {latest
                  ? tr('Dự án vừa được sửa trong thẻ khác.')
                  : tr(
                      'Bản lưu ở thẻ khác đã bị xóa hoặc không đọc được. Bạn vẫn có thể tải JSON.',
                    )}
              </span>
              {latest ? (
                <button
                  className="pt-quiet"
                  type="button"
                  onClick={() => {
                    if (!navigation.allow()) return
                    setGeneration((i) => i + 1)
                    resume(latest)
                    window.scrollTo(0, 0)
                  }}
                >
                  {tr('Mở bản mới nhất')}
                </button>
              ) : (
                <button className="pt-quiet" type="button" onClick={home}>
                  {tr('Về danh sách')}
                </button>
              )}
            </div>
          )}
          {cloud.problem && stage !== 'review' && (
            <p className="form-error" role="alert">
              {tr.message(cloud.problem)}
            </p>
          )}
          {received && launching && (
            <div className="pa-banner">
              <span>{tr('Mở dự án gốc để xem đề xuất của AI.')}</span>
              <button type="button" className="pt-quiet" onClick={() => receive(undefined)}>
                {tr('Đóng')}
              </button>
            </div>
          )}
          {storageWarning && (
            <p className="form-error" role="alert">
              {tr.message(storageWarning)}
            </p>
          )}
          {warning && stage !== 'review' && (
            <p className="form-error" role="alert">
              {tr.message(warning)}
            </p>
          )}
          {!ready ? (
            <div className="loading-state" role="status">
              {tr('Đang mở dự án…')}
            </div>
          ) : (
            <>
              {stage === 'templates' && (
                <Suspense fallback={<p role="status">{tr('Đang tải…')}</p>}>
                  <TemplateHub
                    requestProof={proof.ask}
                    id={hubId}
                    select={(id) => {
                      setSeed(undefined)
                      setHubId(id)
                    }}
                    seed={hubSeed}
                    entries={entries}
                    cloud={cloud}
                    create={onQuick}
                    createOnAccount={async (plan, workspace, taskId, look) => {
                      const userId = cloud.account?.id
                      if (
                        !userId ||
                        !cloud.info?.workspaces.some((w) => w.id === workspace && w.canCreate)
                      )
                        return tr('Tài khoản đã thay đổi. Hãy chọn lại nơi lưu.')
                      const warning = await cloud.create(
                        plan,
                        workspace,
                        undefined,
                        look
                          ? async (id) => {
                              try {
                                const base = await rpc<Preferences>('preferences', {
                                  userId,
                                  projectId: id,
                                })
                                if (base.project.revision) return
                                const { theme, mode, preset, view } = look
                                await rpc(
                                  'save_preferences',
                                  scopedWrite(userId, id, base, 'project', {
                                    theme,
                                    mode,
                                    layout: mergeDisplay(presets[preset], { start: view }),
                                  }),
                                )
                              } catch {
                                setWarning('Đã lưu dự án nhưng chưa áp dụng được giao diện.')
                              }
                            }
                          : undefined,
                      )
                      if (warning) return tr.message(warning)
                      setInitialTask(taskId)
                      setInitialPeriod(undefined)
                      go('cloud')
                      return null
                    }}
                    signIn={() => setAccountPanel('account')}
                    saveLocal={(entry, taskId) => {
                      const problem = store(entry)
                      if (problem) return tr.message(problem)
                      setInitialTask(taskId)
                      remember(entry.id)
                      setInitialPeriod(undefined)
                      go('board')
                      return null
                    }}
                    opened={(taskId) => {
                      setInitialTask(taskId)
                      setInitialPeriod(undefined)
                      go('cloud')
                    }}
                  />
                </Suspense>
              )}
              {launching && (
                <QuickImport
                  busy={!!restart || cloud.busy || !!preview || !!accountPanel}
                  open={(file) => start('import', false, '', file)}
                />
              )}
              {enabled &&
                cloud.hydrated &&
                cloud.account &&
                (accountPanel === 'settings' ||
                  accountPanel === 'author' ||
                  accountPanel === 'display-name' ||
                  accountPanel === 'passkeys') && (
                  <AccountSettings
                    key={cloud.account.id}
                    openAuthor={accountPanel === 'author'}
                    name={cloud.info?.displayName}
                    editName={cloud.info ? () => setAccountPanel('display-name') : undefined}
                    close={() => setAccountPanel(null)}
                    back={() =>
                      setAccountPanel(
                        fromProjectSettings
                          ? null
                          : accountPanel === 'author'
                            ? 'return-author'
                            : 'return-settings',
                      )
                    }
                    onLanguage={saveLanguage}
                    passkeys={
                      hostedCodes && !temporaryTab ? () => setAccountPanel('passkeys') : undefined
                    }
                  />
                )}
              {enabled &&
                accountPanel &&
                cloud.hydrated &&
                (!cloud.account || (accountPanel !== 'settings' && accountPanel !== 'author')) && (
                  <CloudLibrary
                    restore={
                      accountPanel === 'return-author'
                        ? 'author'
                        : accountPanel === 'return-settings'
                          ? 'settings'
                          : undefined
                    }
                    initialPasskeys={accountPanel === 'passkeys'}
                    editDisplayName={accountPanel === 'display-name'}
                    afterSignIn={accountPanel === 'settings' || accountPanel === 'author'}
                    onSettings={() => {
                      setFromProjectSettings(false)
                      setAccountPanel('settings')
                    }}
                    onAuthor={() => {
                      setFromProjectSettings(false)
                      setAccountPanel('author')
                    }}
                    key={(cloud.account?.id ?? 'auth') + '-' + (arrival?.code ?? '')}
                    cloud={cloud}
                    initial={arrival}
                    canEnter={!draftMode(stage)}
                    enter={() => {
                      if (stage === 'board') remember('')
                      setActive(null)
                      setInitialPeriod(undefined)
                      setInitialTask(undefined)
                      setSharing(false)
                      setGeneration((i) => i + 1)
                      go('cloud')
                    }}
                    join={accountPanel === 'join'}
                    onPricing={showPlans}
                    close={() => {
                      if (accountPanel === 'display-name' || accountPanel === 'passkeys') {
                        setAccountPanel('settings')
                        return
                      }
                      if (accountPanel === 'link') navigation.replaceNext()
                      setArrival(null)
                      setAccountPanel(null)
                    }}
                  />
                )}
              {libraryPage && (
                <Library
                  play={openFilm}
                  onTemplate={onQuick}
                  onTemplates={() => openHub()}
                  onTemplateUpdate={(id) => openHub(undefined, id)}
                  entries={entries}
                  cloud={cloud}
                  enter={(taskId) => {
                    setInitialTask(taskId)
                    go('cloud')
                  }}
                  onInvite={() => setAccountPanel('join')}
                  draftName={draft?.project.name || brief?.name || ''}
                  draftHint={
                    lastDraftMode === 'review'
                      ? tr('Bản nháp · Chờ duyệt')
                      : lastDraftMode === 'import'
                        ? tr('Bản nháp · Nhập dự án')
                        : tr('Bản nháp · Bước {0}/4', step + 1)
                  }
                  resume={resume}
                  hasDraft={hasDraft}
                  draftOptions={keepOption}
                  onDraft={openDraft}
                  onClearDraft={discard}
                  onRemove={remove}
                  onCopy={cloud.info ? chooseCopies : null}
                  onStorage={cloud.info ? chooseStorage : null}
                  {...launch}
                  onCreate={() => setQuickOpen(true)}
                />
              )}
              {stage === 'pricing' && (
                <Suspense fallback={<PricingLoading />}>
                  <Pricing
                    key={cloud.account?.id ?? 'guest'}
                    cloud={cloud}
                    returning={returning}
                    billingReturn={returnFromPolar}
                    signIn={() => setAccountPanel('account')}
                    onProjects={showProjects}
                    onStart={() => {
                      navigatePage('projects')
                      setQuickOpen(true)
                    }}
                  />
                </Suspense>
              )}
              {publicHome && (
                <PracticeProvider>
                  <Home
                    sample={photo}
                    theme={displayTheme}
                    onTheme={chooseTheme}
                    onSample={launch.onSample}
                    returning={returning}
                    quickDraft={!!(input.name || input.tasks)}
                    onProjects={showProjects}
                    onNew={() => setQuickOpen(true)}
                    onResume={hasDraft ? openDraft : undefined}
                    onTemplates={() => openHub()}
                    film={openFilm}
                    onResumeTrial={tried ? resumeTrial : undefined}
                    onImport={() => importQuickInput()}
                  />
                  <Suspense fallback={<p role="status">{tr('Đang tải…')}</p>}>
                    <Discovery
                      openSample={() => launch.onSample()}
                      theme={activeTheme}
                      appearance={activeMode}
                      scheme={scheme}
                      trialTheme={!!trying}
                      choose={(theme, mode) => tryCoat({ theme, mode })}
                      approved={example === unlockedSample}
                      onPermission={
                        showExercises
                          ? (approved) => setDemo(approved ? unlockedSample : SAMPLE_PLAN)
                          : undefined
                      }
                      protectInput={!!(temporaryTab || hasDraft || input.name || input.tasks)}
                      beforeRoadmap={
                        <section id="plans" className="pc-rates">
                          <SiteLink page="pricing" visit={showPlans}>
                            <span>
                              {tr('Bảng giá')} <ArrowRight size={18} />
                            </span>
                            <dl>
                              {offers.map(([tier, title, price]) => (
                                <div key={tier}>
                                  <dt>{title}</dt>
                                  <dd>{price}</dd>
                                </div>
                              ))}
                            </dl>
                            <small>{tr('USD/tháng')}</small>
                          </SiteLink>
                        </section>
                      }
                    />
                  </Suspense>
                </PracticeProvider>
              )}
              {film && (publicHome || libraryPage || stage === 'demo') && (
                <Suspense fallback={<p role="status">{tr('Đang tải…')}</p>}>
                  <Rehearsal
                    take={takeOver}
                    close={closeFilm}
                    resume={film.resume}
                    scene={film.resume?.scene}
                    mark={(value) => {
                      if (stage === 'demo') watchAgain.current = value
                      if (!film.resume?.scene) mark.current = value
                    }}
                  />
                </Suspense>
              )}
              {replacement && tried && (launching || stage === 'demo') && (
                <FocusPanel
                  title={tr('Bản thử còn thay đổi chưa lưu')}
                  close={() => askTrial(undefined)}
                >
                  <div className="pr-options">
                    <button type="button" onClick={resumeTrial}>
                      <b>{tr('Tiếp tục bản thử')}</b>
                      <ChevronRight size={16} />
                    </button>
                    <button type="button" onClick={() => enterTrial(replacement)}>
                      <span>{tr('Bỏ thay đổi và mở bản mới')}</span>
                      <ChevronRight size={16} />
                    </button>
                  </div>
                </FocusPanel>
              )}
              {stage === 'demo' && trialAction === 'pick' && (
                <FocusPanel title={tr('Dùng bản này')} close={() => chooseTrial(undefined)}>
                  <div className="pr-options">
                    {!temporaryTab && (
                      <button
                        type="button"
                        onClick={() => {
                          showTrialError('')
                          chooseTrial('save')
                        }}
                      >
                        <span>
                          <b>{tr('Giữ bản thử')}</b>
                          <small>{tr('Lưu thay đổi trên máy')}</small>
                        </span>
                        <ChevronRight size={16} />
                      </button>
                    )}
                    <button type="button" onClick={() => chooseTrial('copy')}>
                      <span>
                        <b>{tr('Dùng làm mẫu')}</b>
                        <small>{tr('Tiến độ bắt đầu từ 0')}</small>
                      </span>
                      <ChevronRight size={16} />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        chooseTrial(undefined)
                        setQuickOpen(true)
                      }}
                    >
                      {tr('Tạo dự án riêng')}
                      <FolderPlus size={16} />
                    </button>
                  </div>
                </FocusPanel>
              )}
              {stage === 'demo' && trialAction === 'save' && !temporaryTab && (
                <FocusPanel
                  title={tr('Lưu bản thử vào trình duyệt này?')}
                  back={() => chooseTrial('pick')}
                  close={() => chooseTrial(undefined)}
                >
                  <div className="pg-plan-body">
                    <p>
                      {tr(
                        'Giữ cả thay đổi của bạn. Bản thử chỉ lưu ở đây. Người khác dùng chung trình duyệt cũng có thể mở.',
                      )}
                    </p>
                    {trialError && (
                      <p role="alert" className="form-error">
                        {trialError}
                      </p>
                    )}
                    <button type="button" className="primary-action" onClick={saveTrial}>
                      {tr('Giữ bản thử')}
                    </button>
                  </div>
                </FocusPanel>
              )}
              {stage === 'demo' && trialAction === 'copy' && (
                <ProjectCopyPanel
                  plan={demo}
                  tools={{
                    id: 'demo',
                    create: (next) => onQuick(next, undefined, undefined, true),
                  }}
                  back={() => chooseTrial('pick')}
                  close={() => chooseTrial(undefined)}
                />
              )}
              {quickOpen && (launching || stage === 'demo') && (
                <BoardDialog
                  title={tr('Tạo dự án riêng')}
                  onClose={() => {
                    if (!cloud.busy) setQuickOpen(false)
                  }}
                >
                  <div className="pg-create-dialog">
                    <div>
                      <h2>{tr('Tạo dự án riêng')}</h2>
                      <button
                        type="button"
                        aria-label={tr('Đóng')}
                        className="pt-ghost"
                        disabled={cloud.busy}
                        onClick={() => setQuickOpen(false)}
                      >
                        <X size={18} />
                      </button>
                    </div>
                    <QuickStart
                      {...{ input, setInput, onQuick }}
                      signIn={enabled ? () => setCreatingLogin(true) : undefined}
                      busy={cloud.busy}
                      account={
                        cloud.account
                          ? {
                              ...cloud.account,
                              available: !!cloud.info,
                              full: cloud.projectSlots === 0,
                              create: quickOnAccount,
                            }
                          : undefined
                      }
                      onCreate={
                        hasDraft
                          ? undefined
                          : (name, seed, onAccount) => {
                              setQuickOpen(false)
                              launch.onCreate(name, seed)
                              // The new draft clears any previous destination. Carry over
                              // only the choice made for this particular project.
                              if (onAccount && cloud.info) cloud.setDestination(cloud.info.personal)
                            }
                      }
                      onImport={
                        hasDraft
                          ? undefined
                          : (onAccount) => {
                              setQuickOpen(false)
                              importQuickInput(onAccount)
                            }
                      }
                    />
                  </div>
                </BoardDialog>
              )}
              {creatingLogin && (
                <Account
                  close={() => setCreatingLogin(false)}
                  afterSignIn={() => {
                    if (launching || stage === 'demo') setQuickOpen(true)
                  }}
                />
              )}
              {launching && restart && (
                <BoardDialog title={tr('Đang có một bản nháp')} onClose={() => setRestart(null)}>
                  <div className="pt-modal-head">
                    <h2>{tr('Bạn muốn giữ bản nháp?')}</h2>
                  </div>
                  <p className="pt-hint">
                    {tr(
                      'Nếu bắt đầu lại, bạn sẽ mất những gì vừa nhập cho {0}.',
                      draft?.project.name || brief?.name || tr('dự án này'),
                    )}
                  </p>
                  <div className="pt-actions">
                    <button
                      className="pt-quiet pt-remove"
                      onClick={() => start(restart.kind, true, '', restart.file)}
                    >
                      {tr('Bỏ nháp và bắt đầu lại')}
                    </button>
                    <button
                      className="primary-action"
                      onClick={() => {
                        setRestart(null)
                        openDraft()
                      }}
                    >
                      {tr('Tiếp tục bản nháp')}
                    </button>
                  </div>
                </BoardDialog>
              )}
              {stage === 'brief' && brief && (
                <Onboarding
                  brief={brief}
                  setBrief={setBrief}
                  step={step}
                  setStep={setStep}
                  onBack={backFromDraft}
                  onReview={reviseManual}
                  accountId={cloud.account?.id}
                  onSuggestion={({ plan, notes, source, coverage }) =>
                    showReview(plan, source === 'platform' ? 'platform' : 'ai', notes, coverage)
                  }
                  hasDraft={!!draft?.tasks.length && origin !== 'import' && origin !== 'agent'}
                  template={prompts[brief.language]}
                  onImport={(text) => {
                    setCustomPrompt(text)
                    go('import')
                  }}
                />
              )}
              {stage === 'import' && (
                <ImportPlan
                  initialFilename={incomingFile}
                  listName={importName}
                  setListName={setImportName}
                  listOrder={importOrder}
                  setListOrder={setImportOrder}
                  source={source}
                  setSource={(value, newFile) => {
                    setSource(value)
                    if (newFile || !value.trim()) setCarriedInput(undefined)
                    setIncomingFile(undefined)
                  }}
                  prompt={customPrompt || prompts[tr.language]}
                  onBack={customPrompt ? () => go('brief') : backFromDraft}
                  brief={customPrompt ? brief : null}
                  onValid={(value, changes) => showReview(value, 'import', changes)}
                />
              )}
              {stage === 'review' && draft && (
                <ReviewChecks
                  plan={draft}
                  coverage={coverage}
                  notes={notes}
                  inspect={(id) => reviewBoard.current?.inspect(id)}
                  limits={
                    origin === 'ai' || origin === 'platform'
                      ? (brief?.constraints.trim() ?? '')
                      : ''
                  }
                />
              )}
              {transfer && cloud.account === transfer.user && (
                <CopyProjects choice={transfer} cloud={cloud} close={() => setTransfer(null)} />
              )}
              {storage && cloud.account === storage.user && (
                <StorageTransfer
                  choice={storage}
                  cloud={cloud}
                  entries={entries}
                  close={() => setStorage(null)}
                  record={(entry) =>
                    setEntries((items) => [entry, ...items.filter((i) => i.id !== entry.id)])
                  }
                  finish={finishTransfer}
                />
              )}
              {transferNotice && (stage === 'board' || remote) && (
                <div role="status" className="pg-place-notice">
                  <ArrowRightLeft size={16} />
                  <span>{tr.message(transferNotice)}</span>
                  {follow &&
                    (follow === 'invite' ||
                      (remote?.proof && (follow === 'proof' || hasReports))) && (
                      <button
                        type="button"
                        aria-haspopup="dialog"
                        className="pt-link pg-next-request"
                        disabled={cloud.busy || !!changed || hasNewer}
                        onClick={() => {
                          if (!navigation.allow()) return
                          setTransferNotice('')
                          setResumeRequest(undefined)
                          if (follow === 'invite') setSharing(true)
                          else openLog(undefined, follow === 'report')
                        }}
                      >
                        {follow === 'invite'
                          ? tr('Mời bạn vào nhóm')
                          : follow === 'report'
                            ? tr('Chia sẻ báo cáo')
                            : tr('Minh chứng và xác nhận')}
                        <ArrowRight size={15} />
                      </button>
                    )}
                  <button
                    type="button"
                    aria-label={tr('Đóng')}
                    className="pt-ghost"
                    onClick={() => {
                      setTransferNotice('')
                      setResumeRequest(undefined)
                    }}
                  >
                    <X size={16} />
                  </button>
                </div>
              )}
              {stage === 'board' && active && showSave && (
                <LocalSave
                  plan={active.plan}
                  login={() => setLoginHere('save')}
                  dismiss={() => {
                    setLocalNotice('')
                    cloud.dismissOffer()
                  }}
                />
              )}
              {stage === 'board' && loginHere && (
                <Account
                  close={() => setLoginHere(false)}
                  afterSignIn={() => {
                    if (typeof loginHere === 'object') setAwaitingStorage(loginHere)
                  }}
                />
              )}
              {remote && (
                <div className="shared-head">
                  <span
                    className="pt-sync"
                    data-update={hasNewer}
                    data-synced={!cloud.busy && !hasNewer && !cloud.problem && !remote.archived}
                    role="status"
                  >
                    <CloudCheck
                      size={16}
                      aria-label={
                        !cloud.busy && !hasNewer && !cloud.problem && !remote.archived
                          ? tr('Đã lưu trên tài khoản')
                          : undefined
                      }
                    />
                    <strong>{tr.message(roleText[remote.role])}</strong>
                    {remote.person && <LinkedRole board={remote} cloud={cloud} />}
                    <span
                      className="pt-save-label"
                      title={
                        !cloud.busy && !hasNewer && !cloud.problem && !remote.archived
                          ? tr('Đã lưu trên tài khoản')
                          : undefined
                      }
                    >
                      {cloud.busy
                        ? tr('Đang đồng bộ…')
                        : cloud.problem
                          ? tr('Kiểm tra đồng bộ')
                          : hasNewer
                            ? tr('Có phiên bản mới')
                            : remote.archived
                              ? tr('Đã lưu trữ · Chỉ xem')
                              : tr('Đã lưu')}
                    </span>
                  </span>
                  <div className="pt-actions">
                    <button
                      className="pt-link"
                      type="button"
                      aria-label={tr('Mở bản mới nhất')}
                      title={tr('Mở bản mới nhất')}
                      disabled={cloud.busy}
                      onClick={() => {
                        if (navigation.allow()) void cloud.open(remote.id)
                      }}
                    >
                      <RefreshCw size={15} />
                      {hasNewer && <span>{tr('Mở bản mới nhất')}</span>}
                    </button>
                  </div>
                </div>
              )}
              {remote && sharing && remote.role === 'owner' && (
                <Sharing
                  board={remote}
                  cloud={cloud}
                  report={
                    hasReports && !remote.archived && remote.proof
                      ? () => openLog(undefined, true)
                      : undefined
                  }
                  save={update}
                  close={() => setSharing(false)}
                />
              )}
              {plan && remote && !prefs.ready && !prefs.offline ? (
                <div className="loading-state" role="status">
                  {tr('Đang mở dự án…')}
                </div>
              ) : (
                plan && (
                  <ReviewContext.Provider
                    value={
                      remote?.proof
                        ? {
                            required: remote.proof.required,
                            manage: hasReports && remote.role === 'owner' && !remote.archived,
                            log: (task) => openLog(task),
                            share: () => openLog(undefined, true),
                          }
                        : null
                    }
                  >
                    {remote &&
                      evidence?.id === remote.id &&
                      evidence.account === cloud.account?.id && (
                        <Suspense fallback={null}>
                          {hasReports &&
                          evidence.share &&
                          remote.role === 'owner' &&
                          !remote.archived ? (
                            <SharePanel
                              key={remote.id}
                              board={remote}
                              account={evidence.account}
                              close={() => setEvidence(undefined)}
                            />
                          ) : (
                            <WorkPanel
                              key={remote.id}
                              board={remote}
                              task={evidence.task}
                              close={() => setEvidence(undefined)}
                              update={cloud.updateProof}
                              share={
                                hasReports
                                  ? () => setEvidence({ ...evidence, sharing: true })
                                  : undefined
                              }
                            />
                          )}
                          {hasReports &&
                            evidence.sharing &&
                            remote.role === 'owner' &&
                            !remote.archived && (
                              <Suspense fallback={null}>
                                <SharePanel
                                  key={remote.id}
                                  board={remote}
                                  account={evidence.account}
                                  close={() => setEvidence({ ...evidence, sharing: false })}
                                />
                              </Suspense>
                            )}
                        </Suspense>
                      )}
                    <PlanBoard
                      finder={
                        hostedCodes
                          ? finderAccess(cloud.account?.id, cloud.info, remote)
                          : undefined
                      }
                      projectActions={
                        project
                          ? {
                              storage:
                                enabled && !project.sample && (remote || active)
                                  ? (next) => chooseStorage((remote ?? active)!, next)
                                  : undefined,
                              share: remote?.role === 'owner' ? () => setSharing(true) : undefined,
                              blocked:
                                cloud.busy ||
                                !!changed ||
                                (!!cloud.account && !cloud.info) ||
                                hasNewer,
                              account: cloud.account
                                ? () => {
                                    setFromProjectSettings(true)
                                    setAccountPanel('settings')
                                  }
                                : undefined,
                              download: () => exportPlan(plan),
                            }
                          : undefined
                      }
                      patch={stage === 'board' || stage === 'cloud' ? received : undefined}
                      dismissPatch={() => receive(undefined)}
                      tools={
                        stage === 'board' && active
                          ? { id: active.id, create: onQuick }
                          : remote
                            ? { id: remote.id, create: onQuick }
                            : undefined
                      }
                      history={stage === 'board' ? active?.history : remote?.history}
                      draftAccount={remote ? cloud.account?.id : undefined}
                      sharedProject={remote?.id}
                      ref={stage === 'review' ? reviewBoard : undefined}
                      key={(remote?.id ?? active?.id ?? stage) + '-' + generation}
                      sampleTimeline={stage === 'demo'}
                      samplePositionRef={stage === 'demo' ? samplePositionRef : undefined}
                      initialView={stage === 'demo' ? demoView : undefined}
                      sampleShift={
                        stage === 'demo' && demoView === 'gantt' ? sampleShift : undefined
                      }
                      initialPeriodId={
                        stage === 'board' || stage === 'demo' ? initialPeriod : undefined
                      }
                      initialTaskId={
                        stage === 'board' || stage === 'demo' || remote ? initialTask : undefined
                      }
                      role={remote?.archived ? 'viewer' : (remote?.role ?? 'owner')}
                      person={remote?.person ?? null}
                      pending={cloud.busy}
                      plan={plan}
                      onUpdate={update}
                      activeTheme={displayTheme}
                      isSample={isSample}
                      reviewing={stage === 'review'}
                    />
                  </ReviewContext.Provider>
                )
              )}
              {stage === 'review' && draft && (
                <ReviewBar
                  plan={draft}
                  cloud={cloud}
                  origin={origin}
                  listSource={listSource}
                  warning={warning || cloud.problem}
                  back={backToEdit}
                  confirm={confirmPlan}
                  signIn={enabled ? () => setCreatingLogin(true) : undefined}
                />
              )}
            </>
          )}
          {preview !== null && (
            <ThemePicker
              theme={preview.theme}
              mode={preview.mode}
              onModeChange={(next) => setPreview({ ...preview, mode: next })}
              onChange={(next) => setPreview({ ...preview, theme: next })}
              onClose={() => setPreview(null)}
              synced={preview.scope === 'project' ? project?.cloud : !!prefs.userId}
              location={preview.scope === 'project' ? project?.name : undefined}
              sample={preview.scope === 'project' && project?.sample}
              reset={
                preview.scope === 'project' && prefs.custom.theme
                  ? () => void saveTheme(true)
                  : undefined
              }
              saving={prefs.saving}
              error={preferenceError(tr, themeIssue)}
              onSave={() => void saveTheme()}
            />
          )}
          {stage !== 'templates' && stage !== 'pricing' && (!canKeepDraft || publicHome) && (
            <footer className="local-foot">
              {stage === 'projects' ? (
                entries.length || temporaryTab || cloud.account ? null : (
                  tr('Chưa có dự án trên trình duyệt này.')
                )
              ) : remote ? (
                sandbox ? (
                  tr('Bảng được lưu trong cơ sở dữ liệu thử trên máy này.')
                ) : null
              ) : temporaryTab ? null : stage === 'board' && showSave ? null : stage === 'board' &&
                active &&
                cloud.account ? (
                tr('Trên trình duyệt này')
              ) : stage === 'board' && active ? (
                <LocalSave
                  plan={active.plan}
                  login={isSample ? undefined : () => setLoginHere('save')}
                />
              ) : isSample ? (
                stage === 'demo' ? (
                  tr('Bản thử')
                ) : (
                  tr('Chỉ trên máy này')
                )
              ) : launching && cloud.account ? (
                sandbox ? (
                  tr('Tài khoản thử và dữ liệu chia sẻ chỉ dùng trên máy này.')
                ) : (
                  tr('Để chuyển hoặc sao chép dự án, mở Cài đặt dự án rồi chọn Đổi nơi lưu.')
                )
              ) : (
                tr('Bản trên trình duyệt')
              )}
              {process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1' &&
                ready &&
                (stage === 'home' || stage === 'projects' || stage === 'board') && (
                  <Privacy page={stage} compact={stage !== 'home'} />
                )}
              {publicHome && process.env.NEXT_PUBLIC_PURRGRESS_STATIC === '1' && (
                <a
                  className="pt-link pg-roadmap-link"
                  href={
                    './' +
                    (tr.language === 'vi' ? 'vi/' : '') +
                    'guides' +
                    (process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1' ? '' : '.html')
                  }
                  hrefLang={tr.language === 'vi' ? 'vi' : 'en'}
                >
                  {tr.language === 'en' ? 'Guides' : tr('Hướng dẫn')}
                </a>
              )}
              {publicHome && !temporaryTab && process.env.NEXT_PUBLIC_PURRGRESS_STATIC === '1' && (
                <a
                  className="pt-link pg-roadmap-link"
                  href={freeToolsHref(tr.language)}
                  hrefLang={tr.language === 'vi' ? 'vi' : 'en'}
                >
                  {freeToolsName[tr.language]}
                </a>
              )}
              {launching && !publicHome && (
                <SiteLink page="pricing" visit={showPlans} className="pt-link">
                  {tr('Bảng giá')}
                </SiteLink>
              )}
              {repositoryLink}
            </footer>
          )}
        </main>
      </TemplatesContext.Provider>
    </WorkspaceProviders>
  )
}
