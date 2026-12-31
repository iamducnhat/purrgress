import { tabHref } from '@/lib/browser-storage'
import { eligibleText } from '@/lib/action-suggestions'
import { measure } from '@/lib/hosted/usage'
import { PolicyLinks } from '@/components/Policy'
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  Link2,
  RefreshCw,
  Share2,
  Sparkles,
} from 'lucide-react'
import { useLanguage } from '../Language'
import BoardDialog from '../board/BoardDialog'
import { SheetHeader } from '../board/ProjectInfo'
import { searchText } from '../board/board-logic'
import type { SharedBoard } from '@/lib/cloud/client'
import { requestReport, reportProblem, reportURL } from '@/lib/cloud/reports'
import type { PublishOptions, Report, ReportScope, ReportAccess, ReportLink } from '@/lib/reports'
import ReportView from './ReportView'

type Preview = { report: Report; preview: string; options: PublishOptions; request: string }
type Props = { account: string; board: SharedBoard; close: () => void }
type Options = Omit<PublishOptions, 'id' | 'revision' | 'version' | 'link'>
const defaults: Options = { scope: 'masked', names: false, proof: false, visible: [], days: 7 }
const replace = (list: number[], n: number) =>
  list.includes(n) ? list.filter((i) => i !== n) : [...list, n]
const stamp = (date: string, lang: string) =>
  new Date(date).toLocaleString(lang, { dateStyle: 'medium', timeStyle: 'short' })
