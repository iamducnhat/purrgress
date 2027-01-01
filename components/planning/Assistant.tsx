import { useState } from 'react'
import FocusPanel, { leavePanel } from '../board/FocusPanel'
import {
  Bot,
  ChevronRight,
  ChevronDown,
  Clipboard,
  Link2,
  Download,
  Check,
  Upload,
} from 'lucide-react'
import { useLanguage } from '../Language'
import { changePrompt, templatePrompt, mcpEndpoint } from '@/lib/assistant-guide'
import { downloadDoc } from '../templates/Common'
import type { Selection } from '@/lib/changes'
import type { Template } from '@/lib/templates'
import { fetchItem } from '@/lib/hosted/review'
import { parseChanges, readProposal, type Proposal } from '@/lib/changes'

function Copy({ text, title }: { text: string; title: string }) {
  const t = useLanguage()
  const [copied, set] = useState('')
  const [manual, show] = useState(false)
  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      set(text)
      show(false)
    } catch {
      show(true)
    }
  }
  return (
    <>
      <button type="button" className="pt-ghost" disabled={!text} onClick={copy}>
        {copied === text && text ? (
          <>
            <Check size={15} />
            {t('Đã sao chép')}
          </>
        ) : (
          <>
            <Clipboard size={15} />
            {title}
          </>
        )}
      </button>
      {manual && (
        <textarea
          rows={4}
          value={text}
          aria-label={title}
          readOnly
          onFocus={(e) => e.target.select()}
        />
      )}
    </>
  )
}
export function Connection() {
  const t = useLanguage()
  const [opened, show] = useState(false)
  const close = () => show(false)
  return (
    <>
      <button
        className="pt-link pa-how"
        type="button"
        aria-haspopup="dialog"
        onClick={() => show(true)}
      >
        {t('Cài MCP')} <ChevronRight size={15} />
      </button>
      {opened && (
        <FocusPanel title={t('Cài MCP')} back={close} close={close}>
          <div className="pa-connect pc-sheet-inset">
            <p>{t('Thêm địa chỉ máy chủ này vào phần MCP trong ứng dụng AI.')}</p>
            <code>{mcpEndpoint}</code>
            <Copy title={t('Sao chép địa chỉ')} text={mcpEndpoint} />
          </div>
        </FocusPanel>
      )}
    </>
  )
}
export function TemplateAgent({ doc, importDoc }: { doc?: Template; importDoc?: () => void }) {
  const t = useLanguage()
  const [opened, show] = useState(false)
  const [goal, type] = useState('')
  const [include, share] = useState(false)
  const close = () => {
    show(false)
    share(false)
  }
  const prompt =
    opened && goal.trim()
      ? templatePrompt(t.language, goal.trim(), doc && include ? JSON.stringify(doc) : undefined)
      : ''
  return (
    <>
      <button
        type="button"
        className="pt-link pa-make"
        aria-haspopup="dialog"
        onClick={() => show(true)}
      >
        <Bot size={17} />
        <span>{t('Tạo mẫu với AI')}</span>
        <ChevronRight size={16} />
      </button>
      {opened && (
        <FocusPanel title={t('Lời nhắn cho AI')} back={close} close={close}>
          <div className="hub hub-sheet-body pa-template">
            <label className="field">
              <span>{t('Mục tiêu')}</span>
              <textarea
                rows={3}
                maxLength={2000}
                value={goal}
                placeholder={t('Tập podcast đầu tiên')}
                onChange={(e) => type(e.target.value)}
              />
            </label>
            {doc && (
              <label className="pa-check">
                <input
                  type="checkbox"
                  checked={include}
                  onChange={(e) => share(e.target.checked)}
                />
                {t('Kèm mẫu và giá trị mặc định')}
              </label>
            )}
            <p>{t('AI lưu nội dung bạn dán theo chính sách của họ.')}</p>
            <div className="wf-actions">
              <Copy title={t('Chép yêu cầu')} text={prompt} />
              {importDoc && (
                <button
                  className="pt-quiet"
                  type="button"
                  onClick={() => leavePanel(close, importDoc)}
                >
                  {t('Nhập JSON')}
                </button>
              )}
            </div>
            <Connection />
          </div>
        </FocusPanel>
      )}
    </>
  )
}

