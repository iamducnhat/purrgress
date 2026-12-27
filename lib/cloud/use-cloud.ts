'use client'
import type { Evidence,Policy } from '../evidence.ts'
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  database,
  rpc,
  enabled,
  fetchBoard,
  cloudMessage,
  writeBoard,
  type Change,
  type Overview,
  type SharedBoard,
  type SharedEntry,
} from './client'
import { forgetSharedDrafts } from '../capture-draft.ts'
import type { ProjectPlan } from '../types'

export function useCloud() {
  const [account, setAccount] = useState<{ id: string; email: string } | null>(null)
  const [info, setInfo] = useState<Overview | null>(null)
  const [current, setCurrent] = useState<SharedBoard | null>(null)
  const [hydrated, setHydrated] = useState(!enabled)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const [destination, setDestination] = useState('')
  const [offerCopy, setOfferCopy] = useState(false)
  const active = useRef('')
  const opened = useRef<Pick<SharedBoard, 'id' | 'role' | 'person'> | null>(null)
  const saving = useRef(false)
  const previous = useRef<{ key: string; latest: string } | null>(null)
  const lastSave = useRef<{ signature: string; key: string } | null>(null)
  const sequence = useRef(0)
  const refresh = useCallback(async () => {
    const seq = ++sequence.current
    const checking = opened.current
    if (!active.current) return
    try {
      const result = await rpc<Overview>('overview')
      if (seq !== sequence.current) return
      setInfo(result)
      // An overview begun before joining a project says nothing about access to
      // that new board. Only act on a fresh result for this exact working copy.
      if (checking && checking === opened.current && !saving.current) {
        const access = result.projects.find((p) => p.id === checking.id)
        if (!access || access.role !== checking.role) {
          opened.current = null
          setCurrent(null)
          setProblem(
            access
              ? 'Quyền trên bảng vừa thay đổi. Mở lại dự án để tiếp tục.'
              : 'Bạn không còn quyền truy cập dự án này.',
          )
          return
        }
        if (access.person !== checking.person) {
          // Link metadata can change without a plan revision. Never overwrite local edits here.
          opened.current = { ...checking, person: access.person }
          setCurrent((board) =>
            board?.id === checking.id ? { ...board, person: access.person } : board,
          )
        }
      }
      setProblem('')
    } catch (error) {
      if (seq === sequence.current) setProblem(cloudMessage(error))
    }
  }, [])
  useEffect(() => {
    if (!enabled) return
    let unsubscribe: (() => void) | undefined
    let mounted = true
    let initialized = false
    database()
      .then((db) => {
        if (!mounted) return
        const { data } = db.auth.onAuthStateChange((_event, session) => {
          if (!mounted) return
          if (_event === 'INITIAL_SESSION') initialized = true
          setHydrated(true)
          const user = session?.user
          if (active.current === (user?.id ?? '')) return
          if (active.current) forgetSharedDrafts(active.current)
          sequence.current++
          opened.current = null
          setCurrent(null)
          setDestination('')
          // Offer a choice only on sign-in. Session restoration, token refresh and
          // returning to this tab must never re-open the prompt or copy a plan.
          setOfferCopy(initialized && !!user && _event === 'SIGNED_IN')
          setInfo(null)
          setBusy(false)
          setProblem('')
          active.current = user?.id ?? ''
          previous.current = null
          lastSave.current = null
          setAccount(user ? { id: user.id, email: user.email ?? '' } : null)
          if (user)
            window.setTimeout(() => {
              if (mounted) void refresh()
            }, 0)
        })
        unsubscribe = () => data.subscription.unsubscribe()
      })
      .catch(() => {
        if (mounted) {
          setHydrated(true)
          setProblem('Chưa kết nối được tài khoản.')
        }
      })
    return () => {
      mounted = false
      unsubscribe?.()
    }
  }, [refresh])
  useEffect(() => {
    if (!account) return
    // Recheck membership and revisions on return. Keep the open working copy
    // untouched until the person explicitly opens a newer version.
    const check = () => {
      if (!document.hidden && !saving.current) void refresh()
    }
    window.addEventListener('focus', check)
    document.addEventListener('visibilitychange', check)
    return () => {
      window.removeEventListener('focus', check)
      document.removeEventListener('visibilitychange', check)
    }
  }, [account, refresh])
  async function perform(action: () => Promise<SharedBoard>, display = true, inline = false) {
    if (saving.current || !active.current) return 'Hãy chờ thao tác đang lưu.'
    saving.current = true
    setBusy(true)
    setProblem('')
    const identity = active.current
    try {
      const board = await action()
      if (identity !== active.current) return 'Tài khoản vừa thay đổi. Hãy mở lại dự án.'
      if (display) {
        opened.current = { id: board.id, role: board.role, person: board.person }
        setCurrent(board)
      }
      return null
    } catch (error) {
      const issue = cloudMessage(error)
      if (identity === active.current && !inline) {
        setProblem(issue)
        if (error instanceof Error && ['forbidden', 'stale'].includes(error.message)) void refresh()
      }
      return issue
    } finally {
      saving.current = false
      setBusy(false)
    }
  }
  const updateLink = useCallback((boardId: string, userId: string, person: string | null) => {
    if (userId !== active.current || opened.current?.id !== boardId) return
    const role = opened.current.role === 'contributor' && !person ? 'viewer' : opened.current.role
    opened.current = { ...opened.current, role, person }
    setCurrent((b) => (b?.id === boardId ? { ...b, role, person } : b))
  }, [])
  async function update(plan: ProjectPlan, change?: Change,proof?:Evidence) {
    if (!current || !active.current || current.id!==opened.current?.id || account?.id!==active.current) return 'Hãy mở lại dự án.'
    if (saving.current) return 'Hãy chờ thao tác đang lưu.'
    // A lost response can follow a committed transaction. Repeat only the same
    // intent on the same revision, with the original server idempotency key.
    const signature = JSON.stringify([active.current, current.id, current.revision, change ?? plan,proof])
    if (lastSave.current?.signature !== signature)
      lastSave.current = { signature, key: crypto.randomUUID() }
    const attempt = lastSave.current
    const result = await perform(() => writeBoard(current, attempt.key, plan, change,proof))
    if (!result && attempt === lastSave.current) lastSave.current = null
    return result
  }
  async function changeArchive(project: SharedEntry) {
    const result = await perform(
      () =>
        fetchBoard(project.archived ? 'restore' : 'archive', {
          id: project.id,
          revision: project.revision,
          requestId: crypto.randomUUID(),
        }),
      false,
    )
    await refresh()
    return result
  }
  async function create(
    plan: ProjectPlan,
    target = destination,
    copy?: { userId: string; localId: string },
    afterCreate?:(id:string)=>Promise<void>,
  ) {
    if (copy && (copy.userId !== active.current || target !== info?.personal))
      return 'Tài khoản vừa thay đổi. Hãy mở lại dự án.'
    const latest = JSON.stringify([target, copy?.localId, plan])
    if (previous.current?.latest !== latest) previous.current = { latest, key: crypto.randomUUID() }
    const body = { requestId: previous.current.key, workspaceId: target, plan }
    const result = await perform(async () => {
      if (copy) {
        // Another tab may have switched users since the confirmation opened.
        const { data } = await (await database()).auth.getSession()
        if (copy.userId !== active.current || copy.userId !== data.session?.user.id)
          throw new Error('stale')
      }
      const board=await fetchBoard('create',body)
      if(afterCreate&&!copy&&active.current===account?.id)await afterCreate(board.id)
      return board
    }, !copy)
    if (!result) {
      previous.current = null
      if (!copy) setDestination('')
    }
    return result
  }
  // Keep storage changes under the same session and write lock as edits.
  // The dialog owns recovery when the destination is already saved.
  function transfer(
    userId: string,
    toAccount: boolean,
    action: (current: () => boolean) => Promise<SharedBoard>,
  ) {
    if (userId !== active.current) return Promise.resolve('Tài khoản vừa thay đổi. Hãy mở lại dự án.')
    return perform(async () => {
      const { data } = await (await database()).auth.getSession()
      if (data.session?.user.id !== userId || active.current !== userId)
        throw new Error('stale')
      return action(() => active.current === userId)
    }, toAccount, true)
  }
  function leave() {
    lastSave.current = null
    if (saving.current) return
    opened.current = null
    setCurrent(null)
    setProblem('')
    if (active.current) void refresh()
  }
  async function logout() {
    try {
      const db = await database()
      const { error } = await db.auth.signOut({ scope: 'local' })
      if (error) throw error
      return true
    } catch {
      setProblem('Chưa đăng xuất được. Kiểm tra kết nối và thử lại.')
      return false
    }
  }
  const updateProof=useCallback((id:string,proof:Policy)=>{
    setCurrent(board=>board?.id===id && (board.proof?.revision??-1)<proof.revision ? {...board,proof:{required:proof.required,revision:proof.revision}} :board)
  },[])
  const usage = info?.usage
  const projectSlots =
    usage?.projectLimit == null ? null : Math.max(0, usage.projectLimit - usage.projects)
  return {
    projectSlots,
    hydrated,
    account,
    info,
    current,
    busy,
    problem,
    destination,
    setDestination,
    offerCopy,
    dismissOffer: () => setOfferCopy(false),
    refresh,
    create,
    transfer,
    changeArchive,
    updateLink,
    updateProof,
    leave,
    logout,
    open: (id: string) => perform(() => fetchBoard('get', { id })),
    join: (code: string, expectedName?: string, display = true) =>
      perform(() => fetchBoard('join', { code, expectedName }), display),
    update,
  }
}
export type Cloud = ReturnType<typeof useCloud>
