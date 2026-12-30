import { tabHref } from '@/lib/browser-storage'
import { eligibleText } from '@/lib/action-suggestions'
import { measure } from '@/lib/hosted/usage'
import { PolicyLinks } from '@/components/Policy'
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Check,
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
        if (process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1' && (result.clear.length || result.skipped < selection.length)) measure('report_action', 'ai_checked')
        // Only the exact set the owner consented to may be suggested.
        const clear = selection.filter((i) => eligibleText(board.plan.tasks[i]?.title) && result.clear.includes(i))
        suggest({ ...result, clear })
      } finally {
        agree(false)
        await refresh()
      }
    })
  return (
    <section className="pg-mask-editor">
      <div className="pg-log-head">
        <h3>
          {t('Tên việc được hiện')} · {options.visible.length}/{board.plan.tasks.length}
        </h3>
        {access.ai && (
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
        )}
      </div>
      <p>{t('Ban đầu mọi tên đều ẩn. Chỉ đánh dấu tên bạn muốn người xem đọc được.')}</p>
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
                  disabled={!eligibleText(title) || (!selection.includes(i) && selection.length >= limit)}
                  checked={selection.includes(i)}
                  onChange={() => {
                    select(replace(selection, i))
                    reset()
                  }}
                  aria-label={(eligibleText(title) ? t('Gửi tên này cho AI') : t('Không gửi cho AI')) + ' · ' + title}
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
            {t('Thời gian lưu do dịch vụ nhận dữ liệu quy định.')} {' '}
            <a className="pt-link" href="https://www.nace.ai/policies/privacy-policy" rel="noopener noreferrer" target="_blank">{t('Quyền riêng tư')}</a>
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
    write({ ...options, scope, names: scope === 'full', proof: false, visible: [] })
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
    check('')
    manual('')
  }
  const prepare = () =>
    run(async () => {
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
        measure('report_action', editing ? 'refreshed' : preview.options.scope === 'masked' ? 'publish_masked' : 'publish_full')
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
  return (
    <BoardDialog sheet title={title} onClose={leave}>
      <SheetHeader
        name={preview ? t('Xem trước') : title}
        back={preview || opened || revoke ? leave : undefined}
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
            <div className="pg-log-head">
              <b>{t('Đây là nội dung người nhận sẽ thấy.')}</b>
            </div>
            {!preview.report.receipts.length && (
              <p className="pg-report-hint">
                {t(
                  'Muốn có xác nhận trong báo cáo? Khi cập nhật một việc, hãy thêm minh chứng và nhờ một đồng đội kiểm tra. Sau đó, mở lại bản xem trước.',
                )}
              </p>
            )}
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
              {!opened && (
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
            {access && (
              <>
                {stale && (
                  <p className="form-error">
                    {t('Dự án hoặc minh chứng vừa thay đổi. Mở lại dự án và xem trước bản mới.')}
                  </p>
                )}
                {!opened ? (
                  <>
                    <p>
                      {t(
                        'Giảng viên mở thẳng trang tổng quan, xem được từng việc và người xác nhận. Họ không cần đăng nhập và không sửa được dự án.',
                      )}
                    </p>
                    <p className="pg-report-hint">
                      {t(
                        'Báo cáo giữ nguyên đến khi bạn cập nhật. Nếu minh chứng bị thay hoặc có người yêu cầu làm rõ, mọi liên kết tạm dừng.',
                      )}
                    </p>
                    {access.masked && (
                      <p className="pg-report-hint" role="status">
                        {t('Mặc định, tên người và tên công việc đều được ẩn. Bạn có thể chọn hiện từng tên công việc trước khi chia sẻ.')}
                      </p>
                    )}
                    {free && (
                      <button
                        type="button"
                        className="primary-action"
                        disabled={pending || stale}
                        onClick={() => start()}
                      >
                        <Link2 size={16} />
                        {t('Tạo liên kết')}
                      </button>
                    )}
                    {!free && (
                      <p>
                        {t(
                          access.links.length > access.capacity
                            ? 'Các liên kết cũ vẫn dùng được đến khi hết hạn. Thu hồi bớt liên kết để cập nhật báo cáo.'
                            : 'Bạn đã dùng hết số liên kết. Hãy cập nhật hoặc thu hồi một liên kết cũ.',
                        )}
                      </p>
                    )}
                    {!free && access.capacity === 1 && process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1' && (
                      <a className="pt-link" href={tabHref('/pricing')} target="_blank" rel="noreferrer"
                        onClick={() => { if (process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1') measure('billing_action', 'from_report') }}>
                        {t('So sánh các gói')} <ExternalLink size={14} />
                      </a>
                    )}
                    <section className="pg-report-links">
                      <h3>
                        {t('Liên kết đang dùng')} · {access.links.length}/{access.capacity}
                      </h3>
                      {access.links.map((item) => (
                        <div className="pg-share-item" key={item.id}>
                          <b>
                            {item.scope === 'masked' ? t('Đã ẩn nội dung') : t('Bản đầy đủ')} ·{' '}
                            {item.id.slice(0, 6)}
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
                          {item.id === fresh && (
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
                                      if (process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1') measure('report_action', 'revoked')
                                      remove(undefined)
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
                  </>
                ) : (
                  <fieldset className="pg-choose-report" disabled={pending}>
                    {!editing && (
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
                            'Báo cáo giữ tiến độ, lịch, phân công, các bước và xác nhận. Tên dự án, nội dung chi tiết và minh chứng được ẩn.',
                          )}
                    </p>
                    {options.scope === 'masked' && !options.names && (
                      <p className="pg-report-note">{t('Dù ẩn tên, người quen vẫn có thể nhận ra từng thành viên qua ngày, khối lượng và thứ tự làm việc.')}</p>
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
                    )}
                    <label className="field">
                      <span>{t('Thời hạn liên kết')}</span>
                      <select
                        value={options.days}
                        onChange={(e) => write({ ...options, days: Number(e.target.value) })}
                      >
                        {[1, 7, 30, 90].map((day) => (
                          <option key={day} value={day}>
                            {t('Hiệu lực {0} ngày.', day)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <p>{t('Ai có liên kết đều xem được và có thể chuyển tiếp.')} {t('Hết hạn hoặc thu hồi sẽ chặn lượt xem mới. Bản người xem đã sao chép vẫn còn.')}</p>
                    <button
                      type="button"
                      className="primary-action"
                      disabled={stale}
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
