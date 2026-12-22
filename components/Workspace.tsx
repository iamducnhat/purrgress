'use client'

import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { LanguageProvider, LanguagePicker, useLanguage } from './Language'
import { browserLanguage, type Language } from '@/lib/languages'
import { REPOSITORY_URL } from '@/lib/public-links'
import { examplePlan } from '@/lib/example-language'
import CatSticker from '@/components/CatSticker'
import { completion, sample, targetPeriod } from '@/brand/purrgress/sample.mjs'
import { duration } from '@/brand/purrgress/motion.mjs'
import Brand, { type Celebration } from './Brand'
import {
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  Download,
  FolderClosed,
  CircleUserRound,
  CloudCheck,
  RefreshCw,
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
import { saveThemeChoice, type ThemeChoice } from '@/lib/theme-settings'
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
import { LAUNCH_PLAN, SAMPLE_PLAN, progressExample } from '@/lib/sample-plan'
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
import { enabled, sandbox, roleText, type Change } from '@/lib/cloud/client'
import { useCloud } from '@/lib/cloud/use-cloud'
import CloudLibrary from './cloud/Library'
import Sharing from './cloud/Sharing'
import LinkedRole from './cloud/LinkedRole'
import LocalSave from './cloud/LocalSave'
import Inbox from './cloud/Inbox'
import Account from './cloud/Account'
import Library from './Library'
import Home from './Home'
import ThemePicker from './ThemePicker'
import BoardDialog from './board/BoardDialog'
import PlanBoard, { type DemoView, type ReviewBoard } from './board/PlanBoard'
import Onboarding from './setup/Onboarding'
import { fetchProposal } from './setup/Agent'
import { fetchReview } from '@/lib/hosted/review'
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
import QuickImport, { type ImportSource } from './setup/QuickImport'

import { directScreen, Navigation, useTrackerHistory, type Stage, type Place } from './Navigation'

function describeError(error: unknown) {
  if (error instanceof Error && error.message === 'stale')
    return 'Dự án đã thay đổi ở thẻ khác. Mở bản mới nhất trước khi tiếp tục.'
  if (error instanceof Error && error.message === 'invalid')
    return 'Nội dung vượt giới hạn hoặc không còn hợp lệ. Hãy kiểm tra tệp JSON.'
  return STORAGE_ERROR
}

type PromptProps = { prompts: Record<Language, string> }

export default function Workspace(props: PromptProps) {
  return (
    <LanguageProvider>
      <Editor {...props} />
    </LanguageProvider>
  )
}

function Editor({ prompts }: PromptProps) {
  const tr = useLanguage()
  const [cue, setCue] = useState<Celebration | null>(null)
  useEffect(() => {
    if (!cue) return
    const end = setTimeout(() => setCue(null), duration[cue.kind])
    return () => clearTimeout(end)
  }, [cue])
  const [ready, setReady] = useState(false)
  const cloud = useCloud()
  const [reopen, setReopen] = useState('')
  const [route, setStage] = useState<Stage>('home')
  const [accountPanel, setAccountPanel] = useState<'link' | 'account' | 'join' | null>(null)
  const [loginHere, setLoginHere] = useState(false)
  const [localNotice, setLocalNotice] = useState('')
  const [sharing, setSharing] = useState(false)
  const stage = route === 'cloud' && !cloud.current ? 'home' : route
  const publicHome = ready && stage === 'home' && process.env.NEXT_PUBLIC_PURRGRESS_STATIC === '1'
  const remote = stage === 'cloud' ? cloud.current : null
  const hasNewer =
    !!remote && !!cloud.info?.projects.some((p) => p.id === remote.id && p.revision > remote.revision)
  const [theme, setTheme] = useState<ThemeId>(DEFAULT_THEME)
  const [demoTheme, setDemoTheme] = useState<ThemeId | null>(null)
  const [mode, setMode] = useState<Appearance>(DEFAULT_APPEARANCE)
  const [demoMode, setDemoMode] = useState<Appearance | null>(null)
  const [preview, setPreview] = useState<ThemeChoice | null>(null)
  const prefersDark = useSystemDark()
  const [entries, setEntries] = useState<Entry[]>([])
  const [active, setActive] = useState<Entry | null>(null)
  const latest = active && entries.find((e) => e.id === active.id)
  const changed = stage === 'board' && active && active.revision !== latest?.revision
  const [generation, setGeneration] = useState(0)
  const [initialPeriod, setInitialPeriod] = useState<string>()
  const [initialTask, setInitialTask] = useState<string>()
  const [demoView, setDemoView] = useState<DemoView>()
  const [restart, setRestart] = useState<{ kind: 'brief' | 'import'; file?: ImportSource } | null>(null)
  const [incomingFile, setIncomingFile] = useState<string>()
  const [example, setDemo] = useState(SAMPLE_PLAN)
  const demo = useMemo(() => examplePlan(SAMPLE_PLAN, tr.language, example), [example, tr.language])
  const [draft, setDraft] = useState<ProjectPlan | null>(null)
  const [incoming, setIncoming] = useState('')
  const [keep, setKeep] = useState(false)
  const [lastDraftMode, setLastDraftMode] = useState<DraftMode>('brief')
  const [origin, setOrigin] = useState<Origin>('brief')
  const [brief, setBrief] = useState<Brief | null>(null)
  const reviewBoard = useRef<ReviewBoard>(null)
  const [coverage, setCoverage] = useState<Coverage[]>([])
  const [notes, setNotes] = useState<string[]>([])
  const [step, setStep] = useState(0)
  const [source, setSource] = useState('')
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
      entry: remote?.id ?? active?.id,
    },
    visit,
    cloud.busy,
  )
  const activeTheme = stage === 'demo' && demoTheme ? demoTheme : theme
  const activeMode = stage === 'demo' && demoMode ? demoMode : mode
  const displayTheme = preview?.theme ?? activeTheme
  const scheme = colorScheme(displayTheme, preview?.mode ?? activeMode, prefersDark)
  function chooseTheme() {
    setPreview({ theme: activeTheme, mode: activeMode })
  }
  const current = THEMES.find((t) => t.id === displayTheme) ?? THEMES[1]

  useEffect(() => {
    let alive = true
    const controller = new AbortController()
    Promise.resolve().then(async () => {
      if (!alive) return
      const screen = directScreen(window.location.hash)
      const requested = window.history.state?.pt
      let restored = false
      try {
        const selected = localStorage.getItem(THEME_KEY)
        if (isThemeId(selected)) setTheme(selected)
        const selectedMode = localStorage.getItem(APPEARANCE_KEY)
        if (isAppearance(selectedMode)) setMode(selectedMode)
        const library = readLibrary(localStorage)
        const remembered = (screen === 'board' && requested?.entry) || localStorage.getItem(ACTIVE_KEY)
        const current = library.entries.find((e) => e.id === remembered)
        setEntries(library.entries)
        if (current && (!screen || screen === 'board') && requested?.screen !== 'cloud') {
          setActive(current)
          setStage('board')
        }
        if (library.skipped)
          setStorageWarning('Một số bản lưu không đọc được. Các bản đó vẫn còn nguyên trên trình duyệt.')
      } catch {
        setStorageWarning(STORAGE_ERROR)
      }
      const ticket =
        process.env.NEXT_PUBLIC_PURRGRESS_STATIC === '1' &&
        process.env.NEXT_PUBLIC_PURRGRESS_HOSTED !== '1'
          ? undefined
          : /^#review=([\w-]{43})$/.exec(window.location.hash)?.[1]
      if (!ticket) {
        try {
          const backup = restoreDraft(sessionStorage.getItem(DRAFT_KEY))
          if (backup) {
            restored = true
            setKeep(true)
            setDraft(backup.plan)
            setBrief(backup.brief)
            setOrigin(backup.origin)
            setSource(backup.source)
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
            if (!screen || draftMode(screen))
              setStage((previous) => (previous === 'board' ? previous : next))
          }
        } catch {
          setStorageWarning(
            'Chưa khôi phục được bản nháp của thẻ này. Các dự án đã tạo vẫn được giữ riêng.',
          )
        }
      }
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
          show === 'map' ||
          show === 'io' ||
          show === 'workload' ||
          show === 'milestone' ||
          show === 'details'
        ) {
          setDemoView(show)
          if (show === 'map' || show === 'io') setInitialPeriod('')
        }
        if (show === 'product-hunt') {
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
            setDemo(paper.plan)
            if (show === 'progress') setInitialTask(paper.taskId)
          }
        }
        url.searchParams.delete('paper')
        url.searchParams.delete('theme')
        url.searchParams.delete('mode')
        // Keep the launch board selected so a reload restores its last checkbox.
        if (show !== 'product-hunt') url.searchParams.delete('show')
        window.history.replaceState(window.history.state, '', url)
        setStage('demo')
      }
      if (screen === 'account' && enabled) setAccountPanel('link')
      if (
        screen === 'board' &&
        requested?.screen === 'cloud' &&
        enabled &&
        typeof requested.entry === 'string' &&
        /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(requested.entry)
      ) {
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
    if (
      !ready ||
      (process.env.NEXT_PUBLIC_PURRGRESS_STATIC === '1' &&
        process.env.NEXT_PUBLIC_PURRGRESS_HOSTED !== '1')
    )
      return
    function receive() {
      const code = /^#review=([\w-]{43})$/.exec(window.location.hash)?.[1]
      if (!code) return
      setIncoming(code)
      window.history.replaceState(
        window.history.state,
        '',
        window.location.pathname +
          window.location.search +
          (window.history.state?.pt?.screen && window.history.state.pt.screen !== 'home'
            ? '#' +
              (window.history.state.pt.screen === 'cloud' ? 'board' : window.history.state.pt.screen)
            : ''),
      )
    }
    window.addEventListener('hashchange', receive)
    return () => window.removeEventListener('hashchange', receive)
  }, [ready])
  useEffect(() => {
    if (!keep || !ready || (!draftMode(stage) && stage !== 'home')) return
    let active = true
    const data = {
      mode: draftMode(stage) ? stage : lastDraftMode,
      brief,
      plan: draft,
      source,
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
        sessionStorage.setItem(DRAFT_KEY, raw)
      } catch {
        try {
          sessionStorage.removeItem(DRAFT_KEY)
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
  }, [keep, ready, stage, lastDraftMode, brief, draft, origin, source, coverage, notes, step])
  useEffect(() => {
    if (!ready) return
    function syncLibrary(event: StorageEvent) {
      if (!libraryChanged(event.key)) return
      try {
        if (event.storageArea !== localStorage) return
        const library = readLibrary(localStorage)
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
    if (!ready) return
    document.documentElement.dataset.theme = displayTheme
    document.documentElement.dataset.scheme = scheme
  }, [displayTheme, scheme, ready])
  useEffect(() => {
    if (!ready) return
    window.scrollTo(0, 0)
    const title = document.querySelector<HTMLElement>('main h1')
    if (title && !title.closest('[inert]')) {
      title.tabIndex = -1
      title.focus({ preventScroll: true })
    }
  }, [ready, stage, step])

  function forgetDraft() {
    if (!keep) return
    setKeep(false)
    try {
      sessionStorage.removeItem(DRAFT_KEY)
    } catch {
      setStorageWarning('Không thể gỡ bản nháp tạm. Hãy đóng thẻ khi đã xong.')
    }
  }
  function remember(id: string) {
    try {
      localStorage.setItem(ACTIVE_KEY, id)
    } catch {
      setStorageWarning('Không thể ghi nhớ màn hình đang mở trên trình duyệt này.')
    }
  }
  function visit(place: Place, fromHistory: boolean) {
    if (draftMode(stage)) setLastDraftMode(stage)
    setAccountPanel(null)
    setInitialPeriod(undefined)
    setInitialTask(undefined)
    setDemoView(undefined)
    if (stage === 'cloud' && place.screen !== 'cloud') cloud.leave()
    if (stage === 'board') remember('')
    setActive(null)
    switch (place.screen) {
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
        if (cloud.account && place.entry && cloud.info?.projects.some((p) => p.id === place.entry)) {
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
    go('home')
  }
  function go(next: Stage) {
    setWarning('')
    setStage(next)
  }
  function home() {
    if (cloud.busy || !navigation.allow()) return
    setAccountPanel(null)
    if (stage === 'cloud') {
      setSharing(false)
      cloud.leave()
    }
    if (stage === 'board') remember('')
    if (draftMode(stage)) setLastDraftMode(stage)
    setActive(null)
    setInitialTask(undefined)
    setInitialPeriod(undefined)
    setDemoView(undefined)
    go('home')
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
    const kept = { ...plan, schemaVersion: draft.schemaVersion, tasks: draft.tasks, milestones }
    const checked = validateProjectPlan(kept)
    if (!checked.plan) {
      setWarning(
        'Lịch, người hoặc mục tiêu mới không còn khớp các việc đã nhập. Hãy khôi phục lựa chọn cũ hoặc về danh sách để mở bản nháp trước.',
      )
      return
    }
    const preserved = coverage.length
      ? plan.project.successCriteria.map(
          (criterion) => coverage.find((row) => row.criterion === criterion) ?? { criterion, tasks: [] },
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
    setSource(JSON.stringify(draft, null, 2))
    go('import')
  }
  function store(entry: Entry, onSaved?: (at: number) => void): string | null {
    try {
      const saved = saveEntry(localStorage, entry)
      onSaved?.(saved.updated)
      setActive(saved)
      setEntries((items) => [saved, ...items.filter((i) => i.id !== entry.id)])
      setStorageWarning('')
      setWarning('')
      return null
    } catch (error) {
      if (process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1' && !entry.sample && !sampleBoard(entry.plan))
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
      }
      setDraft(null)
      setSource('')
      setBrief(null)
      setStep(0)
      setCustomPrompt('')
      go(online ? 'cloud' : 'board')
    }
  }
  async function openFromInbox(id: string, taskId?: string) {
    if (draftMode(stage)) return tr('Hoàn tất bản nháp trước khi mở bảng khác.')
    const error = await cloud.open(id)
    if (error) return error
    if (stage === 'board') remember('')
    setInitialPeriod(undefined)
    setInitialTask(taskId)
    setActive(null)
    setSharing(false)
    setGeneration((i) => i + 1)
    go('cloud')
    void cloud.refresh()
    return null
  }
  async function copyToAccount() {
    if (!active || !cloud.info || changed) return
    const issue = await cloud.create(active.plan, cloud.info.personal)
    if (issue) return
    remember('')
    setLocalNotice('')
    setActive(null)
    setInitialTask(undefined)
    setInitialPeriod(undefined)
    go('cloud')
  }
  async function update(next: ProjectPlan, change?: Change) {
    const result = parseProjectPlanJson(JSON.stringify(next))
    if (!result.plan) {
      const issue = result.issues.find((i) => i.severity === 'error')
      return (
        (issue?.path ?? '') + ' ' + (issue ? tr.issue(issue.message) : tr('Không thể lưu kế hoạch.'))
      )
    }
    if (stage === 'review') {
      setDraft(result.plan)
      setWarning('')
      return null
    }
    let error: string | null = null
    let savedAt = 0
    if (stage === 'cloud') error = await cloud.update(result.plan, change)
    else if (stage === 'board' && active)
      error = store({ ...active, plan: result.plan }, (at) => {
        savedAt = at
      })
    else if (stage === 'demo') setDemo(result.plan)
    else return tr('Không tìm thấy dự án đang mở.')

    // An unsaved edit, a deletion and a preview must never claim a win.
    if (!error) {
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
  const canKeepDraft = draftMode(stage) || (stage === 'home' && hasDraft)
  function discard() {
    navigation.freshDraft()
    forgetDraft()
    setDraft(null)
    setSource('')
    setNotes([])
    setCoverage([])
    setBrief(null)
    setCustomPrompt('')
    setStep(0)
    cloud.setDestination('')
  }
  function start(kind: 'brief' | 'import', replace = false, name = '', file?: ImportSource) {
    if (hasDraft && !replace) {
      setRestart({ kind, file })
      return
    }
    discard()
    setRestart(null)
    if (process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1')
      measure('planning_started', kind === 'import' ? 'json' : 'manual')
    setIncomingFile(file?.filename)
    if (kind === 'import' && file) setSource(file.text)
    if (kind === 'brief') setBrief({ ...newBrief(tr.language), name })
    go(kind)
  }
  function remove(entry: Entry) {
    try {
      removeEntry(localStorage, entry)
      setEntries((items) => items.filter((i) => i.id !== entry.id))
      return null
    } catch (error) {
      return describeError(error)
    }
  }
  const launch = {
    onCreate: (name = '') => start('brief', false, name),
    onImport: () => start('import'),
    onSample: (taskId?: string, periodId?: string) => {
      setDemoView(undefined)
      setInitialPeriod(periodId)
      setInitialTask(taskId)
      go('demo')
    },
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
  const openDraft = () => {
    if (lastDraftMode === 'brief' && brief) go('brief')
    else if (lastDraftMode === 'import') go('import')
    else if (draft) go('review')
    else if (source) go('import')
    else if (brief) go('brief')
  }
  return (
    <Navigation.Provider value={navigation.guards}>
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
        <header className="topbar">
          <div className="pt-breadcrumb">
            <button
              type="button"
              onClick={home}
              className="brand-lockup pg-lockup"
              aria-label={tr('Purrgress · Về danh sách')}
            >
              <Brand theme={displayTheme} scheme={scheme} cue={celebrate} perfect={complete} />
            </button>
            {stage !== 'home' && (
              <>
                <ChevronRight size={14} />
                <button
                  type="button"
                  className="pt-home-link"
                  onClick={home}
                  aria-label={tr('Dự án · Về danh sách')}
                >
                  <FolderClosed size={15} />
                  {tr('Dự án')}
                </button>
                <ChevronRight size={14} />
                <span className="pt-current">
                  {stage === 'demo'
                    ? tr('Bảng mẫu')
                    : stage === 'review'
                      ? tr('Duyệt bản nháp')
                      : stage === 'brief'
                        ? tr('Tạo dự án')
                        : stage === 'import'
                          ? tr('Nhập JSON')
                          : plan?.project.name}
                </span>
              </>
            )}
          </div>
          <div className="topbar-actions">
            {canKeepDraft && (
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
            )}
            {stage === 'demo' && (
              <span className="pt-sandbox">{tr('Tải lại để khôi phục bảng mẫu')}</span>
            )}
            {plan && (
              <button
                type="button"
                className="pt-quiet export-action"
                aria-label={tr('Tải JSON')}
                title={tr('Tải JSON')}
                onClick={() => {
                  download(plan, 'project-plan.json')
                  if (
                    process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1' &&
                    stage === 'board' &&
                    !isSample &&
                    !sampleBoard(plan)
                  )
                    measure('board_action', 'export')
                }}
              >
                <Download size={16} />
                <span>{tr('Tải JSON')}</span>
              </button>
            )}
            {ready && cloud.account && (
              <Inbox
                key={cloud.account.id}
                cloud={cloud}
                canEnter={!draftMode(stage)}
                enter={openFromInbox}
              />
            )}
            {ready && stage === 'home' && enabled && (
              <button
                type="button"
                className="pt-quiet pt-user"
                aria-haspopup="dialog"
                aria-label={cloud.account ? tr('Tài khoản') : tr('Đăng nhập')}
                title={cloud.account?.email || tr('Đăng nhập')}
                onClick={() => {
                  if (cloud.account) void cloud.refresh()
                  setAccountPanel('account')
                }}
              >
                <CircleUserRound size={17} />
                <span>{cloud.account ? tr('Tài khoản') : tr('Đăng nhập')}</span>
              </button>
            )}
            {publicHome && (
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
            )}
            <LanguagePicker />
            <button
              type="button"
              className="choose-theme"
              disabled={!ready}
              aria-haspopup="dialog"
              aria-label={tr('{0} · Chọn giao diện', current.name)}
              title={tr('Chọn giao diện')}
              onClick={chooseTheme}
            >
              <CatSticker cat={current} />
              <span>{current.name}</span>
              <ChevronDown size={14} />
            </button>
          </div>
        </header>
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
                  href={'/#review=' + incoming}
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
                : tr('Bản lưu ở thẻ khác đã bị xóa hoặc không đọc được. Bạn vẫn có thể tải JSON.')}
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
            {stage === 'home' && (
              <QuickImport
                busy={!!restart || cloud.busy || !!preview || !!accountPanel}
                open={(file) => start('import', false, '', file)}
              />
            )}
            {stage === 'home' && enabled && accountPanel && (
              <CloudLibrary
                cloud={cloud}
                enter={() => go('cloud')}
                join={accountPanel === 'join'}
                close={() => {
                  if (accountPanel === 'link') navigation.replaceNext()
                  setAccountPanel(null)
                }}
              />
            )}
            {stage === 'home' &&
              (entries.length || hasDraft || cloud.account ? (
                <Library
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
                        ? tr('Bản nháp · Nhập JSON')
                        : tr('Bản nháp · Bước {0}/4', step + 1)
                  }
                  resume={resume}
                  hasDraft={hasDraft}
                  onDraft={openDraft}
                  onClearDraft={discard}
                  onRemove={remove}
                  onCopy={
                    cloud.info
                      ? async (entry) => {
                          const result = await cloud.create(entry.plan, cloud.info!.personal)
                          if (!result) go('cloud')
                          return result
                        }
                      : null
                  }
                  {...launch}
                />
              ) : (
                <Home sample={demo} theme={theme} onTheme={chooseTheme} {...launch} />
              ))}
            {stage === 'home' && restart && (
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
                onBack={home}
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
                source={source}
                setSource={(value) => {
                  setSource(value)
                  setIncomingFile(undefined)
                }}
                prompt={customPrompt || prompts[tr.language]}
                onBack={() => (customPrompt ? go('brief') : home())}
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
                  origin === 'ai' || origin === 'platform' ? (brief?.constraints.trim() ?? '') : ''
                }
              />
            )}
            {stage === 'board' && active && localNotice === active.id && (
              <LocalSave
                cloud={cloud}
                plan={active.plan}
                outdated={!!changed}
                login={() => setLoginHere(true)}
                dismiss={() => setLocalNotice('')}
                copy={() => void copyToAccount()}
              />
            )}
            {stage === 'board' && loginHere && <Account close={() => setLoginHere(false)} />}
            {remote && (
              <div className="shared-head">
                <span className="pt-sync" data-update={hasNewer} role="status">
                  <CloudCheck size={16} />
                  <strong>{tr.message(roleText[remote.role])}</strong>
                  {remote.person && <LinkedRole board={remote} cloud={cloud} />}
                  <span className="pt-save-label">
                    {cloud.busy
                      ? tr('Đang đồng bộ…')
                      : cloud.problem
                        ? tr('Kiểm tra đồng bộ')
                        : hasNewer
                          ? tr('Có phiên bản mới')
                          : remote.archived
                            ? tr('Đã lưu trữ · Chỉ xem')
                            : tr('Đã lưu trên tài khoản')}
                  </span>
                </span>
                <div className="pt-actions">
                  <button
                    className="pt-link"
                    type="button"
                    aria-label={tr('Mở bản mới nhất')}
                    disabled={cloud.busy}
                    onClick={() => {
                      if (navigation.allow()) void cloud.open(remote.id)
                    }}
                  >
                    <RefreshCw size={15} />
                    <span>{tr('Mở bản mới nhất')}</span>
                  </button>
                  {remote.role === 'owner' && (
                    <button
                      className="pt-quiet"
                      type="button"
                      disabled={cloud.busy}
                      aria-haspopup="dialog"
                      onClick={() => setSharing(true)}
                    >
                      <UserRoundPlus size={15} />
                      {tr('Chia sẻ')}
                    </button>
                  )}
                </div>
              </div>
            )}
            {remote && sharing && remote.role === 'owner' && (
              <Sharing board={remote} cloud={cloud} close={() => setSharing(false)} />
            )}
            {plan && (
              <PlanBoard
                ref={stage === 'review' ? reviewBoard : undefined}
                key={(remote?.id ?? active?.id ?? stage) + '-' + generation}
                initialView={stage === 'demo' ? demoView : undefined}
                initialPeriodId={stage === 'board' || stage === 'demo' ? initialPeriod : undefined}
                initialTaskId={stage === 'board' || stage === 'demo' || remote ? initialTask : undefined}
                role={remote?.archived ? 'viewer' : (remote?.role ?? 'owner')}
                person={remote?.person ?? null}
                pending={cloud.busy}
                plan={plan}
                onUpdate={update}
                activeTheme={displayTheme}
                isSample={isSample}
                reviewing={stage === 'review'}
              />
            )}
            {stage === 'review' && draft && (
              <ReviewBar
                plan={draft}
                cloud={cloud}
                origin={origin}
                warning={warning || cloud.problem}
                back={backToEdit}
                confirm={confirmPlan}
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
            onSave={() => {
              try {
                saveThemeChoice(localStorage, preview)
                if (
                  process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1' &&
                  stage !== 'demo' &&
                  preview.theme !== theme
                )
                  measure('theme_saved', preview.theme)
                setTheme(preview.theme)
                if (dualCoat(preview.theme)) setMode(preview.mode)
                setDemoTheme(null)
                setDemoMode(null)
                setPreview(null)
              } catch {
                setWarning('Không lưu được giao diện. Kiểm tra quyền lưu trữ rồi thử lại.')
                setPreview(null)
              }
            }}
          />
        )}
        {!canKeepDraft && (
          <footer className="local-foot">
            {remote ? (
              sandbox ? (
                tr('Bảng được lưu trong cơ sở dữ liệu thử trên máy này.')
              ) : (
                tr(
                  'Bảng này được lưu trên tài khoản. Chọn “Mở bản mới nhất” để xem thay đổi từ người khác.',
                )
              )
            ) : stage === 'board' && active && enabled && localNotice !== active.id ? (
              <button
                className="pt-link"
                type="button"
                onClick={() => {
                  setLocalNotice(active.id)
                  window.scrollTo(0, 0)
                }}
              >
                {tr('Bản trên trình duyệt · Tùy chọn sao lưu')}
              </button>
            ) : stage === 'demo' ? (
              tr('Cứ sửa thử. Tải lại trang để khôi phục bảng mẫu.')
            ) : stage === 'home' && cloud.account ? (
              sandbox ? (
                tr('Tài khoản thử và dữ liệu chia sẻ chỉ dùng trên máy này.')
              ) : (
                tr('Dự án trên trình duyệt chỉ được chép lên tài khoản khi bạn chọn.')
              )
            ) : (
              tr('Trình duyệt này lưu dự án của bạn. Bạn có thể tải tệp JSON để sao lưu.')
            )}
            {publicHome && (
              <a
                className="pt-link"
                href={'./tour.html?lang=' + tr.language + '&theme=' + theme + '&mode=' + mode}
              >
                {tr('Khám phá tính năng')}
              </a>
            )}
            {process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1' &&
              ready &&
              (stage === 'home' || stage === 'board') && <Privacy page={stage} />}
          </footer>
        )}
      </main>
    </Navigation.Provider>
  )
}
