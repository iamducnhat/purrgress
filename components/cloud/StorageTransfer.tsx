'use client'

import { browserStorage, temporaryTab } from '@/lib/browser-storage'
import { useEffect, useId, useRef, useState } from 'react'
import ReportLinkNotice from './ReportLinkNotice'
import {
  ArrowRight,
  ArrowRightLeft,
  Check,
  Cloud as CloudIcon,
  Copy,
  Laptop,
  X,
} from 'lucide-react'
import { planAccountCopies, type Entry } from '@/lib/library'
import {
  toAccount,
  toBrowser,
  type Blocker,
  type MoveCheck,
  type Receipt,
  type TransferMode,
} from '@/lib/project-transfer'
import {
  fetchBoard,
  rpc,
  cloudMessage,
  type SharedBoard,
  type SharedEntry,
} from '@/lib/cloud/client'
import type { Cloud } from '@/lib/cloud/use-cloud'
import BoardDialog from '../board/BoardDialog'
import { BackButton } from '../Navigation'
import { useLanguage } from '../Language'

// Carried only in memory for a deliberate request from the board finder.
// Completing a transfer must never create a link or an invitation.
export type NextStep = 'report' | 'invite' | 'proof'
export type StorageChoice = {
  next?: NextStep
  user: { id: string; email: string }
  personal: string
  source: Entry | SharedBoard | SharedEntry
}
export type TransferResult =
  | { place: 'account'; id: string; removed?: string; retained: boolean }
  | { place: 'browser'; saved: Entry; removed?: string }
type Preview = { source: Entry | SharedBoard; blocker: Blocker | null; view?: MoveCheck['view'] }

async function preview(source: SharedBoard | SharedEntry, userId: string): Promise<Preview> {
  const { id, revision } = source
  const [check, board] = await Promise.all([
    rpc<MoveCheck>('move_check', { id, revision, userId }),
    'plan' in source ? source : fetchBoard('get', { id }),
  ])
  if (
    check.id !== id ||
    check.revision !== revision ||
    board.id !== id ||
    board.revision !== revision ||
    board.role !== source.role ||
    board.workspaceId !== source.workspaceId ||
    ![null, 'shared', 'comments', 'not_owner', 'archived'].includes(check.blocker)
  )
    throw new Error('stale')
  return { source: board, blocker: check.blocker, view: check.view }
}

