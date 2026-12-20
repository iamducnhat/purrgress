import { useLanguage } from '@/components/Language'
import { feedback, type Feedback } from '@/lib/i18n'
import { ChevronDown, FileUp, Paperclip } from 'lucide-react'
import { useRef, useState } from 'react'
import { documentLimit, readTextSource } from '@/lib/documents'

type Props = {
  value: string
  onChange: (value: string) => void
  setBusy: (value: boolean) => void
  busy: boolean
  shared: boolean
  setShared: (value: boolean) => void
}

export default function Documents({ value, onChange, busy, setBusy, shared, setShared }: Props) {
  const tr = useLanguage()
  const [error, setError] = useState('')
  const [notice, setNotice] = useState<Feedback>('')
  const [selected, setSelected] = useState('')
  const field = useRef<HTMLTextAreaElement>(null)
  const count = value.trim().length
  function update(next: string) {
    setError('')
    setNotice('')
    setSelected('')
    onChange(next)
  }
  async function read(files: FileList | null) {
    if (!files?.length || busy) return
    if (files.length !== 1) {
      setError('Chọn mỗi lần một tệp để xem lại phần chữ vừa đọc.')
      return
    }
    const file = files[0]
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const content = await readTextSource(file)
      const joined = [value.trim(), content.text].filter(Boolean).join('\n\n')
      if (joined.length > documentLimit)
        throw new Error('Đã hết chỗ cho tài liệu. Chọn đoạn cần giữ trước khi thêm tệp.')
      update(joined)
      setNotice(
        content.shortened
          ? feedback(
              'Đã lấy phần đầu của tài liệu, tối đa 60 trang PDF hoặc 102.400 ký tự. Bạn có thể dán riêng phần còn thiếu.',
            )
          : feedback(
              'Đã đọc {0} ký tự từ {1}. Hãy kiểm tra lại phần chữ bên trên.',
              content.text.length.toLocaleString(tr.language),
              file.name,
            ),
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chưa đọc được tài liệu.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <details className="brief-detail">
        <summary>
          <Paperclip size={15} />{' '}
          <span>
            {tr('Tài liệu tham khảo')}
            {count ? ' ' + tr('· {0} ký tự', count.toLocaleString(tr.language)) : ''}
          </span>
          {!count && <small>PDF · DOCX · TXT · MD</small>}
          <ChevronDown size={16} />
        </summary>
        <div className="inline-prompt">
          <label className="field">
            {tr('Đoạn cần tham khảo')}
            <textarea
              rows={count > 600 ? 8 : 4}
              value={value}
              maxLength={documentLimit}
              ref={field}
              onSelect={(e) => {
                const area = e.currentTarget
                setSelected(area.value.slice(area.selectionStart, area.selectionEnd).trim())
              }}
              placeholder={tr(
                'Dán phần liên quan của đề bài hoặc ghi chú cuộc họp. Bỏ mật khẩu và thông tin riêng tư trước khi dùng.',
              )}
              onChange={(e) => update(e.target.value)}
            />
          </label>
          {count > 0 && (
            <div className="tool-line excerpt-tools">
              <span className="microcopy">
                {selected
                  ? tr('{0} ký tự đã chọn', selected.length.toLocaleString(tr.language))
                  : tr('Bôi đen đoạn muốn giữ trong ô trên.')}
              </span>
              <button
                type="button"
                className="text-action"
                disabled={!selected || selected === value.trim()}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  if (!selected) return
                  update(selected)
                  field.current?.focus()
                }}
              >
                {tr('Chỉ giữ đoạn đã chọn')}
              </button>
            </div>
          )}
          <label
            className="pt-quiet attach-doc"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault()
              void read(e.dataTransfer.files)
            }}
          >
            <FileUp size={18} />
            {busy ? tr('Đang đọc tài liệu…') : tr('Chọn hoặc thả tệp vào đây')}
            <input
              className="visually-hidden"
              aria-label={tr('Đọc tài liệu')}
              disabled={busy}
              type="file"
              accept=".txt,.md,.pdf,.docx"
              onChange={(e) => {
                void read(e.target.files)
                e.target.value = ''
              }}
            />
          </label>
          <p className="microcopy">
            {tr(
              'Mỗi tệp tối đa 8 MiB. Trình duyệt chỉ đọc được phần chữ, kể cả trong PDF. Bạn nên kiểm tra lại bảng và dấu câu.',
            )}
          </p>
          {error && (
            <p className="form-error" role="alert">
              {tr.message(error)}
            </p>
          )}
          {notice && (
            <p role="status" className="microcopy">
              {tr.message(notice)}
            </p>
          )}
        </div>
      </details>
      {count > 0 && (
        <label className="toggle-line">
          <input type="checkbox" checked={shared} onChange={(e) => setShared(e.target.checked)} />
          {process.env.NEXT_PUBLIC_PURRGRESS_STATIC === '1'
            ? tr('Đưa đoạn trích vào hướng dẫn cho AI')
            : tr('Cho phép AI dùng trích đoạn trên khi lập kế hoạch')}
        </label>
      )}
    </>
  )
}
