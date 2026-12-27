'use client'

import { useLanguage } from '@/components/Language'
import { ChevronDown, Copy, Download } from 'lucide-react'
import { measure } from '@/lib/hosted/usage'
import { useState } from 'react'
import type { PlanIssue } from '@/lib/types'

export function download(data: unknown, filename: string) {
  const isText = typeof data === 'string'
  const blob = new Blob([isText ? data : JSON.stringify(data, null, 2)], {
    type: filename.endsWith('.ics') ? 'text/calendar;charset=utf-8' : isText ? 'text/plain;charset=utf-8' : 'application/json',
  })
  const link = document.createElement('a')
  link.download = filename
  link.href = URL.createObjectURL(blob)
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(link.href), 1500)
}

export function CopyPrompt({
  text,
  title,
  filename = 'purrgress-prompt.txt',
}: {
  text: string
  title?: string
  filename?: string
}) {
  const tr = useLanguage()
  const [notice, setNotice] = useState('')
  return (
    <div className="prompt-options">
      <div className="tool-line">
        <button
          type="button"
          className="pt-quiet"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(text)
              if (process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1')
                measure('tool_used', filename === 'purrgress-fix.txt' ? 'repair_copy' : 'prompt_copy')
              setNotice('Đã sao chép. Dán nội dung vào cuộc trò chuyện với AI của bạn.')
            } catch {
              setNotice(
                'Trình duyệt chưa cho phép sao chép. Hãy tải tệp hướng dẫn hoặc chọn văn bản bên dưới.',
              )
            }
          }}
        >
          <Copy size={15} />
          {title ?? tr('Chép hướng dẫn cho AI')}
        </button>
        <button type="button" className="pt-link" onClick={() => download(text, filename)}>
          <Download size={15} /> {tr('Tải .txt')}
        </button>
      </div>
      {notice && (
        <p role="status" className="microcopy">
          {tr.message(notice)}
        </p>
      )}
      <details className="prompt-view">
        <summary>
          {tr('Xem nội dung trước khi chia sẻ')} <ChevronDown size={16} />
        </summary>
        <textarea
          aria-label={tr('Nội dung gửi cho AI')}
          readOnly
          value={text}
          rows={9}
          onFocus={(e) => e.target.select()}
        />
      </details>
    </div>
  )
}

export function IssueList({ issues }: { issues: PlanIssue[] }) {
  const tr = useLanguage()
  if (!issues.length) return null
  const errors = issues.filter((i) => i.severity === 'error')
  const items = errors.length ? errors : issues
  return (
    <div
      role={errors.length ? 'alert' : 'status'}
      className={errors.length ? 'form-error issues' : 'issues gentle'}
    >
      <strong>
        {errors.length
          ? tr('Cần sửa {0} lỗi trước khi tiếp tục', errors.length)
          : tr('Kiểm tra lại lịch')}
      </strong>
      <ul>
        {items.slice(0, 10).map((item, index) => (
          <li key={index}>
            {item.path && <code>{item.path}</code>} {tr.issue(item.message)}
          </li>
        ))}
      </ul>
      {items.length > 10 && (
        <p>{tr('Còn {0} mục. Hãy sửa những mục trên rồi kiểm tra lại.', items.length - 10)}</p>
      )}
    </div>
  )
}