export default function StorageTransfer({
  choice,
  cloud,
  entries,
  close,
  finish,
  record,
}: {
  choice: StorageChoice
  cloud: Cloud
  entries: Entry[]
  close: () => void
  finish: (result: TransferResult) => void
  record: (entry: Entry) => void
}) {
  const tr = useLanguage()
  const linkNote = useId()
  const { user, personal, source } = choice
  const uploading = 'sample' in source
  const [ready, setReady] = useState<Preview | null>(uploading ? { source, blocker: null } : null)
  const [mode, setMode] = useState<TransferMode>('copy')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState<Entry>()
  const [ids] = useState(() => ({
    copy: crypto.randomUUID(),
    move: crypto.randomUUID(),
    local: crypto.randomUUID(),
  }))
  const [names] = useState(() =>
    uploading
      ? (cloud.info?.projects.filter((p) => p.workspaceId === personal).map((p) => p.name) ?? [])
      : entries.map((e) => e.plan.project.name),
  )
  const mounted = useRef(true)
  const running = useRef(false)
  useEffect(() => {
    mounted.current = true
    let ignore = false
    if (!('sample' in source)) {
      preview(source, user.id)
        .then((result) => {
          if (!ignore) setReady(result)
        })
        .catch((reason) => {
          if (!ignore) setError(cloudMessage(reason))
        })
    }
    return () => {
      ignore = true
      mounted.current = false
    }
  }, [source, user.id])

  const proposed = ready && planAccountCopies([ready.source], names).get(source.id)!
  const projectName = 'plan' in source ? source.plan.project.name : source.name
  const full = uploading && cloud.projectSlots === 0
  // Never delete the server copy in exchange for an in-memory copy.
  const copyOnly = temporaryTab && !uploading
  const blocked = ready?.blocker
  const move = mode === 'move'
  const busy = pending || cloud.busy
  const disabled =
    busy ||
    full ||
    !proposed ||
    cloud.info?.personal !== personal ||
    cloud.account !== user ||
    (move && (!!blocked || copyOnly))
  const title = tr('Đổi nơi lưu')
  const here = tr('Trình duyệt này')
  const from = uploading ? here : tr('Tài khoản của tôi')
  const to = uploading ? tr('Tài khoản của tôi') : here
  const Origin = uploading ? Laptop : CloudIcon
  const Destination = uploading ? CloudIcon : Laptop

  function dismiss() {
    if (!running.current) close()
  }
  async function submit() {
    if (disabled || !ready || !proposed || running.current) return
    running.current = true
    setPending(true)
    setError('')
    const original = ready.source
    const requestId = ids[mode]
    const userId = user.id
    const outcome: { result?: TransferResult } = {}
    try {
      const issue = await cloud.transfer(userId, uploading, async (signedIn) => {
        const current = () => mounted.current && signedIn()
        let storage: Storage
        try {
          storage = browserStorage()
        } catch {
          throw new Error('browser_write')
        }
        if ('sample' in original) {
          const moved = await toAccount(storage, original, {
            mode,
            plan: proposed,
            current,
            workspace: personal,
            create: (history, view) =>
              fetchBoard(move ? 'move_from_browser' : 'create', {
                requestId,
                workspaceId: personal,
                plan: proposed,
                ...(move && { userId, history, view }),
              }),
          })
          outcome.result = {
            place: 'account',
            id: moved.board.id,
            retained: moved.retained,
            removed: move && !moved.retained ? original.id : undefined,
          }
          return moved.board
        }
        const { id, revision, plan, history } = original
        const entry = await toBrowser(storage, original, {
          mode,
          plan: proposed,
          current,
          requestId,
          localId: ids.local,
          view: ready.view,
          saved,
          latest: () => fetchBoard('get', { id }),
          recorded: (entry) => {
            setSaved(entry)
            record(entry)
          },
          release: () =>
            rpc<Receipt>('move_to_browser', {
              id,
              revision,
              plan,
              history,
              requestId,
              userId,
              view: ready.view,
            }),
        })
        outcome.result = { place: 'browser', saved: entry, removed: move ? id : undefined }
        return original
      })
      if (!mounted.current) return
      if (issue || !outcome.result) {
        setError(issue ?? 'Chưa lưu được thay đổi. Hãy thử lại.')
      } else {
        finish(outcome.result)
      }
    } finally {
      running.current = false
      if (mounted.current) setPending(false)
    }
  }
  const blockReason =
    blocked === 'shared'
      ? tr(
          'Dự án có thành viên khác hoặc lời mời đang chờ. Chỉ có thể sao chép để mọi người vẫn truy cập được.',
        )
      : blocked === 'comments'
        ? tr(
            'Bình luận chỉ lưu trên tài khoản. Bạn có thể sao chép dự án và giữ bình luận ở bản gốc.',
          )
        : blocked === 'not_owner'
          ? tr('Chỉ chủ dự án mới có thể di chuyển. Bạn có thể lưu bản sao riêng.')
          : blocked === 'archived'
            ? tr('Khôi phục dự án để di chuyển. Bạn vẫn có thể sao chép ngay.')
            : ''
  const moveText = uploading
    ? tr(
        'Giữ tiến độ, lịch sử và cách bạn xem bảng. Khi lưu xong, Purrgress sẽ xóa bản trên trình duyệt.',
      )
    : tr(
        'Giữ tiến độ, lịch sử và cách bạn xem bảng. Bản trên tài khoản sẽ bị xóa. Bạn chỉ mở được dự án ở đây.',
      )
  const confirm = move
    ? uploading
      ? tr('Chuyển lên tài khoản')
      : tr('Chuyển về trình duyệt')
    : tr('Chép và mở bản sao')
  const partial = !!saved && !!error
  return (
    <BoardDialog title={title} onClose={dismiss}>
      <div className="pg-transfer">
        <div className="pt-modal-head">
          <BackButton nested onBack={dismiss} disabled={busy} />
          <h2>{title}</h2>
          <button
            type="button"
            className="pt-ghost"
            onClick={dismiss}
            aria-label={tr('Đóng')}
            disabled={busy}
          >
            <X size={18} />
          </button>
        </div>
        <div className="pg-transfer-route">
          <strong>{projectName}</strong>
          <div>
            <span>
              <Origin size={16} />
              {from}
            </span>
            <ArrowRight size={16} />
            <span>
              <Destination size={16} />
              {to}
            </span>
          </div>
          <small>{user.email}</small>
          {copyOnly && <small>{tr('Bản trong tab này sẽ mất khi tải lại hoặc đóng tab. Bản trên tài khoản vẫn còn.')}</small>}
          {proposed && proposed.project.name !== projectName && (
            <small>{tr('Tên ở nơi mới · {0}', proposed.project.name)}</small>
          )}
        </div>
        {!ready && !error && (
          <p role="status" className="pt-hint">
            {tr('Đang kiểm tra…')}
          </p>
        )}
        {ready && !partial && (
          <>
            {blockReason && <p className="pt-hint">{blockReason}</p>}
            <fieldset className="pg-transfer-options" aria-label={title} disabled={busy || full}>
              {(['move', 'copy'] as const).map((value) => {
                if (value === 'move' && (blocked || copyOnly)) return null
                const Icon = value === 'move' ? ArrowRightLeft : Copy
                return (
                  <label key={value}>
                    <input
                      type="radio"
                      name="transfer"
                      value={value}
                      checked={mode === value}
                      onChange={() => {
                        setMode(value)
                        setError('')
                      }}
                    />
                    <Icon size={18} aria-hidden="true" />
                    <span>
                      <strong>{value === 'move' ? tr('Di chuyển') : tr('Sao chép')}</strong>
                      <small>
                        {value === 'move'
                          ? moveText
                          : tr(
                              'Bản sao giữ tiến độ, dùng bố cục và giao diện mặc định. Lịch sử ở lại bản gốc. Hai bản không đồng bộ.',
                            )}
                      </small>
                    </span>
                    <i aria-hidden="true">
                      {mode === value && <Check size={13} strokeWidth={3} />}
                    </i>
                  </label>
                )
              })}
            </fieldset>
            {!uploading && !temporaryTab && (
              <p className="pt-hint" role="note">
                {move
                  ? tr(
                      'Xóa dữ liệu trang hoặc đóng cửa sổ riêng tư có thể làm mất dự án. Người dùng chung trình duyệt cũng xem được bảng.',
                    )
                  : tr(
                      'Ai dùng chung trình duyệt này cũng có thể mở dự án, kể cả sau khi bạn đăng xuất.',
                    )}
              </p>
            )}
          </>
        )}
        {ready && move && !uploading && <ReportLinkNotice id={linkNote} moving />}
        {full && (
          <p role="alert" className="form-error">
            {tr(
              'Đã đủ số dự án trên tài khoản. Hãy lưu trữ bớt dự án hoặc chọn “Trình duyệt này”.',
            )}
          </p>
        )}
        {error && (
          <p role="alert" className="form-error">
            {partial &&
              tr('Đã lưu trên trình duyệt. Chưa xác nhận được việc xóa bản trên tài khoản.') + ' '}
            {tr.message(error)}
          </p>
        )}
        <div className="pt-actions">
          {partial ? (
            <button
              type="button"
              className="pt-quiet"
              disabled={busy}
              onClick={() => finish({ place: 'browser', saved })}
            >
              {tr('Mở bản trên trình duyệt')}
            </button>
          ) : (
            <button type="button" className="pt-quiet" disabled={busy} onClick={dismiss}>
              {tr('Hủy')}
            </button>
          )}
          {ready && (
            <button
              type="button"
              className="primary-action"
              aria-describedby={move && !uploading ? linkNote : undefined}
              onClick={() => void submit()}
              disabled={disabled}
            >
              {busy ? tr('Đang lưu…') : partial ? tr('Thử lại') : confirm}
            </button>
          )}
        </div>
      </div>
    </BoardDialog>
  )
}
