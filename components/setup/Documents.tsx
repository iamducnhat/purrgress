import { useLanguage } from '@/components/Language'
import { feedback, type Feedback } from '@/lib/i18n'
import { ChevronRight, FileUp, Paperclip } from 'lucide-react'
import FocusPanel from '../board/FocusPanel'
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
  const [open,show]=useState(false)
  const close=()=>{if(!busy)show(false)}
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
    setSelected('')
    setError('')
    setNotice('')
    try {
      const content = await readTextSource(file)
      const joined = [value.trim(), content.text].filter(Boolean).join('\n\n')
      if (joined.length > documentLimit)
        throw new Error('Đã hết chỗ cho tài liệu. Chọn đoạn cần giữ trước khi thêm tệp.')
      update(joined)
      setNotice(content.shortened
        ?feedback('Chỉ lấy phần đầu. Kiểm tra lại trước khi dùng.')
        :feedback('Đã đọc {0} ký tự. Kiểm tra lại phần trích.',content.text.length.toLocaleString(tr.language)))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chưa đọc được tài liệu.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <button type="button" className="pt-link pt-setup-zone" aria-haspopup="dialog" onClick={()=>show(true)}>
        <Paperclip size={16}/>{tr('Tài liệu tham khảo')}{count>0&&' '+tr('· {0} ký tự',count.toLocaleString(tr.language))}<ChevronRight size={16}/>
      </button>
      {open&&<FocusPanel title={tr('Tài liệu tham khảo')} back={close} close={close}>
        <div className="pt-setup pt-one-entry">
          <label className="field">
            <textarea
              rows={count>600?8:4}
              aria-label={tr('Đoạn cần tham khảo')}
              readOnly={busy}
              value={value}
              maxLength={documentLimit}
              ref={field}
              onSelect={(e) => {
                const area = e.currentTarget
                const text=area.value.slice(area.selectionStart, area.selectionEnd).trim()
                setSelected(text)
                if(text){setNotice(''); setError('')}
              }}
              placeholder={tr('Dán đoạn cần dùng. Bỏ dữ liệu riêng tư.')}
              onChange={(e) => update(e.target.value)}
            />
          </label>
          {count>0&&selected&&selected!==value.trim()&&(
            <div className="tool-line excerpt-tools">
              <span className="microcopy">
                {selected
                  ? tr('{0} ký tự đã chọn', selected.length.toLocaleString(tr.language))
                  : tr('Bôi đen đoạn muốn giữ trong ô trên.')}
              </span>
              <button
                type="button"
                className="text-action"
                disabled={busy}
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
            {busy?tr('Đang đọc tài liệu…'):tr('Chọn tệp')} <small>PDF · DOCX · TXT · MD</small>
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
          {!notice&&!error&&<small>{tr('Chỉ đọc chữ · 8 MiB')}</small>}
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
          <button type="button" className="primary-action" disabled={busy} onClick={close}>{tr('Xong')}</button>
        </div>
      </FocusPanel>}
      {count > 0 && (
        <label className="toggle-line">
          <input type="checkbox" checked={shared} onChange={(e) => setShared(e.target.checked)} />
          {tr('Kèm đoạn này khi nhờ AI')}
        </label>
      )}
    </>
  )
}
