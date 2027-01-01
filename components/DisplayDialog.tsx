import { temporaryTab } from '@/lib/browser-storage'
import { useId, useState, useRef, useLayoutEffect } from 'react'
import {
  ArrowRight,
  Check,
  Columns3,
  PanelLeft,
  Wrench,
  CircleHelp,
  ChevronRight,
  Copy,
  Sparkles,
  RotateCcw,
  X,
  SlidersHorizontal,
} from 'lucide-react'
import {
  columns,
  levels,
  presetNames,
  presets,
  views,
  switches,
  available,
  mergeDisplay,
  matchingPreset,
  changedFields,
  readDisplay,
  type Display,
  type Preset,
  type DisplayPatch,
} from '@/lib/display'
import { displayRequest } from '@/lib/display-prompt'
import { MCP_ENDPOINT } from '@/lib/public-links'
import type { Message } from '@/lib/i18n'
import { useLanguage } from './Language'
import BoardDialog, { DiscardChanges } from './board/BoardDialog'
import FocusPanel from './board/FocusPanel'
import SettingsRow from './board/SettingsRow'
import { PageTurn } from './board/PageTurn'
import { atAnchor, readingPages } from '@/lib/reading-pages'
import { BackButton } from './Navigation'
import { levelsText, details, displayName, layoutNames, choice, viewName } from './display-text'