export function BoardAgent({
  context,
  names,
  toggle,
  offer,
}: {
  context?: Selection
  names: boolean
  toggle: (value: boolean) => void
  offer: (patch: Proposal) => void
}) {
  const t = useLanguage()
  const [goal, type] = useState('')
  const [key, set] = useState<{ stamp: string; value: string; expiry: string }>()
  const [input, paste] = useState('')
  const [issue, warn] = useState('')
  const [busy, wait] = useState(false)
  const stamp = context ? JSON.stringify([context.base, context.scope, names]) : ''
  const ticket = stamp && stamp === key?.stamp ? key : null
  const json = context ? JSON.stringify(context) : ''
  async function issueKey() {
    if (process.env.NEXT_PUBLIC_PURRGRESS_HOSTED !== '1' || !context || busy) return
    wait(true)
    warn('')
    try {
      const reply = await fetch('/api/selection', {
        method: 'POST',
        credentials: 'omit',
        redirect: 'error',
        referrerPolicy: 'no-referrer',
        headers: { 'Content-Type': 'application/json' },
        body: json,
        signal: AbortSignal.timeout(18000),
      })
      if (!reply.ok) throw Error()
      const data = await reply.json()
      if (!/^[a-zA-Z0-9_-]{43}$/.test(data?.ticket)) throw Error()
      set({
        stamp,
        value: data.ticket,
        expiry: new Date(data.expiresAt).toLocaleTimeString(t.language, {
          hour: 'numeric',
          minute: '2-digit',
        }),
      })
    } catch {
      warn(t('Chưa tạo được mã. Bạn vẫn có thể sao chép yêu cầu kèm dữ liệu.'))
    } finally {
      wait(false)
    }
  }
  async function read() {
    if (!input.trim() || busy) return
    wait(true)
    warn('')
    try {
      if (process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1' && /^https?:/.test(input.trim())) {
        const url = new URL(input.trim())
        const id = /^#changes=([a-zA-Z0-9_-]{43})$/.exec(url.hash)?.[1]
        if (!id || url.origin !== location.origin) throw Error('url')
        offer(readProposal(await fetchItem('changes', id, AbortSignal.timeout(15000))))
      } else offer(parseChanges(input))
    } catch {
      warn(t('Kiểm tra liên kết hoặc JSON. Dùng đề xuất chỉnh việc, không dán cả dự án.'))
    } finally {
      wait(false)
    }
  }
  return (
    <div className="pa-stack">
      <label className="field">
        <span>{t('Bạn muốn đổi gì?')}</span>
        <textarea
          value={goal}
          maxLength={2000}
          onChange={(e) => type(e.target.value)}
          rows={3}
          placeholder={t('Ví dụ, lùi ngày in hai hôm và giữ ngày phát hành.')}
        />
      </label>
      <p>
        {t(
          'AI nhận nội dung việc đã chọn, tên kỳ, mục tiêu, mã tham chiếu và lịch phân công. Các việc khác được thay tên và lược bỏ ghi chú.',
        )}{' '}
        {t('Ứng dụng AI nhận phần bạn dán và lưu theo chính sách riêng.')}
      </p>
      <label className="pa-check">
        <input checked={names} type="checkbox" onChange={(e) => toggle(e.target.checked)} />
        {t('Kèm tên và vai trò thành viên')}
      </label>
      {context && (
        <details className="pa-connect">
          <summary>
            {t('Xem dữ liệu sẽ gửi')} <ChevronDown size={16} />
          </summary>
          <pre>{JSON.stringify(context, null, 2)}</pre>
        </details>
      )}
      <div className="wf-actions">
        <Copy
          title={t('Chép yêu cầu kèm dữ liệu')}
          text={context && goal.trim() ? changePrompt(t.language, goal.trim(), json) : ''}
        />
        {context && (
          <button
            type="button"
            className="pt-quiet"
            onClick={() => downloadDoc(context, 'purrgress-selection.json')}
          >
            <Download size={14} />
            JSON
          </button>
        )}
      </div>
      {process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1' && (
        <div className="pa-help">
          <strong>{t('Gửi bằng mã MCP')}</strong>
          <p>
            {t(
              'Purrgress lưu bản đã chọn dưới dạng mã hóa trong 2 giờ. Ai có mã đều đọc được bản này. Hết hạn mã không xóa bản AI đã nhận.',
            )}
          </p>
          {ticket ? (
            <>
              <Copy
                title={t('Chép yêu cầu kèm mã')}
                text={goal.trim() ? changePrompt(t.language, goal.trim(), ticket.value, true) : ''}
              />
              <small>{t('Hết hạn lúc {0}', ticket.expiry)}</small>
            </>
          ) : (
            <button
              className="pt-quiet"
              type="button"
              disabled={!context || !goal.trim() || busy}
              onClick={issueKey}
            >
              <Link2 size={15} />
              {t('Tạo mã 2 giờ')}
            </button>
          )}
        </div>
      )}
      <Connection />
      <div className="pa-line" />
      <label className="field">
        <span>{t('Dán liên kết hoặc JSON do AI trả về')}</span>
        <textarea
          value={input}
          rows={3}
          maxLength={550000}
          spellCheck={false}
          onChange={(e) => paste(e.target.value)}
        />
      </label>
      <label className="pa-drop">
        <Upload size={15} />
        {t('Nhập JSON')}
        <small>512 KB</small>
        <input
          aria-label={t('Nhập JSON')}
          type="file"
          accept="application/json,.json"
          onChange={async (e) => {
            const file = e.target.files?.[0]
            e.currentTarget.value = ''
            if (!file) return
            if (file.size <= 524288)
              try {
                paste(await file.text())
                warn('')
                return
              } catch {}
            warn(t('Chọn tệp JSON tối đa 512 KB.'))
          }}
        />
      </label>
      {issue && <div role="alert">{issue}</div>}
      <button
        type="button"
        className="primary-action"
        disabled={!input.trim() || busy}
        onClick={read}
      >
        {t('Xem thay đổi')}
      </button>
    </div>
  )
}
