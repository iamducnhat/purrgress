import { temporaryTab } from '@/lib/browser-storage'
import { useId, useState, useRef, useLayoutEffect } from 'react'
import {
  ArrowRight,
  Check,
  ChevronDown,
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
type Step = 'main' | 'ai' | 'review'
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
    incoming ? 'review' : incoming === null ? 'ai' : 'main',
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
  const title =
    step === 'main'
      ? tr('Tùy chỉnh bảng')
      : step === 'ai'
        ? tr('Nhờ AI chỉnh bảng')
        : tr('Đề xuất hiển thị')
  const heading = useRef<HTMLHeadingElement>(null)
  const codeId = useId()
  useLayoutEffect(() => {
    const node = heading.current
    if (!node) return
    const scroller = node.closest('.pg-display-panel')?.querySelector('.pg-display-body')
    if (scroller) scroller.scrollTop = 0
    node.focus({ preventScroll: true })
  }, [step])
  function go(next: Step) {
    showError('')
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
    if (step === 'ai') go('main')
    else if (step === 'review' && priorDraft) {
      update(priorDraft)
      remember(null)
      go('ai')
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
          <BackButton onBack={back} disabled={busy}
            nested={step === 'main' || (step === 'review' && !priorDraft)} />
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
          {step !== 'ai' && (
            <p className="pg-pref-caption">
              {location
                ? tr('Dự án · {0}', location)
                : synced
                  ? tr('Mặc định của tài khoản')
                  : temporaryTab ? tr('Phiên tạm') : tr('Mặc định trên trình duyệt này')}
            </p>
          )}
          {step === 'main' ? (
            <>
              <div className="pg-preset-title">
                <h3>
                  {tr('Bố cục')}
                  {!preset && <small> · {tr('Tùy chỉnh')}</small>}
                </h3>
                <button
                  className="pt-link"
                  type="button"
                  onClick={() => {
                    copy(false)
                    show('')
                    go('ai')
                  }}
                >
                  <Sparkles size={15} />
                  {tr('Nhờ AI gợi ý')}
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
              <p className="pg-display-hint" aria-live="polite">
                {preset ? tr(details[preset]) : tr('Chọn phần bạn muốn thấy trên bảng dự án.')}
              </p>
              <Select
                name={tr('Mở dự án bằng')}
                value={draft.start}
                change={(start) => patch({ start: start as Display['start'] })}
                options={(['auto', ...views.filter((v) => available(draft, v))] as const).map(
                  (v) => [v, viewName(v, tr)],
                )}
              />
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
              <details className="pg-settings-section" open>
                <summary>
                  {tr('Cột trong danh sách')}
                  <ChevronDown size={16} />
                </summary>
                <div>
                  {columns.map((field) => (
                    <Select
                      key={field}
                      name={displayName(field, tr)}
                      value={draft[field]}
                      options={levels.map((v) => [v, tr(levelsText[v])])}
                      change={(v) => patch({ [field]: v })}
                    />
                  ))}
                </div>
              </details>
              <details className="pg-settings-section">
                <summary>
                  {tr('Cách xem và công cụ')}
                  <small>
                    {switches.filter((k) => draft[k]).length}/{switches.length}
                  </small>
                  <ChevronDown size={16} />
                </summary>
                <div>
                  {switches.map((field) => (
                    <Switch
                      key={field}
                      checked={draft[field]}
                      label={displayName(field, tr)}
                      toggle={(on) => patch({ [field]: on })}
                    />
                  ))}
                </div>
              </details>
            </>
          ) : step === 'review' ? (
            <>
              {diff.length ? (
                <ul className="pg-display-diff">
                  {diff.map((k) => (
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
              ) : (
                <p>{tr('Chưa có thay đổi nào.')}</p>
              )}
              <button type="button" className="pt-link" onClick={() => go('main')}>
                {tr('Chỉnh tiếp')}
                <ChevronRight size={15} />
              </button>
            </>
          ) : (
            <div className="pg-assist-display">
              <label className="field">
                {tr('Bạn muốn thấy gì trên bảng?')}
                <textarea
                  value={wish}
                  maxLength={500}
                  rows={3}
                  placeholder={tr(
                    'Ví dụ, mình làm bài nhóm trên điện thoại. Mình muốn biết việc nào cần làm trước và ai phụ trách.',
                  )}
                  onChange={(e) => {
                    ask(e.target.value)
                    copy(false)
                    show('')
                  }}
                />
              </label>
              <p>
                {tr(
                  'Dán yêu cầu vào ứng dụng AI bạn dùng. Yêu cầu chỉ gồm lời bạn viết và cài đặt hiển thị hiện tại.',
                )}{' '}{tr('Ứng dụng AI nhận phần bạn dán và lưu theo chính sách riêng.')}
              </p>
              <button type="button" className="pt-quiet" onClick={copyRequest}>
                {copied ? <Check size={16} /> : <Copy size={16} />}
                {copied ? tr('Đã sao chép') : tr('Sao chép yêu cầu')}
              </button>
              {manual && (
                <label className="field">
                  {tr('Sao chép yêu cầu')}
                  <textarea rows={4} readOnly onFocus={(e) => e.target.select()} value={manual} />
                </label>
              )}
              <details>
                <summary>
                  {tr('Kết nối MCP')}
                  <ChevronDown size={15} />
                </summary>
                <label className="field">
                  <span>
                    {tr(
                      'Thêm địa chỉ này vào mục máy chủ MCP của ứng dụng AI. Sau đó gửi yêu cầu đã sao chép vào cuộc trò chuyện.',
                    )}
                  </span>
                  <input readOnly value={MCP_ENDPOINT} onFocus={(e) => e.target.select()} />
                </label>
              </details>
              <label className="field" htmlFor={codeId}>
                {tr('Dán đề xuất từ AI')}
                <textarea
                  id={codeId}
                  rows={2}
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
              <p>
                {location
                  ? tr('Dán kết quả vào đây để áp dụng riêng cho dự án này.')
                  : tr(
                      'Mở liên kết AI trả về để xem trước. Nếu AI gửi JSON, bạn có thể dán vào đây.',
                    )}
              </p>
            </div>
          )}
          {step !== 'ai' && (
            <p className="pg-display-hint pg-display-scope">
              {sample
                ? tr('Cứ sửa thử. Tải lại trang để khôi phục bảng mẫu.')
                : location
                  ? reset
                    ? tr('Bảng sẽ dùng lại bố cục mặc định của bạn.')
                    : synced
                      ? tr('Chỉ bạn thấy thay đổi này, kể cả khi mở dự án trên máy khác.')
                      : temporaryTab ? tr('Tải lại hoặc đóng tab sẽ xóa các bản chỉ lưu ở đây.')
                      : tr('Dự án và cách bạn xem bảng chỉ lưu trong trình duyệt này.')
                  : synced
                    ? tr(
                        'Các thiết bị đã đăng nhập dùng chung mặc định này. Dự án nào đã chỉnh riêng vẫn giữ lựa chọn đó.',
                      )
                    : temporaryTab ? tr('Tải lại hoặc đóng tab sẽ xóa các bản chỉ lưu ở đây.') : tr('Áp dụng cho các dự án trên trình duyệt này.')}
            </p>
          )}
        </div>
        {error && (
          <div className="pg-display-error" role="alert">
            {tr(error)}
          </div>
        )}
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
            onClick={step === 'ai' ? review : apply}
            disabled={busy || (step === 'ai' ? !text.trim() : step === 'review' && !diff.length)}
          >
            {busy ? tr('Đang lưu…') : step === 'ai' ? tr('Xem trước') : tr('Áp dụng')}
          </button>
        </footer>
      </div>
    </BoardDialog>
  )
}
