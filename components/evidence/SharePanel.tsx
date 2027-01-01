import { tabHref } from '@/lib/browser-storage'
import { eligibleText } from '@/lib/action-suggestions'
import { measure } from '@/lib/hosted/usage'
import { PolicyLinks } from '@/components/Policy'
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Check,
  ChevronRight,
  CircleHelp,
  Copy,
  ExternalLink,
  Link2,
  RefreshCw,
  Share2,
  Sparkles,
} from 'lucide-react'
import { useLanguage } from '../Language'
import { readingPages, atAnchor } from '@/lib/reading-pages'
import FocusPanel from '../board/FocusPanel'
import { usePhoneBoard } from '../board/usePhoneBoard'
import { PageTurn } from '../board/PageTurn'
import BoardDialog from '../board/BoardDialog'
import { SheetHeader } from '../board/ProjectInfo'
import { searchText } from '../board/board-logic'
import type { SharedBoard } from '@/lib/cloud/client'
import { requestReport, reportProblem, reportURL } from '@/lib/cloud/reports'
import type { PublishOptions, Report, ReportScope, ReportAccess, ReportLink } from '@/lib/reports'
import ReportView, { type ReportReturn } from './ReportView'

type Preview = { report: Report; preview: string; options: PublishOptions; request: string }
type Props = { account: string; board: SharedBoard; close: () => void }
type Options = Omit<PublishOptions, 'id' | 'revision' | 'version' | 'link'>
const defaults: Options = { scope: 'masked', names: false, proof: false, visible: [], days: 7 }
const replace = (list: number[], n: number) =>
  list.includes(n) ? list.filter((i) => i !== n) : [...list, n]
const stamp = (date: string, lang: string) =>
  new Date(date).toLocaleString(lang, { dateStyle: 'medium', timeStyle: 'short' })