function Titles({
  options,
  write,
  access,
  board,
  account,
  pending,
  run,
  refresh,
}: Pick<Props, 'board' | 'account'> & {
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
  const [enabled, enable] = useState(false)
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
      } finally {
        agree(false)
        await refresh()
      }
    })
  return (
    <section className="pg-mask-editor">
      {access.ai && (
        <div className="pg-log-head">
          {enabled && (
            <p className="pg-report-hint">
              {t('Chỉ đánh dấu tên việc bạn muốn người nhận đọc được.')}
            </p>
          )}
          <button
            type="button"
            className="pt-quiet"
            aria-pressed={enabled}
            onClick={() => {
              enable(!enabled)
              reset()
            }}
          >
            <Sparkles size={15} />
            {t('Gợi ý bằng AI')}
          </button>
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
          }}
        />
      )}
      <div className="pg-title-picks">
        {!tasks.length && <span>{t('Không có việc')}</span>}
        {tasks.map(({ title, i }) => (
          <div className="pg-pick-line" key={i}>
            <label>
              <input
                type="checkbox"
                checked={options.visible.includes(i)}
                onChange={() => write({ ...options, visible: replace(options.visible, i) })}
              />
              <span>
                <small>#{i + 1}</small> {title}
                {suggestions && selection.includes(i) && (
                  <small>
                    {suggestions.clear.includes(i) ? t('Có thể hiện') : t('Nên giữ ẩn')}
                  </small>
                )}
              </span>
            </label>
            {enabled && (
              <label>
                <input
                  type="checkbox"
                  disabled={
                    !eligibleText(title) || (!selection.includes(i) && selection.length >= limit)
                  }
                  checked={selection.includes(i)}
                  onChange={() => {
                    select(replace(selection, i))
                    reset()
                  }}
                  aria-label={
                    (eligibleText(title) ? t('Gửi tên này cho AI') : t('Không gửi cho AI')) +
                    ' · ' +
                    title
                  }
                />
                <span>{eligibleText(title) ? 'AI' : t('Không gửi cho AI')}</span>
              </label>
            )}
          </div>
        ))}
      </div>
      {!!options.visible.length && (
        <button
          className="pt-link"
          type="button"
          onClick={() => write({ ...options, visible: [] })}
        >
          {t('Ẩn tất cả')}
        </button>
      )}
      {enabled && (
        <div className="pg-ai-scope">
          <p>
            {t(
              'AI có thể bỏ sót thông tin riêng. Bạn chọn tên nào được hiện. Tên có dấu hiệu chứa dữ liệu nhạy cảm hoặc chỉ dẫn cho AI sẽ được bỏ qua.',
            )}
          </p>
          <div className="wf-actions">
            {categories.map(([key, label]) => (
              <label key={key}>
                <input
                  type="checkbox"
                  checked={tags.includes(key)}
                  onChange={() => {
                    tag(tags.includes(key) ? tags.filter((k) => k !== key) : [...tags, key])
                    reset()
                  }}
                />
                {label}
              </label>
            ))}
          </div>
          <div className="wf-actions">
            <button
              className="pt-quiet"
              type="button"
              disabled={!limit || !eligible.length}
              onClick={() => {
                select(eligible.slice(0, limit).map((v) => v.i))
                reset()
              }}
            >
              {t('Chọn {0} tên cho AI', Math.min(eligible.length, limit))}
            </button>
            {!!selection.length && (
              <button
                className="pt-link"
                type="button"
                onClick={() => {
                  select([])
                  reset()
                }}
              >
                {t('Bỏ chọn')}
              </button>
            )}
          </div>
          <small>{t('Còn {0} lượt hôm nay. Mỗi lượt tối đa 12 tên.', access.remaining)}</small>
          {!!selection.length && (
            <details className="pg-screen-review">
              <summary>{t('Xem {0} tên sẽ gửi', selection.length)}</summary>
              <ul>
                {selection.map((i) => (
                  <li key={i}>{board.plan.tasks[i]?.title}</li>
                ))}
              </ul>
            </details>
          )}
          <small>
            {t('Thời gian lưu do dịch vụ nhận dữ liệu quy định.')}{' '}
            <a
              className="pt-link"
              href="https://www.nace.ai/policies/privacy-policy"
              rel="noopener noreferrer"
              target="_blank"
            >
              {t('Quyền riêng tư')}
            </a>
          </small>
          <label className="pg-opt-in">
            <input
              type="checkbox"
              checked={consent}
              disabled={!selection.length}
              onChange={(e) => agree(e.target.checked)}
            />
            {t(
              'Tôi đồng ý gửi {0} tên và các mục cần kiểm tra cho Nace AI. Mô tả và minh chứng không được gửi.',
              selection.length,
            )}
          </label>
          <button
            type="button"
            className="pt-quiet"
            onClick={() => void ask()}
            disabled={
              pending || !consent || !tags.length || !selection.length || selection.length > limit
            }
          >
            <Sparkles size={15} />
            {t('Kiểm tra bằng AI')}
          </button>
          {suggestions && (
            <div role="status">
              <p>
                {t(
                  'Có thể hiện {0}/{1} tên. Đã bỏ qua {2} tên. Hãy xem lại từng dòng trước khi chia sẻ.',
                  suggestions.clear.length,
                  selection.length,
                  suggestions.skipped,
                )}
              </p>
              <button
                type="button"
                className="pt-quiet"
                onClick={() =>
                  write({
                    ...options,
                    visible: [
                      ...options.visible.filter((i) => !selection.includes(i)),
                      ...suggestions.clear,
                    ],
                  })
                }
              >
                {t('Áp dụng gợi ý')}
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  )
}

export default function SharePanel({ account, board, close }: Props) {
  const t = useLanguage()
  const [access, set] = useState<ReportAccess>()
  const [editing, edit] = useState<ReportLink>()
  const [options, write] = useState<Options>(defaults)
  const [preview, show] = useState<Preview>()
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
    show(undefined)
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
    if (preview) show(undefined)
    else if (opened || revoke) reset()
    else close()
  }
  function start(item?: ReportLink) {
    reset()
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
      if (!preview) return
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
  const stale = access?.revision !== revision
  const free = !!access && access.links.length < access.capacity
  // The first link has nothing to manage yet. Keep the review and publish
  // actions distinct, and never fall back to an unmasked report automatically.
  const composing = opened || (free && !stale && !access?.links.length && !!access?.masked)
  return (
    <BoardDialog sheet title={preview ? t('Xem trước') : title} onClose={leave}>
      <SheetHeader
        name={preview ? t('Xem trước') : title}
        back={preview || composing || revoke ? leave : undefined}
        icon={Share2}
        close={() => {
          if (!lock.current) close()
        }}
        pending={pending}
      />
      <div className="pg-reports" ref={top} data-preview={!!preview} aria-busy={pending}>
        {error && (
          <p ref={err} role="alert" className="form-error">
            {error}
          </p>
        )}
        {preview ? (
          <div className="pg-preview-page">
            <ReportView report={preview.report} />
            <div className="pg-share-rights">
              {t(
                'Hãy xin phép những người có tên hoặc minh chứng trong bản này trước khi chia sẻ.',
              )}{' '}
              <PolicyLinks mode="terms" />
            </div>
            <div className="pg-publish-actions">
              <span>
                {editing
                  ? t('Người có liên kết cũ sẽ thấy bản này.')
                  : t('Ai có liên kết đều xem được và có thể chuyển tiếp.')}{' '}
                {t('Hiệu lực {0} ngày.', options.days)}
              </span>
              <button
                type="button"
                className="primary-action"
                disabled={pending}
                onClick={() => void publish()}
              >
                {editing ? t('Cập nhật liên kết') : t('Tạo liên kết')}
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="pg-log-head">
              <h3>{board.plan.project.name}</h3>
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
                        <h3>
                          {t('Liên kết đang dùng')} · {access.links.length}/{access.capacity}
                        </h3>
                        {access.links.map((item) => (
                          <div className="pg-share-item" key={item.id}>
                            <b>
                              {item.scope === 'masked' ? t('Đã ẩn nội dung') : t('Bản đầy đủ')}
                              {access.links.length > 1 && ' · ' + item.id.slice(0, 6)}
                            </b>
                            <small>
                              {t('Hết hạn lúc {0}', stamp(item.expires, t.language))} ·{' '}
                              {t('Bản {0}', item.revision)}
                            </small>
                            {item.paused ? (
                              <strong>{t('Đang tạm dừng. Hãy xem trước rồi cập nhật.')}</strong>
                            ) : item.old ? (
                              <small>{t('Dự án có thay đổi mới.')}</small>
                            ) : null}
                            {item.id === fresh && !revoke && !item.paused && (
                              <strong role="status">
                                <Check size={15} />
                                {t('Liên kết đã sẵn sàng.')}
                              </strong>
                            )}
                            {revoke?.id === item.id ? (
                              <div>
                                <p>
                                  {t(
                                    'Thu hồi ngay? Người nhận sẽ không mở lại được báo cáo. Bản họ đã sao chép vẫn còn.',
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
                            ) : (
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
                                      {copied === item.id
                                        ? t('Đã sao chép')
                                        : t('Sao chép liên kết')}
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
                                  disabled={
                                    pending || stale || access.links.length > access.capacity
                                  }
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
                            )}
                            {fallback === item.id && item.code && (
                              <input
                                aria-label={t('Sao chép liên kết')}
                                readOnly
                                value={reportURL(item.code)}
                                onFocus={(e) => e.target.select()}
                              />
                            )}
                          </div>
                        ))}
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
                        {access.links.length > access.capacity && (
                          <p className="pg-report-hint">
                            {t(
                              'Các liên kết cũ vẫn dùng được đến khi hết hạn. Thu hồi bớt liên kết để cập nhật báo cáo.',
                            )}
                          </p>
                        )}
                        {!!access.links.length && (
                          <p className="pg-report-hint">
                            {t(
                              'Báo cáo giữ nguyên đến khi bạn cập nhật. Nếu minh chứng bị thay hoặc có người yêu cầu làm rõ, mọi liên kết tạm dừng.',
                            )}
                          </p>
                        )}
                        {!free &&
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
                      </>
                    )}
                  </>
                ) : (
                  <fieldset className="pg-choose-report" disabled={pending}>
                    {editing ? (
                      <strong>
                        {t(editing.scope === 'masked' ? 'Đã ẩn nội dung' : 'Bản đầy đủ')}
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
                    <p>
                      {options.scope === 'full'
                        ? t(
                            'Người xem đọc được tên dự án, mục tiêu, tên và mô tả công việc, quy trình cùng đầu vào, đầu ra. Kiểm tra kỹ các liên kết trong nội dung.',
                          )
                        : t(
                            'Người xem thấy tiến độ, lịch, phân công và xác nhận. Tên dự án, chi tiết công việc và minh chứng được ẩn.',
                          )}
                    </p>
                    {options.scope === 'masked' && !options.names && (
                      <p className="pg-report-note">
                        {t(
                          'Người quen vẫn có thể nhận ra thành viên qua lịch, thứ tự và lượng việc.',
                        )}
                      </p>
                    )}
                    <label className="pg-opt-in">
                      <input
                        type="checkbox"
                        checked={options.names}
                        onChange={() => write({ ...options, names: !options.names })}
                      />
                      <span>
                        {t('Hiện tên thành viên trong dự án')}
                        {options.scope === 'full' && (
                          <small>{t('Tên có trong mô tả hoặc ghi chú vẫn hiện.')}</small>
                        )}
                      </span>
                    </label>
                    {options.scope === 'full' ? (
                      <label className="pg-opt-in">
                        <input
                          type="checkbox"
                          checked={options.proof}
                          onChange={() => write({ ...options, proof: !options.proof })}
                        />
                        <span>
                          {t('Hiện nội dung minh chứng, đường dẫn và nhận xét của đồng đội')}
                        </span>
                      </label>
                    ) : (
                      board.plan.tasks.length > 0 && (
                        <details className="pg-mask-choice">
                          <summary>
                            <span>{t('Chọn tên việc để hiện')}</span>
                            <span>
                              {options.visible.length}/{board.plan.tasks.length}
                            </span>
                            {access.ai && <Sparkles size={15} aria-label={t('Gợi ý bằng AI')} />}
                            <ChevronDown size={16} aria-hidden />
                          </summary>
                          <Titles
                            options={options}
                            write={write}
                            access={access}
                            board={board}
                            account={account}
                            pending={pending}
                            run={run}
                            refresh={refresh}
                          />
                        </details>
                      )
                    )}
                    <label className="field pg-mask-days">
                      <span>{t('Thời hạn liên kết')}</span>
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
                    <p className="pg-report-hint">
                      {t(
                        'Ai có liên kết cũng xem được. Khi liên kết hết hạn hoặc bị thu hồi, bản sao đã lưu vẫn còn.',
                      )}
                    </p>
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
    </BoardDialog>
  )
}
