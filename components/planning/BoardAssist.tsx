import { useEffect, useMemo, useState, useRef, useLayoutEffect } from 'react'
import { ArrowLeft, Bot, Check, Files, GitFork, Users } from 'lucide-react'
import type { ProjectPlan } from '@/lib/types'
import type { Translator } from '@/lib/i18n'
import {
  assignmentEdits,
  fingerprint,
  reviewChanges,
  selection,
  type Proposal,
  type Edit,
} from '@/lib/changes'
import { useLanguage } from '../Language'
import BoardDialog from '../board/BoardDialog'
import { SheetHeader } from '../board/ProjectInfo'
import { BoardAgent } from './Assistant'
import { Compare } from './Compare'
import { Impact } from './Impact'
import { useTemplateAccount } from '../templates/LibraryLink'
import { TaskScope, useScopeFilters } from './TaskScope'
import { attachmentEdits, repeatedAttachment } from '@/lib/batch'
import { Batch, BatchImpact } from './Batch'
import { hubRpc, publicId } from '@/lib/hub'
export type Mode = 'replan' | 'assign' | 'deadline' | 'workflow'
export type Session = {
  mode: Mode
  scope: string[]
  patch?: Proposal
  demo?: boolean
  // A selection suggested for planning isn't permission to move everyone's work.
  suggested?: boolean
  candidates?: string[]
}
type Props = {
  plan: ProjectPlan
  initial: Session
  editable: boolean
  pending: boolean
  close: () => void
  logTemplate?: boolean
  apply: (next: ProjectPlan, mode: Mode, kind?: 'workflow' | 'bundle') => Promise<string | null>
}
function message(t: Translator, reason: string) {
  switch (reason) {
    case 'invalid_patch':
    case 'invalid_selection':
      return t('Kiểm tra danh sách việc và định dạng đề xuất.')
    case 'outside_scope':
      return t('Đề xuất có việc ngoài phạm vi đã chọn.')
    case 'stale_board':
      return t('Bảng đã thay đổi hoặc đề xuất thuộc dự án khác. Hãy tạo lại đề xuất từ bảng gốc.')
    case 'mixed_progress':
      return t('Tách thay đổi tiến độ ra khỏi thay đổi kế hoạch.')
    case 'blocked':
    case 'workflow_blocked':
    case 'workflow_invalid':
      return t('Kiểm tra các bước, điều kiện và tiến độ của quy trình.')
    case 'finished':
      return t('Bỏ việc đã hoàn thành khỏi đề xuất.')
    case 'no_changes':
      return t('Chưa có gì thay đổi.')
    case 'invalid_task':
      return t('Mỗi việc mới cần mã riêng và tiến độ từ đầu.')
    case 'size_limit':
      return t('Chọn ít việc hơn rồi thử lại.')
    default:
      return t.issue(reason)
  }
}
export default function BoardAssist({
  plan,
  initial,
  editable,
  pending,
  close,
  apply,
  logTemplate,
}: Props) {
  const t = useLanguage()
  const filters = useScopeFilters(!initial.scope.length)
  const [base, digest] = useState('')
  const [scope, pick] = useState(initial.scope.slice(0, 100))
  const [suggested, setSuggested] = useState(!!initial.suggested)
  const account = useTemplateAccount()
  const [source, remember] = useState<{
    id: string
    account?: string
    kind: 'workflow' | 'bundle'
  }>()
  const [mode, choose] = useState<Mode>(initial.mode)
  const [patch, offer] = useState<Proposal | undefined>(initial.patch)
  const [names, toggle] = useState(false)
  const [who, move] = useState<string[]>([])
  const [unassigned, clear] = useState(false)
  const [error, warn] = useState('')
  const [busy, wait] = useState(false)
  const [accept, ok] = useState(false)
  const [first] = useState(plan)
  const candidates = useMemo(
    () => initial.candidates && new Set(initial.candidates),
    [initial.candidates],
  )
  const scroll = useRef<HTMLDivElement>(null)
  const back = useRef<HTMLButtonElement>(null)
  const returnTo = useRef<{ trigger: HTMLElement | null; top: number } | null>(null)
  const previousPatch = useRef(patch)
  useLayoutEffect(() => {
    if (previousPatch.current === patch) return
    previousPatch.current = patch
    const sheet = scroll.current?.closest<HTMLElement>('[role="dialog"]')
    if (!sheet) return
    if (patch) {
      sheet.scrollTop = 0
      back.current?.focus({ preventScroll: true })
      return
    }
    const restore = returnTo.current
    returnTo.current = null
    sheet.scrollTop = restore?.top ?? 0
    const control =
      restore?.trigger?.isConnected && restore.trigger.getClientRects().length
        ? restore.trigger
        : sheet.querySelector<HTMLElement>('.wf-apply button, .pa-tabs button[aria-pressed="true"]')
    control?.focus({ preventScroll: true })
    if (!restore) control?.scrollIntoView({ block: 'nearest' })
  }, [patch])
  useEffect(() => {
    let active = true
    void fingerprint(first)
      .then((key) => {
        if (active) digest(key)
      })
      .catch(() => {
        if (active) warn('Không thể lưu kế hoạch.')
      })
    return () => {
      active = false
    }
  }, [first])
  const context = useMemo(() => {
    if (!base || !scope.length || mode !== 'replan' || patch) return
    try {
      return selection(first, base, scope, names)
    } catch {
      return
    }
  }, [base, first, scope, names, mode, patch])
  const checked = useMemo(() => {
    if (!patch || !base) return
    try {
      return { preview: reviewChanges(first, patch, base, scope), problem: '' }
    } catch (e) {
      return { problem: e instanceof Error ? e.message : 'invalid_patch' }
    }
  }, [first, patch, base, scope])
  const next = checked?.preview
  const grouped = useMemo(
    () => (patch && next ? repeatedAttachment(patch.edits) : undefined),
    [patch, next],
  )
  const remaining = scope.filter(
    (id) => first.tasks.find((task) => task.id === id)?.status !== 'done',
  )
  const locked = busy || pending
  function review(p: Proposal) {
    const sheet = scroll.current?.closest<HTMLElement>('[role="dialog"]')
    const active = document.activeElement
    returnTo.current = {
      trigger:
        active instanceof HTMLElement && scroll.current?.contains(active)
          ? active
          : (scroll.current?.querySelector<HTMLElement>('.wf-apply button') ?? null),
      top: sheet?.scrollTop ?? 0,
    }
    offer(p)
    ok(false)
    warn('')
  }
  function stage(edits: Edit[], reason: string) {
    if (!base) return
    review({ format: 'purrgress.changes/1', base, scope, edits, reason })
  }
  function done() {
    if (!locked) close()
  }
  async function acceptChanges() {
    if (locked || !next || !editable || !accept) return
    wait(true)
    try {
      if ((await fingerprint(plan)) !== base) {
        warn(message(t, 'stale_board'))
        return
      }
      const issue = await apply(next.plan, mode, mode === 'workflow' ? source?.kind : undefined)
      if (issue) warn(issue)
      else {
        if (
          mode === 'workflow' &&
          logTemplate &&
          source &&
          account &&
          source.account === account &&
          publicId(source.id)
        )
          void hubRpc('use', { id: source.id }).catch(() => {})
        close()
      }
    } catch {
      warn(t('Không thể lưu kế hoạch.'))
    } finally {
      wait(false)
    }
  }
  const modes = [
    { key: 'replan', title: t('AI và MCP'), icon: Bot },
    { key: 'assign', title: t('Thử phân công'), icon: Users },
    { key: 'deadline', title: t('So hạn'), icon: Files },
    { key: 'workflow', title: t('Quy trình'), icon: GitFork },
  ] as const
  const title = patch ? t('Xem thay đổi') : t('Điều chỉnh kế hoạch')
  return (
    <BoardDialog sheet title={title} onClose={done}>
      <SheetHeader name={title} close={done} pending={locked} />
      <div className="pt-sheet-content pa-main" ref={scroll}>
        {patch ? (
          <div className="pa-stack">
            <button
              ref={back}
              className="pt-quiet"
              type="button"
              disabled={locked}
              onClick={() => {
                offer(undefined)
                warn('')
                ok(false)
              }}
            >
              <ArrowLeft size={14} />
              {t('Quay lại')}
            </button>
            <p className="pa-reason">{patch.reason}</p>
            {checked?.problem && <p role="alert">{message(t, checked.problem)}</p>}
            {next && (
              <>
                <strong>
                  {next.progressed ? t('Đề xuất thay đổi tiến độ') : t('Các thay đổi dự kiến')} ·{' '}
                  {t('{0} việc', next.changes.length)}
                </strong>
                {grouped ? (
                  <BatchImpact procedure={grouped} preview={next} />
                ) : (
                  <Impact plan={first} preview={next} />
                )}
                {editable ? (
                  <label className="pa-check">
                    <input
                      type="checkbox"
                      checked={accept}
                      onChange={(e) => ok(e.target.checked)}
                    />
                    {t('Tôi đã kiểm tra các thay đổi trên.')}
                  </label>
                ) : (
                  <p>{t('Chỉ chủ dự án hoặc người có quyền sửa mới áp dụng được.')}</p>
                )}
              </>
            )}
          </div>
        ) : null}
        <div className="pa-stack" hidden={!!patch}>
          <div className="pa-tabs pt-segments" role="group" aria-label={title}>
            {modes.map(({ key, title, icon: Icon }) => (
              <button
                type="button"
                key={key}
                aria-pressed={mode === key}
                onClick={() => {
                  warn('')
                  if (key === 'assign' && key !== mode) {
                    const selection = suggested ? [] : remaining.filter(id => !candidates || candidates.has(id))
                    pick(selection)
                    setSuggested(false)
                    filters.expand(!selection.length)
                    filters.selectPeriod('')
                    filters.search('')
                  }
                  choose(key)
                }}
              >
                <Icon size={15} />
                {title}
              </button>
            ))}
          </div>
          <TaskScope first={first} scope={scope} filters={filters}
            assigning={mode === 'assign'} candidates={candidates}
            pick={ids => { pick(ids); setSuggested(false) }} />
          <div hidden={mode !== 'replan'}>
            {mode === 'replan' && base && scope.length > 0 && !context && (
              <div role="alert">{t('Chọn ít việc hơn rồi thử lại.')}</div>
            )}
            <BoardAgent context={context} names={names} toggle={toggle} offer={review} />
          </div>
          <div hidden={mode !== 'assign'}>
            <div className="pa-stack">
              <p>{t('Chọn người thay cho nhóm phụ trách hiện tại. Việc đã xong sẽ giữ nguyên.')}</p>
              <div className="pa-list">
                {first.people.map((p) => (
                  <label key={p.id} className="pa-check">
                    <input
                      type="checkbox"
                      checked={who.includes(p.id)}
                      onChange={(e) => {
                        clear(false)
                        move(e.target.checked ? [...who, p.id] : who.filter((id) => id !== p.id))
                      }}
                    />
                    <span>
                      {p.name}
                      <small>{p.role}</small>
                    </span>
                  </label>
                ))}
                <label className="pa-check">
                  <input
                    type="checkbox"
                    checked={unassigned}
                    onChange={(e) => {
                      move([])
                      clear(e.target.checked)
                    }}
                  />
                  {t('Chưa phân công')}
                </label>
              </div>
              {!first.people.length && (
                <p>{t('Thêm thành viên trong phần sửa dự án để thử phân công.')}</p>
              )}
              <button
                type="button"
                className="primary-action"
                disabled={!base || !remaining.length || (!who.length && !unassigned)}
                onClick={() => stage(assignmentEdits(remaining, who), t('Thử phân công'))}
              >
                {t('Xem thay đổi')}
              </button>
            </div>
          </div>
          {mode === 'workflow' && (
            <Batch
              plan={first}
              scope={scope}
              stage={(ids, workflow, id) => {
                try {
                  remember({
                    id,
                    account,
                    kind: workflow.workflow.chains.length > 1 ? 'bundle' : 'workflow',
                  })
                  stage(
                    attachmentEdits(ids, workflow),
                    t('Gắn quy trình') + ' · ' + workflow.workflow.title,
                  )
                } catch (e) {
                  warn(message(t, e instanceof Error ? e.message : 'invalid_patch'))
                }
              }}
            />
          )}
          <div hidden={mode !== 'deadline'}>
            <Compare
              plan={first}
              selected={scope}
              demo={initial.demo}
              pick={(taskId, dueDate) => stage([{ taskId, set: { dueDate } }], t('So hạn'))}
            />
          </div>
        </div>
        {error && <p role="alert">{t.message(error)}</p>}
      </div>
      {editable && next && (
        <footer className="pt-sheet-foot pa-footer">
          <button type="button" className="pt-quiet" disabled={locked} onClick={done}>
            {t('Hủy')}
          </button>
          <button
            type="button"
            className="primary-action"
            disabled={!accept || locked}
            onClick={acceptChanges}
          >
            <Check size={16} />
            {t('Áp dụng thay đổi')}
          </button>
        </footer>
      )}
    </BoardDialog>
  )
}