// Keep selecting what will be shared separate from permission to send titles
// for screening. Neither switching lists nor receiving advice grants consent.
function Titles({
  done,
  options,
  write,
  access,
  board,
  account,
  pending,
  run,
  refresh,
}: Pick<Props, 'board' | 'account'> & {
  done: () => void
  options: Options
  write: (value: Options) => void
  access: ReportAccess
  pending: boolean
  run: (fn: () => Promise<void>) => Promise<void>
  refresh: () => Promise<void>
}) {
  const t = useLanguage()
  const [selection, select] = useState<number[]>([])
  const [suggestions, suggest] = useState<{ clear: number[]; skipped: number }>()
  const [query, search] = useState('')
  const [tags, tag] = useState(['identity', 'work', 'finance'])
  const [consent, agree] = useState(false)
  const tasks = board.plan.tasks
    .map((task, i) => ({ title: task.title, i }))
    .filter((p) => searchText(p.title).includes(searchText(query)))
  const eligible = tasks.filter(({ title }) => eligibleText(title))
  const limit = Math.min(120, 12 * access.remaining)
  const categories = [
    ['identity', t('Tên người, tổ chức, địa điểm')],
    ['work', t('Nội dung nội bộ')],
    ['finance', t('Tiền và tài khoản')],
  ]
  function reset() {
    agree(false)
    suggest(undefined)
  }
  const ask = () =>
    run(async () => {
      try {
        const result = await requestReport<{ clear: number[]; skipped: number }>(
          'screen',
          {
            id: board.id,
            revision: board.revision,
            selected: selection,
            categories: tags,
            consent: 'selected-titles-to-nace',
          },
          account,
        )
        if (
          process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1' &&
          (result.clear.length || result.skipped < selection.length)
        )
          measure('report_action', 'ai_checked')
        // Only the exact set the owner consented to may be suggested.
        const clear = selection.filter(
          (i) => eligibleText(board.plan.tasks[i]?.title) && result.clear.includes(i),
        )
        suggest({ ...result, clear })
        move(0)
        visit('results')
      } finally {
        agree(false)
        await refresh()
      }
    })

  const phone = usePhoneBoard()
  const [anchor, move] = useState(0)
  const [step, visit] = useState<'choose' | 'screen' | 'criteria' | 'confirm' | 'results'>('choose')
  const changes = step === 'screen'
  const results = step === 'results' && suggestions
  const source = results ? selection.map((i) => ({ i, title: board.plan.tasks[i]?.title })) : tasks
  const pages = readingPages(source, phone ? 4 : 10, () => 1)
  const page = atAnchor(pages, anchor)
  const titles = {
    choose: t('Hiện tên việc'),
    screen: t('Chọn tên để kiểm tra'),
    criteria: t('Dấu hiệu cần tìm'),
    confirm: t('Kiểm tra bằng AI'),
    results: t('Gợi ý bằng AI'),
  }
  const go = (value: typeof step) => {
    if (pending) return
    visit(value)
    if (value === 'choose') search('')
    move(0)
    agree(false)
  }
  const back = () => {
    if (pending) return
    if (step === 'choose') done()
    else go(step === 'screen' ? 'choose' : step === 'confirm' ? 'criteria' : 'screen')
  }
  const all = changes ? selection : options.visible
  return (
    <FocusPanel key={step} title={titles[step]} back={back} close={back} pending={pending}>
      <div className="pg-reports pg-title-work">
        {step === 'criteria' ? (
          <>
            <fieldset className="pg-mask-categories" disabled={pending}>
              {categories.map(([key, label]) => (
                <label className="pg-opt-in" key={key}>
                  <input
                    type="checkbox"
                    checked={tags.includes(key)}
                    onChange={() => {
                      tag(tags.includes(key) ? tags.filter((v) => v !== key) : [...tags, key])
                      reset()
                    }}
                  />
                  {label}
                </label>
              ))}
            </fieldset>
            <p className="pt-hint">
              {t(
                'AI có thể bỏ sót thông tin riêng. Tên có dữ liệu nhạy cảm hoặc chỉ dẫn đáng ngờ sẽ được bỏ qua.',
              )}
            </p>
            <button
              type="button"
              className="primary-action"
              disabled={pending || !tags.length}
              onClick={() => go('confirm')}
            >
              {t('Xem lại')}
            </button>
          </>
        ) : step === 'confirm' ? (
          <>
            <ul className="pg-screen-list" data-user-content>
              {selection.map((i) => (
                <li key={i}>{board.plan.tasks[i]?.title}</li>
              ))}
            </ul>
            <p className="pt-hint">
              {t('Nace AI quy định thời gian lưu.')}{' '}
              <a
                className="pt-link"
                href="https://www.nace.ai/policies/privacy-policy"
                rel="noopener noreferrer"
                target="_blank"
              >
                {t('Quyền riêng tư')}
              </a>
            </p>
            <label className="pg-opt-in">
              <input
                type="checkbox"
                checked={consent}
                disabled={pending || !selection.length}
                onChange={(e) => agree(e.target.checked)}
              />
              {t(
                'Gửi {0} tên cùng tiêu chí cho Nace AI. Không gửi mô tả hay minh chứng.',
                selection.length,
              )}
            </label>
            <button
              type="button"
              className="primary-action"
              onClick={() => void ask()}
              disabled={
                pending || !consent || !tags.length || !selection.length || selection.length > limit
              }
            >
              <Sparkles size={15} />
              {t('Kiểm tra bằng AI')}
            </button>
          </>
        ) : (
          <>
            {results ? (
              <p role="status">
                {t(
                  'Có thể hiện {0}/{1} tên. Đã bỏ qua {2} tên. Hãy xem lại từng dòng trước khi chia sẻ.',
                  suggestions.clear.length,
                  selection.length,
                  suggestions.skipped,
                )}
              </p>
            ) : (
              <>
                {changes ? (
                  <p className="pt-hint">
                    {t('Còn {0} lượt hôm nay. Mỗi lượt tối đa 12 tên.', access.remaining)}
                  </p>
                ) : (
                  <div className="pg-log-head">
                    <p>{t('Chỉ đánh dấu tên việc bạn muốn người nhận đọc được.')}</p>
                    {access.ai && (
                      <button type="button" className="pt-quiet" onClick={() => go('screen')}>
                        <Sparkles size={15} />
                        {t('Gợi ý bằng AI')}
                      </button>
                    )}
                  </div>
                )}
                {board.plan.tasks.length > 6 && (
                  <input
                    type="search"
                    value={query}
                    placeholder={t('Tìm công việc')}
                    aria-label={t('Tìm công việc')}
                    onChange={(e) => {
                      search(e.target.value)
                      agree(false)
                      move(0)
                    }}
                  />
                )}
              </>
            )}
            <div className="pg-title-picks">
              {!source.length && <p className="pt-hint">{t('Không có việc')}</p>}
              {pages[page]?.rows.map(({ title, i }) => {
                const allowed = !changes || eligibleText(title)
                const picked = all.includes(i)
                return (
                  <div className="pg-pick-line" key={i}>
                    {results ? (
                      <div className="pg-reviewed-row">
                        <span data-user-content>{title}</span>
                        <small>
                          {suggestions.clear.includes(i) ? t('Có thể hiện') : t('Nên giữ ẩn')}
                        </small>
                      </div>
                    ) : (
                      <label>
                        <input
                          type="checkbox"
                          checked={picked}
                          disabled={
                            pending || !allowed || (changes && !picked && selection.length >= limit)
                          }
                          onChange={() => {
                            if (changes) {
                              select(replace(selection, i))
                              reset()
                            } else write({ ...options, visible: replace(options.visible, i) })
                          }}
                        />
                        <span data-user-content>
                          <small>#{i + 1}</small> {title}
                        </span>
                        {!allowed && <small>{t('Không gửi cho AI')}</small>}
                      </label>
                    )}
                  </div>
                )
              })}
            </div>
            <PageTurn pages={pages} index={page} total={source.length} move={move} />
            {results ? (
              <button
                type="button"
                className="primary-action"
                disabled={pending}
                onClick={() => {
                  write({
                    ...options,
                    visible: [
                      ...options.visible.filter((i) => !selection.includes(i)),
                      ...suggestions.clear,
                    ],
                  })
                  go('choose')
                }}
              >
                {t('Áp dụng gợi ý')}
              </button>
            ) : (
              <div className="pg-title-actions">
                {all.length > 0 ? (
                  <button
                    type="button"
                    className="pt-link"
                    onClick={() => {
                      if (changes) {
                        select([])
                        reset()
                      } else write({ ...options, visible: [] })
                    }}
                  >
                    {changes ? t('Bỏ chọn') : t('Ẩn tất cả')}
                  </button>
                ) : (
                  changes && (
                    <button
                      className="pt-link"
                      type="button"
                      disabled={!limit || !eligible.length}
                      onClick={() => {
                        select(eligible.slice(0, limit).map((v) => v.i))
                        reset()
                      }}
                    >
                      {t('Chọn {0} tên cho AI', Math.min(eligible.length, limit))}
                    </button>
                  )
                )}
                <button
                  className="primary-action"
                  type="button"
                  disabled={pending || (changes && (!selection.length || selection.length > limit))}
                  onClick={() => (changes ? go('criteria') : done())}
                >
                  {changes ? t('Tiếp tục') : t('Xong')} · {all.length}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </FocusPanel>
  )
}

export default function SharePanel({ account, board, close }: Props) {
  const t = useLanguage()
  const [help, helpWith] = useState<'links' | 'scope' | 'limit' | 'pick'>()
  const [anchor, advance] = useState(0)
  const [lockedRevision, lockRevision] = useState(board.revision)
  const [access, set] = useState<ReportAccess>()
  const [editing, edit] = useState<ReportLink>()
  const [options, write] = useState<Options>(defaults)
  const [preview, show] = useState<Preview>()
  const router = useRef<ReportReturn>(null)
  const [confirming, confirm] = useState(false)
  const ready = useRef<HTMLButtonElement>(null)
  const permissions = useRef<HTMLDivElement>(null)
  const [revoke, remove] = useState<ReportLink>()
  const [pending, wait] = useState(false)
  const [error, warn] = useState('')
  const [fresh, mark] = useState('')
  const [revoked, showRevoked] = useState(false)
  const [copied, check] = useState('')
  const [fallback, manual] = useState('')
  const [opened, begin] = useState(false)
  const lock = useRef(false)
  const err = useRef<HTMLParagraphElement>(null)
  const top = useRef<HTMLDivElement>(null)
  const title = t('Chia sẻ báo cáo')
  const id = board.id,
    revision = board.revision
  const counted = useRef(false)
  const refresh = useCallback(async () => {
    const info = await requestReport<ReportAccess>('list', { id }, account)
    if (process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1' && !counted.current) {
      counted.current = true
      measure('report_action', 'opened')
    }
    set(info)
  }, [id, account])
  const run = useCallback(
    async (action: () => Promise<void>) => {
      if (lock.current) return
      lock.current = true
      wait(true)
      warn('')
      check('')
      manual('')
      try {
        await action()
      } catch (e) {
        if (process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1' && e instanceof Error) {
          if (e.message === 'report_limit') measure('limit_hit', 'links')
          if (e.message === 'report_quota') measure('limit_hit', 'suggestions')
        }
        warn(reportProblem(t, e))
      } finally {
        lock.current = false
        wait(false)
      }
    },
    [t],
  )
  useEffect(() => {
    const timer = window.setTimeout(() => void run(refresh), 0)
    return () => clearTimeout(timer)
  }, [refresh, run])
  useEffect(() => {
    if (error) err.current?.scrollIntoView({ block: 'nearest' })
  }, [error])
  function reset() {
    helpWith(undefined)
    show(undefined)
    confirm(false)
    edit(undefined)
    write(defaults)
    remove(undefined)
    warn('')
    begin(false)
    top.current?.closest('[role=dialog]')?.scrollTo({ top: 0 })
  }
  function chooseScope(scope: ReportScope) {
    if (scope === options.scope) return
    write({ ...options, scope, names: false, proof: false, visible: [] })
    warn('')
  }
  const leave = () => {
    if (lock.current) return
    if (confirming) {
      confirm(false)
      requestAnimationFrame(() => ready.current?.focus())
    } else if (preview) {
      if (!router.current?.back()) {
        show(undefined)
        warn('')
        requestAnimationFrame(() =>
          top.current
            ?.querySelector<HTMLButtonElement>('.pg-choose-report + button, button.primary-action')
            ?.focus(),
        )
      }
    } else if (opened || revoke) reset()
    else close()
  }
  function start(item?: ReportLink) {
    reset()
    lockRevision(board.revision)
    edit(item)
    begin(true)
    write({ ...defaults, ...(item && { scope: item.scope, proof: item.proof, names: item.names }) })
    mark('')
    showRevoked(false)
    check('')
    manual('')
  }
  const prepare = () =>
    run(async () => {
      showRevoked(false)
      const draft: PublishOptions = {
        ...options,
        id,
        revision,
        link: editing?.id ?? crypto.randomUUID(),
        version: editing?.version ?? 0,
      }
      const proposal = await requestReport<{ report: Report; preview: string }>(
        'preview',
        draft,
        account,
      )
      if (process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1')
        measure('report_action', draft.scope === 'masked' ? 'preview_masked' : 'preview_full')
      show({ ...proposal, options: draft, request: crypto.randomUUID() })
      top.current?.closest('[role=dialog]')?.scrollTo({ top: 0 })
    })
  const publish = () =>
    run(async () => {
      if (
        !preview ||
        !confirming ||
        preview.options.id !== id ||
        preview.options.revision !== revision
      )
        return
      const created = await requestReport<{
        id: string
        code: string
        version: number
        expires: string
      }>(
        'publish',
        {
          ...preview.options,
          request: preview.request,
          preview: preview.preview,
        },
        account,
      )
      if (process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1')
        measure(
          'report_action',
          editing
            ? 'refreshed'
            : preview.options.scope === 'masked'
              ? 'publish_masked'
              : 'publish_full',
        )
      showRevoked(false)
      mark(created.id)
      advance(0)
      reset()
      set((old) =>
        old
          ? {
              ...old,
              links: [
                {
                  ...created,
                  scope: options.scope,
                  names: options.names,
                  proof: options.proof,
                  revision,
                  paused: false,
                  old: false,
                  updated: new Date().toISOString(),
                },
                ...old.links.filter((l) => l.id !== created.id),
              ],
            }
          : old,
      )
      await refresh()
    })
  async function copy(link: ReportLink) {
    if (!link.code || link.paused) return
    const url = reportURL(link.code)
    manual('')
    check('')
    try {
      await navigator.clipboard.writeText(url)
      if (process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1') measure('report_action', 'copied')
      check(link.id)
    } catch {
      manual(link.id)
    }
  }
  // Indices selected in the picker must only ever refer to the revision
  // whose titles the sender saw, even if the AI quota refresh gets new data.
  const stale = access?.revision !== revision || lockedRevision !== revision
  const links = access?.links ?? []
  const current = links.findIndex((item) => item.id === fresh)
  const pages = readingPages(links, 1, () => 1)
  const page = atAnchor(pages, current >= 0 ? current : anchor)
  const info = () => helpWith(undefined)
  const detail = {
    scope: t('Người nhận thấy gì?'),
    links: t('Cách dùng liên kết'),
    limit: t('Liên kết đang dùng'),
  }
  const explain = (subject: keyof typeof detail) => (
    <button
      type="button"
      className="pt-ghost pg-report-info"
      title={detail[subject]}
      aria-label={detail[subject]}
      onClick={() => helpWith(subject)}
    >
      <CircleHelp size={16} />
    </button>
  )
  const free = !!access && access.links.length < access.capacity
  // The first link has nothing to manage yet. Keep the review and publish
  // actions distinct, and never fall back to an unmasked report automatically.
  const composing = opened || (free && !stale && !access?.links.length && !!access?.masked)
  const label = confirming ? t('Quyền xem') : preview ? t('Xem trước') : title
  const expired = preview && (preview.options.id !== id || preview.options.revision !== revision)
  return (
    <BoardDialog sheet title={label} onClose={leave}>
      <SheetHeader
        name={label}
        back={preview || composing || revoke ? leave : undefined}
        icon={Share2}
        close={() => {
          if (!lock.current) close()
        }}
        pending={pending}
      />
      <div className="pg-reports" ref={top} data-preview={!!preview} aria-busy={pending}>
        {error && (
          <FocusPanel title={title} back={() => warn('')} close={() => warn('')}>
            <p ref={err} role="alert" className="form-error">
              {error}
            </p>
          </FocusPanel>
        )}
        {preview ? (
          <div className="pg-preview-page">
            <div hidden={confirming}>
              <ReportView route={router} report={preview.report} />
              <div className="pg-publish-actions">
                <button
                  className="primary-action"
                  type="button"
                  ref={ready}
                  disabled={pending || !!expired}
                  onClick={() => {
                    confirm(true)
                    requestAnimationFrame(() => permissions.current?.focus())
                  }}
                >
                  {t('Kiểm tra quyền xem')}
                </button>
              </div>
            </div>
            {expired && <p role="alert">{t('Bản này vừa thay đổi. Đọc lại trước khi gửi.')}</p>}
            {confirming && (
              <div className="pg-share-approval" tabIndex={-1} ref={permissions}>
                <strong>
                  {t('{0} ngày', preview.options.days)} ·{' '}
                  {preview.options.scope === 'full'
                    ? t('Bản đầy đủ')
                    : t(
                        'Hiện {0}/{1} tên việc',
                        preview.options.visible.length,
                        preview.report.plan.tasks.length,
                      )}
                  {' · '}
                  {t(preview.options.names ? 'Hiện tên thành viên' : 'Ẩn tên thành viên')}
                  {preview.options.scope === 'full' &&
                    ' · ' +
                      t(
                        preview.options.proof ? 'Minh chứng, link và nhận xét' : 'Minh chứng đã ẩn',
                      )}
                </strong>
                <div className="pg-share-rights">
                  {t('Chỉ chia sẻ khi có sự đồng ý.')} <PolicyLinks mode="terms" />
                </div>
                <div className="pg-publish-actions">
                  <span>
                    {editing
                      ? t('Liên kết cũ mở bản mới. Bản sao cũ vẫn còn.')
                      : t('Ai có liên kết cũng có thể xem và giữ bản sao.')}
                  </span>
                  <button
                    type="button"
                    className="primary-action"
                    disabled={pending || !!expired}
                    onClick={() => void publish()}
                  >
                    {editing ? t('Cập nhật liên kết') : t('Tạo liên kết')}
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <>
            <div className="pg-log-head">
              <h3 data-user-content>{board.plan.project.name}</h3>
              {composing && explain('scope')}
              {!composing && (
                <button
                  type="button"
                  className="pt-quiet"
                  aria-label={t('Tải lại')}
                  onClick={() => void run(refresh)}
                  disabled={pending}
                >
                  <RefreshCw size={15} />
                </button>
              )}
            </div>
            {!access && pending && <p role="status">{t('Đang tải…')}</p>}
            {revoked && (
              <p role="status" className="pg-revoked">
                <Check size={16} />
                {t('Đã thu hồi liên kết.')}
              </p>
            )}
            {access && (
              <>
                {stale && (
                  <p className="form-error">
                    {t('Dự án hoặc minh chứng vừa thay đổi. Mở lại dự án và xem trước bản mới.')}
                  </p>
                )}
                {!composing ? (
                  <>
                    {!!access.links.length && (
                      <section className="pg-report-links">
                        <h3 className="pg-link-stats">
                          {t('Liên kết báo cáo')} · {access.links.length}/{access.capacity}
                          {explain(links.length > access.capacity ? 'limit' : 'links')}
                        </h3>
                        {pages[page]?.rows.map((item) => (
                          <div className="pg-share-item" key={item.id}>
                            <b>
                              {item.scope === 'masked' ? t('Bản ẩn chi tiết') : t('Bản đầy đủ')}
                              {access.links.length > 1 && ' · ' + item.id.slice(0, 6)}
                            </b>
                            <small>
                              {t('Hết hạn')} · {stamp(item.expires, t.language)} ·{' '}
                              {t('Bản {0}', item.revision)}
                            </small>
                            {revoke ? null : item.paused ? (
                              <strong>{t('Đã dừng. Cập nhật để mở lại.')}</strong>
                            ) : item.old ? (
                              <small>{t('Dự án có thay đổi mới.')}</small>
                            ) : null}
                            {item.id === fresh && !revoke && !item.paused && !item.old && (
                              <strong role="status">
                                <Check size={15} />
                                {t('Liên kết đã sẵn sàng.')}
                              </strong>
                            )}
                            {revoke?.id === item.id ? (
                              <FocusPanel
                                title={t('Thu hồi liên kết')}
                                pending={pending}
                                back={() => {
                                  if (!lock.current) remove(undefined)
                                }}
                                close={() => {
                                  if (!lock.current) remove(undefined)
                                }}
                              >
                                <div className="pc-sheet-inset pg-stop-report">
                                  <strong>
                                    {t(item.scope === 'masked' ? 'Bản ẩn chi tiết' : 'Bản đầy đủ')}{' '}
                                    · {t('Bản {0}', item.revision)}
                                    {access.links.length > 1 && ' · ' + item.id.slice(0, 6)}
                                  </strong>
                                  <p>
                                    {t(
                                      'Người nhận sẽ không mở lại được báo cáo. Bản sao đã lưu vẫn còn.',
                                    )}
                                  </p>
                                  <div className="wf-actions">
                                    <button
                                      type="button"
                                      className="pt-quiet"
                                      disabled={pending}
                                      onClick={() => remove(undefined)}
                                    >
                                      {t('Hủy')}
                                    </button>
                                    <button
                                      type="button"
                                      disabled={pending}
                                      className="primary-action"
                                      onClick={() =>
                                        void run(async () => {
                                          await requestReport(
                                            'revoke',
                                            { id, link: item.id, version: item.version },
                                            account,
                                          )
                                          if (process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1')
                                            measure('report_action', 'revoked')
                                          reset()
                                          showRevoked(true)
                                          mark('')
                                          set({
                                            ...access,
                                            links: access.links.filter((a) => a.id !== item.id),
                                          })
                                          await refresh()
                                        })
                                      }
                                    >
                                      {t('Thu hồi liên kết')}
                                    </button>
                                  </div>
                                </div>
                              </FocusPanel>
                            ) : null}
                            <div className="wf-actions">
                              {item.code && !item.paused && (
                                <>
                                  <button
                                    type="button"
                                    className="pt-quiet"
                                    disabled={pending}
                                    onClick={() => void copy(item)}
                                  >
                                    <Copy size={15} />
                                    {copied === item.id ? t('Đã sao chép') : t('Sao chép liên kết')}
                                  </button>
                                  <a
                                    className="pt-quiet"
                                    href={reportURL(item.code)}
                                    target="_blank"
                                    rel="noreferrer noopener"
                                    aria-label={t('Mở báo cáo')}
                                  >
                                    <ExternalLink size={15} />
                                  </a>
                                </>
                              )}
                              <button
                                type="button"
                                className="pt-link"
                                disabled={pending || stale || access.links.length > access.capacity}
                                onClick={() => start(item)}
                              >
                                {t('Cập nhật liên kết')}
                              </button>
                              <button
                                type="button"
                                className="pt-link"
                                disabled={pending}
                                onClick={() => remove(item)}
                              >
                                {t('Thu hồi liên kết')}
                              </button>
                            </div>
                            {fallback === item.id && item.code && (
                              <input
                                aria-label={t('Sao chép liên kết')}
                                readOnly
                                data-user-content
                                value={reportURL(item.code)}
                                onFocus={(e) => e.target.select()}
                              />
                            )}
                          </div>
                        ))}
                        {!revoke && (
                          <PageTurn
                            pages={pages}
                            index={page}
                            total={links.length}
                            move={(n) => {
                              mark('')
                              advance(n)
                              check('')
                              manual('')
                            }}
                          />
                        )}
                      </section>
                    )}
                    {!revoke && (
                      <>
                        {free && (
                          <button
                            type="button"
                            className="pt-quiet"
                            disabled={pending || stale}
                            onClick={() => start()}
                          >
                            <Link2 size={16} />
                            {t('Liên kết mới')}
                          </button>
                        )}
                      </>
                    )}
                  </>
                ) : (
                  <fieldset className="pg-choose-report" disabled={pending}>
                    {editing ? (
                      <strong>
                        {t(editing.scope === 'masked' ? 'Bản ẩn chi tiết' : 'Bản đầy đủ')}
                      </strong>
                    ) : (
                      <div className="pt-choices">
                        <button
                          type="button"
                          aria-pressed={options.scope === 'full'}
                          onClick={() => chooseScope('full')}
                        >
                          {t('Bản đầy đủ')}
                        </button>
                        {access.masked && (
                          <button
                            type="button"
                            aria-pressed={options.scope === 'masked'}
                            onClick={() => chooseScope('masked')}
                          >
                            {t('Ẩn nội dung')}
                          </button>
                        )}
                      </div>
                    )}
                    {!options.names && (
                      <p className="pg-report-note">
                        {options.scope === 'full'
                          ? t('Mô tả và ghi chú có thể chứa tên riêng.')
                          : t('Lịch và khối lượng việc có thể lộ danh tính.')}
                      </p>
                    )}
                    <label className="pg-opt-in">
                      <input
                        type="checkbox"
                        checked={options.names}
                        onChange={() => write({ ...options, names: !options.names })}
                      />
                      <span>{t('Hiện tên thành viên')}</span>
                    </label>
                    {options.scope === 'full' ? (
                      <label className="pg-opt-in">
                        <input
                          type="checkbox"
                          checked={options.proof}
                          onChange={() => write({ ...options, proof: !options.proof })}
                        />
                        <span>{t('Minh chứng, link và nhận xét')}</span>
                      </label>
                    ) : (
                      board.plan.tasks.length > 0 && (
                        <button
                          className="pt-quiet pg-pick-report"
                          type="button"
                          onClick={() => helpWith('pick')}
                          disabled={stale}
                        >
                          <span>{t('Hiện tên việc')}</span>
                          <span>
                            {options.visible.length}/{board.plan.tasks.length}
                          </span>
                          {access.ai && <Sparkles size={15} aria-label={t('Gợi ý bằng AI')} />}
                          <ChevronRight size={16} aria-hidden />
                        </button>
                      )
                    )}
                    <label className="field pg-mask-days">
                      <span>{t('Hết hạn')}</span>
                      <select
                        value={options.days}
                        onChange={(e) => write({ ...options, days: Number(e.target.value) })}
                      >
                        {[1, 7, 30, 90].map((day) => (
                          <option key={day} value={day}>
                            {t('{0} ngày', day)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button
                      type="button"
                      className="primary-action"
                      disabled={stale || (options.scope === 'masked' && !access.masked)}
                      onClick={() => void prepare()}
                    >
                      {t('Xem trước')}
                    </button>
                  </fieldset>
                )}
              </>
            )}
          </>
        )}
      </div>
      {help === 'pick' && access && !stale && (
        <Titles
          key={board.revision}
          done={info}
          options={options}
          write={write}
          access={access}
          board={board}
          account={account}
          pending={pending}
          run={run}
          refresh={refresh}
        />
      )}
      {help && help !== 'pick' && (
        <FocusPanel title={detail[help]} back={info} close={info}>
          <p>
            {help === 'scope'
              ? options.scope === 'full'
                ? t(
                    'Hiện dự án, mục tiêu, mô tả, quy trình, đầu vào và kết quả. Kiểm tra cả đường dẫn trong nội dung.',
                  )
                : t(
                    'Ẩn tên dự án, mô tả và minh chứng. Vẫn hiện tiến độ, lịch, phân công và xác nhận. Bạn có thể hiện riêng một số tên việc.',
                  )
              : help === 'limit'
                ? t(
                    'Các liên kết cũ vẫn dùng được đến khi hết hạn. Thu hồi bớt liên kết để cập nhật báo cáo.',
                  )
                : t(
                    'Liên kết giữ nguyên bản đã gửi. Thay minh chứng hoặc yêu cầu làm rõ sẽ tạm dừng tất cả liên kết.',
                  )}
          </p>
          {help === 'links' &&
            access &&
            !free &&
            access.capacity === 1 &&
            process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1' && (
              <a
                className="pt-link pg-more-links"
                href={tabHref('/pricing')}
                target="_blank"
                rel="noreferrer"
                onClick={() => measure('billing_action', 'from_report')}
              >
                {t('Cần thêm liên kết?')} <ExternalLink size={14} />
              </a>
            )}
        </FocusPanel>
      )}
    </BoardDialog>
  )
}
