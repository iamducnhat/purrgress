'use client'
import { useLanguage } from '@/components/Language'
import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { validateProjectPlan } from '@/lib/plan-validation'

async function call(data: { ticket: string } | { setup: true }, signal?: AbortSignal) {
  const response = await fetch('/api/proposals', {
    method: 'POST',
    signal,
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json', 'X-Tracker-Action': 'draft' },
    body: JSON.stringify(data),
  })
  if (!response.ok) throw new Error('unavailable')
  return response.json()
}

export async function fetchProposal(ticket: string, signal: AbortSignal) {
  const result = await call({ ticket }, signal)
  const { plan } = validateProjectPlan(result.plan)
  if (!plan) throw new Error('unavailable')
  return plan
}

export function ConnectAgent() {
  const tr = useLanguage()
  const [config, setConfig] = useState('')
  const [message, setMessage] = useState('')
  async function open() {
    if (config) return
    try {
      const data = await call({ setup: true })
      setConfig(JSON.stringify(data, null, 2))
      setMessage('')
    } catch {
      setMessage('Chỉ kết nối MCP trên máy chạy ứng dụng. Bạn vẫn có thể dán JSON.')
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(config)
      setMessage('Đã chép cấu hình MCP.')
    } catch {
      setMessage('Chọn và sao chép cấu hình trong ô trên.')
    }
  }
  return (
    <details
      className="prompt-view agent-connect"
      onToggle={(event) => {
        if (event.currentTarget.open) void open()
      }}
    >
      <summary>
        {tr('Kết nối agent qua MCP')} <ChevronDown size={16} />
      </summary>
      <p>
        {tr(
          'Nếu AI của bạn hỗ trợ MCP qua stdio, hãy thêm máy chủ này trong phần cài đặt của ứng dụng đó. Cấu hình chỉ dành cho máy này.',
        )}{' '}{tr('Ứng dụng AI nhận phần bạn dán và lưu theo chính sách riêng.')}
      </p>
      {config && (
        <>
          <textarea
            aria-label={tr('Cấu hình MCP')}
            readOnly
            rows={6}
            value={config}
            onFocus={(e) => e.target.select()}
          />
          <button className="text-action" type="button" onClick={copy}>
            {tr('Chép cấu hình')}
          </button>
          <p>
            {tr(
              'Nhờ agent kiểm tra kế hoạch rồi gửi bạn đường dẫn xem thử. Bạn có hai giờ để mở bản nháp. Chỉ khi bạn bấm “Tạo dự án”, bảng mới được lưu.',
            )}
          </p>
        </>
      )}
      {message && (
        <p role="status" className="microcopy">
          {tr.message(message)}
        </p>
      )}
    </details>
  )
}
