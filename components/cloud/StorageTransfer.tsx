'use client'

import { browserStorage, temporaryTab } from '@/lib/browser-storage'
import { useEffect, useId, useRef, useState } from 'react'
import ReportLinkNotice from './ReportLinkNotice'
import {
  ArrowRight,
  ArrowRightLeft,
  ChevronRight,
  Cloud as CloudIcon,
  Copy,
  Laptop,
} from 'lucide-react'
import SettingsRow from '../board/SettingsRow'
import FocusPanel from '../board/FocusPanel'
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
  const [reviewing, review] = useState(false)
  const [legacy, consent] = useState(false)
  const [more, details] = useState(false)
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
    if (
      !reviewing ||
      (legacyNotice && !legacy) ||
      disabled ||
      !ready ||
      !proposed ||
      running.current
    )
      return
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

  const partial = !!saved && !!error
  const reviewTitle = move ? tr('Di chuyển') : tr('Sao chép')
  const confirm = move
    ? uploading
      ? tr('Chuyển lên tài khoản')
      : tr('Chuyển về trình duyệt')
    : tr('Chép và mở bản sao')
  const legacyNotice = move && !uploading
  const effect = !move
    ? tr('Giữ tiến độ. Hai bản cập nhật riêng. Lịch sử ở bản gốc.')
    : uploading
      ? tr('Lưu xong mới xóa bản trên máy. Giữ tiến độ, lịch sử và bố cục.')
      : tr('Lưu xong sẽ xóa bản trên tài khoản.')
  const risk = uploading
    ? ''
    : copyOnly
      ? tr('Tải lại hoặc đóng tab sẽ mất bản sao.')
      : move
        ? tr('Ai dùng chung cũng xem được. Xóa dữ liệu trang sẽ mất bản này.')
        : tr('Ai dùng trình duyệt này cũng xem được, kể cả sau khi bạn đăng xuất.')

  function select(value: TransferMode) {
    if (!ready || full || busy) return
    setMode(value)
    setError('')
    consent(false)
    review(true)
  }
  function returnToChoices() {
    if (running.current) return
    if (partial) return dismiss()
    setError('')
    consent(false)
    review(false)
  }
  const reviewBack = () => {
    if (running.current) return
    if (legacy && !partial) consent(false)
    else if (error && !partial) setError('')
    else returnToChoices()
  }
  const explanation = move
    ? uploading
      ? tr(
          'Giữ tiến độ, lịch sử và cách bạn xem bảng. Khi lưu xong, Purrgress sẽ xóa bản trên trình duyệt.',
        )
      : tr(
          'Giữ tiến độ, lịch sử và cách bạn xem bảng. Bản trên tài khoản sẽ bị xóa. Bạn chỉ mở được dự án ở đây.',
        )
    : tr(
        'Bản sao giữ tiến độ, dùng bố cục và giao diện mặc định. Lịch sử ở lại bản gốc. Hai bản không đồng bộ.',
      )
  const changedName = proposed && proposed.project.name !== projectName
  return (
    <FocusPanel title={title} close={dismiss} pending={busy}>
      <div className="pg-transfer">
        <div className="pg-transfer-route">
          <strong data-user-content>{projectName}</strong>
          <div>
            <span>
              <Origin size={16} />
              {from}
            </span>
            <ArrowRight size={16} aria-hidden />
            <span>
              <Destination size={16} />
              {to}
            </span>
          </div>
          <small data-user-content>{user.email}</small>
        </div>
        {!ready && !error && (
          <p role="status" className="pt-hint">
            {tr('Đang kiểm tra…')}
          </p>
        )}
        {ready && !full && (
          <>
            {blockReason && <p className="pt-hint">{blockReason}</p>}
            {!blockReason && copyOnly && <p className="pt-hint">{risk}</p>}
            <div className="pg-layout-rows pg-transfer-pick">
              <SettingsRow
                icon={Copy}
                label={tr('Sao chép')}
                value={tr('Giữ hai bản')}
                action={() => select('copy')}
                disabled={busy}
              />
              {!blocked && !copyOnly && (
                <SettingsRow
                  icon={ArrowRightLeft}
                  label={tr('Di chuyển')}
                  value={tr('Xóa bản cũ')}
                  action={() => select('move')}
                  disabled={busy}
                />
              )}
            </div>
          </>
        )}
        {full && (
          <p role="alert" className="form-error">
            {tr(
              'Đã đủ số dự án trên tài khoản. Hãy lưu trữ bớt dự án hoặc chọn “Trình duyệt này”.',
            )}
          </p>
        )}
        {error && !ready && (
          <p role="alert" className="form-error">
            {tr.message(error)}
          </p>
        )}
        {reviewing && ready && proposed && (
          <FocusPanel title={reviewTitle} back={reviewBack} close={dismiss} pending={busy}>
            <div className="pg-transfer pg-transfer-review">
              <div className="pg-transfer-route">
                <strong data-user-content>{proposed.project.name}</strong>
                {changedName && (
                  <small>
                    {tr('Bản gốc')} · <bdi data-user-content>{projectName}</bdi>
                  </small>
                )}
                <small data-user-content>{user.email}</small>
              </div>
              {error ? (
                <p role="alert" className="form-error">
                  {partial &&
                    tr('Đã lưu trên trình duyệt. Chưa xác nhận được việc xóa bản trên tài khoản.')}
                  {!partial && tr.message(error)}
                </p>
              ) : legacy ? (
                <ReportLinkNotice id={linkNote} moving />
              ) : (
                <>
                  <div className="pg-transfer-effect">
                    <p>{effect}</p>

                    {risk && <p role="note">{risk}</p>}
                  </div>
                  <button
                    type="button"
                    className="pt-link"
                    aria-haspopup="dialog"
                    disabled={busy}
                    onClick={() => details(true)}
                  >
                    {tr('Xem chi tiết')}
                    <ChevronRight size={15} />
                  </button>
                </>
              )}
              {more && (
                <FocusPanel
                  title={tr('Xem chi tiết')}
                  close={() => details(false)}
                  back={() => details(false)}
                >
                  <div className="pg-transfer pg-transfer-effect" data-reading>
                    <p>{explanation}</p>

                    {!uploading && !temporaryTab && (
                      <p>
                        {move
                          ? tr(
                              'Xóa dữ liệu trang hoặc đóng cửa sổ riêng tư có thể làm mất dự án. Người dùng chung trình duyệt cũng xem được bảng.',
                            )
                          : tr(
                              'Ai dùng chung trình duyệt này cũng có thể mở dự án, kể cả sau khi bạn đăng xuất.',
                            )}
                      </p>
                    )}
                    {copyOnly && (
                      <p>
                        {tr(
                          'Bản trong tab này sẽ mất khi tải lại hoặc đóng tab. Bản trên tài khoản vẫn còn.',
                        )}
                      </p>
                    )}
                  </div>
                </FocusPanel>
              )}
              <div className="pt-actions">
                {partial && (
                  <button
                    type="button"
                    className="pt-quiet"
                    disabled={busy}
                    onClick={() => finish({ place: 'browser', saved })}
                  >
                    {tr('Mở bản trên trình duyệt')}
                  </button>
                )}
                {error && !partial ? (
                  <button type="button" className="pt-quiet" onClick={reviewBack}>
                    {tr('Quay lại')}
                  </button>
                ) : legacyNotice && !legacy ? (
                  <button
                    type="button"
                    className="primary-action"
                    onClick={() => consent(true)}
                    disabled={disabled}
                  >
                    {tr('Tiếp tục')}
                    <ArrowRight size={16} />
                  </button>
                ) : (
                  <button
                    type="button"
                    className="primary-action"
                    aria-describedby={legacy && !error ? linkNote : undefined}
                    disabled={disabled}
                    onClick={() => void submit()}
                  >
                    {busy ? tr('Đang lưu…') : partial ? tr('Thử lại') : confirm}
                  </button>
                )}
              </div>
            </div>
          </FocusPanel>
        )}
      </div>
    </FocusPanel>
  )
}