function LayoutIcon({ id }: { id: Preset }) {
  const n = id === 'simple' ? 0 : id === 'balanced' ? 1 : 2
  return (
    <svg className="pg-layout-art" aria-hidden="true" viewBox="0 0 108 39" fill="currentColor">
      {n > 0 && <rect x="2" y="2" width="19" height="35" rx="3" opacity=".12" />}
      {n > 0 &&
        [8, 16, 24].map((y, i) => (
          <rect
            key={i}
            x="6"
            y={y}
            width={i === 0 ? 11 : 7}
            height="3"
            rx="1.5"
            opacity={i === 0 ? 0.75 : 0.25}
          />
        ))}
      {[7, 18, 29].map((y, i) => (
        <g key={y}>
          <circle cx={n === 0 ? 6 : 30} cy={y + 1.5} r="2.5" opacity={i === 0 ? 0.9 : 0.35} />
          <rect
            x={n === 0 ? 15 : 38}
            y={y}
            width={(n === 0 ? 68 : n === 1 ? 43 : 29) - i * 5}
            height="3.5"
            rx="1.75"
            opacity={i === 0 ? 0.85 : 0.42}
          />
          {n === 2 && <rect x="72" y={y - 1} width="11" height="5" rx="2.5" opacity=".29" />}
          {n !== 0 && <rect x="89" y={y} width="15" height="3" rx="1.5" opacity=".4" />}
        </g>
      ))}
    </svg>
  )
}
function Switch({
  label,
  checked,
  toggle,
}: {
  label: string
  checked: boolean
  toggle: (value: boolean) => void
}) {
  return (
    <button
      type="button"
      className="pg-display-toggle"
      role="switch"
      aria-checked={checked}
      onClick={() => toggle(!checked)}
    >
      <span>{label}</span>
      <i aria-hidden="true" />
    </button>
  )
}
function Select({
  name,
  value,
  options,
  change,
}: {
  name: string
  value: string
  options: [string, string][]
  change: (v: string) => void
}) {
  return (
    <label className="pg-display-select">
      <span>{name}</span>
      <span>
        <select aria-label={name} value={value} onChange={(e) => change(e.target.value)}>
          {options.map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
      </span>
    </label>
  )
}
function readSuggestion(text: string) {
  if (!text) return undefined
  try {
    return readDisplay(text)
  } catch {
    return null
  }
}
type Step = 'main' | 'ai' | 'paste' | 'review'
type Detail = 'columns' | 'tools' | 'layout' | 'scope' | 'mcp'
import type { Result } from '@/lib/preferences'
export function DisplayDialog({
  initial,
  suggestion,
  revision,
  location,
  sample,
  synced,
  inherited,
  hasOverride,
  previous,
  dismiss,
  save,
}: {
  initial: Display
  suggestion: string
  revision: string
  location?: string
  sample?: boolean
  synced: boolean
  inherited?: Display
  hasOverride: boolean
  previous?: Display
  dismiss: () => void
  save: (settings: Display | null, revision: string) => Promise<Result>
}) {
  const tr = useLanguage()
  const [before] = useState(initial)
  const [part, showPart] = useState<Detail>()
  const [anchor, turn] = useState(0)
  const restoreTarget = useRef<string>('')
  const closePart = () => showPart(undefined)
  const [busy, wait] = useState(false)
  const [reset, follow] = useState(false)
  const [leaving, askToLeave] = useState(false)
  function exit() {
    if (busy) return
    if (diff.length || (reset && hasOverride)) askToLeave(true)
    else dismiss()
  }
  const [base] = useState(revision)
  const [incoming] = useState(() => readSuggestion(suggestion))
  const [draft, update] = useState(() => (incoming ? mergeDisplay(initial, incoming) : initial))
  const [step, page] = useState<Step>(() =>
    incoming ? 'review' : incoming === null ? 'paste' : 'main',
  )
  const [error, showError] = useState<Message | ''>(
    incoming === null
      ? 'Không đọc được đề xuất. Hãy dán trọn liên kết hoặc đoạn JSON do AI gửi.'
      : '',
  )
  const [text, write] = useState('')
  const [wish, ask] = useState('')
  const [manual, show] = useState('')
  const [copied, copy] = useState(false)
  const [priorDraft, remember] = useState<Display | null>(null)
  const preset = matchingPreset(draft)
  const diff = changedFields(before, draft)
  const pages = readingPages(
    diff,
    103,
    (k) =>
      displayName(k, tr).length + choice(before, k, tr).length + choice(draft, k, tr).length + 3,
  )
  const index = atAnchor(pages, anchor)
  const groups = {
    columns: tr('Cột trong danh sách'),
    tools: tr('Cách xem và công cụ'),
    layout: tr('Hàng và thanh bên'),
    scope: tr('Bố cục'),
    mcp: tr('Kết nối MCP'),
  }
  const title =
    step === 'main'
      ? tr('Tùy chỉnh bảng')
      : step === 'ai'
        ? tr('Nhờ AI chỉnh bảng')
        : step === 'paste'
          ? tr('Dán đề xuất từ AI')
          : tr('Đề xuất hiển thị')
  const heading = useRef<HTMLHeadingElement>(null)
  const codeId = useId()
  useLayoutEffect(() => {
    const node = heading.current
    if (!node) return
    const scroller = node.closest('.pg-display-panel')?.querySelector('.pg-display-body')
    if (scroller) scroller.scrollTop = 0
    const trigger =
      restoreTarget.current && scroller?.querySelector<HTMLElement>(restoreTarget.current)
    restoreTarget.current = ''
    if (trigger) trigger.focus()
    else node.focus({ preventScroll: true })
  }, [step])
  function go(next: Step) {
    showError('')
    turn(0)
    page(next)
  }
  function patch(p: DisplayPatch) {
    follow(false)
    update((current) => mergeDisplay(current, p))
    showError('')
  }
  async function apply() {
    if (busy) return
    if (!diff.length && !(reset && hasOverride)) {
      dismiss()
      return
    }
    wait(true)
    const status = await save(reset ? null : draft, base).catch(() => 'failed')
    if (status !== 'ok') {
      wait(false)
      showError(
        status === 'stale'
          ? 'Cài đặt vừa thay đổi. Mở lại để xem bản mới.'
          : status === 'offline' || synced
            ? 'Chưa lưu được lên tài khoản. Kiểm tra kết nối rồi thử lại.'
            : 'Không lưu được cài đặt. Kiểm tra quyền lưu trữ của trình duyệt.',
      )
    }
  }
  function review() {
    const suggestion = readSuggestion(text)
    if (!suggestion)
      return showError('Không đọc được đề xuất. Hãy dán trọn liên kết hoặc đoạn JSON do AI gửi.')
    remember(draft)
    follow(false)
    update(mergeDisplay(draft, suggestion))
    go('review')
  }
  function back() {
    if (busy) return
    if (step === 'ai') {
      restoreTarget.current = '.pg-preset-title .pg-ai-ask'
      go('main')
    } else if (step === 'paste') {
      restoreTarget.current = '.pg-paste-layout'
      go('ai')
    } else if (step === 'review' && priorDraft) {
      update(priorDraft)
      remember(null)
      restoreTarget.current = '.pg-assist-display textarea'
      go('paste')
    } else exit()
  }
  async function copyRequest() {
    const target =
      process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1'
        ? 'web'
        : process.env.NEXT_PUBLIC_PURRGRESS_STATIC === '1'
          ? 'pages'
          : 'local'
    const prompt = displayRequest(
      draft,
      wish.trim() || tr('Ưu tiên việc cần làm trước, ẩn những cột ít dùng.'),
      tr.language,
      target,
      !!location,
    )
    try {
      await navigator.clipboard.writeText(prompt)
      copy(true)
      show('')
    } catch {
      show(prompt)
    }
  }
  return (
    <BoardDialog title={title} onClose={exit} onBack={back}>
      {leaving && <DiscardChanges onKeep={() => askToLeave(false)} onDiscard={dismiss} />}
      <div className="pg-display-panel">
        <header>
          <BackButton
            onBack={back}
            disabled={busy}
            nested={step === 'main' || (step === 'review' && !priorDraft)}
          />
          <SlidersHorizontal size={19} />
          <h2 ref={heading} tabIndex={-1}>
            {title}
          </h2>
          <button
            type="button"
            className="pt-ghost"
            aria-label={tr('Đóng')}
            disabled={busy}
            onClick={exit}
          >
            <X size={18} />
          </button>
        </header>
        <div className="pg-display-body" inert={busy}>
          {(step === 'main' || step === 'review') && (
            <p className="pg-pref-caption">
              {location ? (
                <>
                  <span data-user-content>{location}</span>
                  <span aria-hidden="true"> · </span>
                  <span>
                    {synced
                      ? tr('Chỉ mình tôi')
                      : temporaryTab
                        ? tr('Phiên tạm')
                        : tr('Trình duyệt này')}
                  </span>
                </>
              ) : synced ? (
                tr('Mặc định của tài khoản')
              ) : temporaryTab ? (
                tr('Phiên tạm')
              ) : (
                tr('Mặc định trên trình duyệt này')
              )}
            </p>
          )}
          {step === 'main' ? (
            <>
              <div className="pg-preset-title">
                <h3>
                  {tr('Bố cục')}
                  {!preset && <small> · {tr('Tùy chỉnh')}</small>}
                  <button
                    className="pg-layout-help"
                    type="button"
                    aria-label={tr('Chi tiết')}
                    onClick={() => showPart('scope')}
                  >
                    <CircleHelp size={16} />
                  </button>
                </h3>
                <button
                  className="pt-link pg-ai-ask"
                  type="button"
                  onClick={() => {
                    copy(false)
                    show('')
                    go('ai')
                  }}
                >
                  <Sparkles size={16} />
                  AI
                </button>
              </div>
              <div className="pg-presets" role="group" aria-label={tr('Bố cục')}>
                {presetNames.map((id) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={id === preset}
                    onClick={() => patch(presets[id])}
                  >
                    <LayoutIcon id={id} />
                    <span>{tr(layoutNames[id])}</span>
                    {id === preset && <Check size={14} aria-hidden="true" />}
                  </button>
                ))}
              </div>
              <Select
                name={tr('Mở bằng')}
                value={draft.start}
                change={(start) => patch({ start: start as Display['start'] })}
                options={(['auto', ...views.filter((v) => available(draft, v))] as const).map(
                  (v) => [v, viewName(v, tr)],
                )}
              />
              <div className="pg-layout-rows">
                <SettingsRow
                  label={groups.layout}
                  icon={PanelLeft}
                  action={() => showPart('layout')}
                />
                <SettingsRow
                  label={groups.columns}
                  icon={Columns3}
                  action={() => showPart('columns')}
                />
                <SettingsRow
                  label={groups.tools}
                  icon={Wrench}
                  action={() => showPart('tools')}
                  value={switches.filter((k) => draft[k]).length + '/' + switches.length}
                />
              </div>
              {reset && (
                <p role="status" className="pg-display-hint">
                  {tr('Bảng sẽ dùng lại bố cục mặc định của bạn.')}
                </p>
              )}
            </>
          ) : step === 'review' ? (
            <>
              {diff.length ? (
                <>
                  <ul className="pg-display-diff">
                    {pages[index].rows.map((k) => (
                      <li key={k}>
                        <strong>{displayName(k, tr)}</strong>
                        <span>
                          {choice(before, k, tr)}
                          <ArrowRight size={14} />
                          <strong>{choice(draft, k, tr)}</strong>
                        </span>
                      </li>
                    ))}
                  </ul>
                  <PageTurn index={index} pages={pages} total={diff.length} move={turn} />
                </>
              ) : (
                <p>{tr('Chưa có thay đổi nào.')}</p>
              )}
              <button type="button" className="pt-link" onClick={() => go('main')}>
                {tr('Chỉnh tiếp')}
                <ChevronRight size={16} />
              </button>
            </>
          ) : step === 'paste' ? (
            <div className="pg-assist-display">
              <label className="field" htmlFor={codeId}>
                <span className="sr-only">{tr('Dán đề xuất từ AI')}</span>
                <textarea
                  id={codeId}
                  rows={4}
                  spellCheck={false}
                  maxLength={4097}
                  placeholder={tr('Dán liên kết hoặc JSON')}
                  value={text}
                  onChange={(e) => {
                    write(e.target.value)
                    showError('')
                  }}
                />
              </label>
            </div>
          ) : (
            <div className="pg-assist-display">
              <label className="field">
                {tr('Bạn muốn thấy gì trên bảng?')}
                <textarea
                  value={wish}
                  maxLength={500}
                  rows={3}
                  placeholder={tr('Mình muốn xem hạn trước.')}
                  onChange={(e) => {
                    ask(e.target.value)
                    copy(false)
                    show('')
                  }}
                />
              </label>
              <p>
                {tr('Dán vào AI của bạn. AI nhận lời nhắn và bố cục, lưu theo chính sách của họ.')}
              </p>
              <div className="pg-layout-copy">
                <button type="button" className="pt-quiet" onClick={copyRequest}>
                  {copied ? <Check size={16} /> : <Copy size={16} />}
                  {copied ? tr('Đã sao chép') : tr('Sao chép yêu cầu')}
                </button>
                <button type="button" className="pt-link" onClick={() => showPart('mcp')}>
                  MCP <ChevronRight size={16} />
                </button>
              </div>
              {manual && (
                <textarea
                  aria-label={tr('Sao chép yêu cầu')}
                  rows={4}
                  readOnly
                  data-reading
                  onFocus={(e) => e.target.select()}
                  value={manual}
                />
              )}
              <button
                type="button"
                className="primary-action pg-paste-layout"
                onClick={() => go('paste')}
              >
                {tr('Dán đề xuất từ AI')} <ChevronRight size={16} />
              </button>
            </div>
          )}
        </div>
        {error && step === 'paste' && (
          <div className="pg-display-error" role="alert">
            {tr(error)}
          </div>
        )}
        {part && (
          <FocusPanel back={closePart} title={groups[part]} close={closePart}>
            <div className="pg-display-panel pc-sheet-inset pg-layout-detail">
              {part === 'scope' && (
                <>
                  {presetNames.map((id) => (
                    <p key={id} data-reading>
                      <b>{tr(layoutNames[id])}</b> {tr(details[id])}
                    </p>
                  ))}
                  <p className="pg-display-hint pg-display-scope">
                    {sample
                      ? tr('Cứ sửa thử. Tải lại trang để khôi phục bảng mẫu.')
                      : temporaryTab
                        ? tr('Tải lại hoặc đóng tab sẽ xóa các bản chỉ lưu ở đây.')
                        : location
                          ? synced
                            ? tr('Chỉ bạn thấy thay đổi này, kể cả khi mở dự án trên máy khác.')
                            : tr('Dự án và cách bạn xem bảng chỉ lưu trong trình duyệt này.')
                          : synced
                            ? tr(
                                'Các thiết bị đã đăng nhập dùng chung mặc định này. Dự án nào đã chỉnh riêng vẫn giữ lựa chọn đó.',
                              )
                            : tr('Áp dụng cho các dự án trên trình duyệt này.')}
                  </p>
                </>
              )}
              {part === 'mcp' && (
                <label className="field">
                  {tr('Thêm máy chủ này vào ứng dụng AI rồi dán yêu cầu.')}
                  <input readOnly value={MCP_ENDPOINT} onFocus={(e) => e.target.select()} />
                </label>
              )}
              {part === 'layout' && (
                <>
                  {' '}
                  <Switch
                    label={tr('Hàng gọn')}
                    checked={draft.density === 'compact'}
                    toggle={(on) => patch({ density: on ? 'compact' : 'regular' })}
                  />
                  <Switch
                    label={tr('Thu gọn thanh bên')}
                    checked={draft.compactSidebar}
                    toggle={(compactSidebar) => patch({ compactSidebar })}
                  />
                </>
              )}
              {part === 'columns' && (
                <>
                  {' '}
                  {columns.map((field) => (
                    <Select
                      key={field}
                      name={displayName(field, tr)}
                      value={draft[field]}
                      options={levels.map((v) => [v, tr(levelsText[v])])}
                      change={(v) => patch({ [field]: v })}
                    />
                  ))}
                </>
              )}
              {part === 'tools' && (
                <>
                  {' '}
                  {switches.map((field) => (
                    <Switch
                      key={field}
                      checked={draft[field]}
                      label={displayName(field, tr)}
                      toggle={(on) => patch({ [field]: on })}
                    />
                  ))}
                </>
              )}
              {part !== 'scope' && part !== 'mcp' && (
                <button type="button" className="pt-quiet" onClick={closePart}>
                  <Check size={16} />
                  {tr('Xong')}
                </button>
              )}
            </div>
          </FocusPanel>
        )}
        {error && step !== 'paste' && (
          <FocusPanel close={() => showError('')} title={title} back={() => showError('')}>
            <p role="alert">{tr(error)}</p>
          </FocusPanel>
        )}
        {step !== 'ai' && (
          <footer>
            {step === 'main' ? (
              <div>
                <button
                  className="pt-link"
                  type="button"
                  title={inherited ? tr('Dùng bố cục mặc định của tôi') : tr('Khôi phục mặc định')}
                  aria-label={
                    inherited ? tr('Dùng bố cục mặc định của tôi') : tr('Khôi phục mặc định')
                  }
                  disabled={busy}
                  onClick={() => {
                    if (inherited) {
                      update(inherited)
                      follow(true)
                      showError('')
                    } else patch(presets.balanced)
                  }}
                >
                  <RotateCcw size={14} />
                  <span>{inherited ? tr('Dùng mặc định') : tr('Khôi phục mặc định')}</span>
                </button>
                {previous && (
                  <button
                    className="pt-link"
                    type="button"
                    disabled={busy}
                    onClick={() => patch(previous)}
                  >
                    {tr('Hoàn tác')}
                  </button>
                )}
              </div>
            ) : null}
            {(step === 'main' || (step === 'review' && !priorDraft)) && (
              <button className="pt-quiet" type="button" onClick={back} disabled={busy}>
                {tr('Hủy')}
              </button>
            )}
            <button
              className="primary-action"
              type="button"
              onClick={step === 'paste' ? review : apply}
              disabled={
                busy || (step === 'paste' ? !text.trim() : step === 'review' && !diff.length)
              }
            >
              {busy ? tr('Đang lưu…') : step === 'paste' ? tr('Xem trước') : tr('Áp dụng')}
            </button>
          </footer>
        )}
      </div>
    </BoardDialog>
  )
}
