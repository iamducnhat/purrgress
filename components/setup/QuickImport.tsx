'use client'

import { useLanguage } from '@/components/Language'
import { useEffect, useEffectEvent, useState } from 'react'
import { FileUp, X } from 'lucide-react'
import { fromAnswer } from '@/lib/plan-validation'

export type ImportSource = { text: string; filename?: string }

export async function readPlanFile(files: FileList): Promise<ImportSource> {
  if (files.length !== 1) throw Error('Mỗi lần bạn có thể nhập một tệp JSON.')
  const file = files[0]
  if (file.size > 2 * 1024 * 1024)
    throw Error('Tệp lớn hơn 2 MiB. Bạn thử bỏ bớt nội dung thừa rồi nhập lại.')
  if (!file.name.toLowerCase().endsWith('.json')) throw Error('Chọn tệp có đuôi .json.')
  let text = ''
  try {
    const data = await file.arrayBuffer()
    text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(data)
  } catch {
    throw Error('Không đọc được tệp. Lưu lại dưới dạng JSON UTF-8 rồi thử lại.')
  }
  if (!text.trim()) throw Error('Tệp trống. Bạn có thể chọn tệp khác hoặc dán nội dung JSON.')
  return { text, filename: file.name }
}

// Accept an intentional paste outside a form, never read the clipboard on load.
// Only the import screen validates a proposal. Creating a project still needs
// the same explicit review as file selection.
export default function QuickImport({
  open,
  busy,
}: {
  open: (source: ImportSource) => void
  busy: boolean
}) {
  const tr = useLanguage()
  const [drag, setDrag] = useState(false)
  const [error, setError] = useState('')
  const submit = useEffectEvent((source: ImportSource) => {
    if (!busy) open(source)
  })
  useEffect(() => {
    let version = 0
    const canStart = () => !busy && !document.querySelector('[role="dialog"]')
    const dragOver = (event: DragEvent) => {
      const data = event.dataTransfer
      if (!data?.types.includes('Files')) return
      event.preventDefault()
      const ok = canStart()
      data.dropEffect = ok ? 'copy' : 'none'
      setDrag(ok)
    }
    const exit = () => setDrag(false)
    const leave = (event: DragEvent) => {
      if (!event.relatedTarget) exit()
    }
    async function drop(event: DragEvent) {
      exit()
      const files = event.dataTransfer?.files
      if (!files?.length) return
      event.preventDefault()
      if (!canStart()) return
      const request = ++version
      setError('')
      try {
        const source = await readPlanFile(files)
        if (request === version && canStart()) submit(source)
      } catch (e) {
        if (request === version && canStart())
          setError(e instanceof Error ? e.message : 'Hãy thử lại với tệp JSON khác.')
      }
    }
    const paste = (e: ClipboardEvent) => {
      if (
        !canStart() ||
        e.defaultPrevented ||
        !(e.target instanceof Element) ||
        e.target.closest('input,textarea,select,[contenteditable]')
      )
        return
      const text = e.clipboardData?.getData('text/plain')
      if (!text || !/"(?:schemaVersion|project|periods)"\s*:/.test(text)) return
      if (!text.trimStart().startsWith('{') && !fromAnswer(text)) return
      e.preventDefault()
      version++
      submit({ text })
    }
    window.addEventListener('dragover', dragOver)
    window.addEventListener('dragleave', leave)
    window.addEventListener('dragend', exit)
    window.addEventListener('blur', exit)
    window.addEventListener('drop', drop)
    window.addEventListener('paste', paste)
    return () => {
      version++
      window.removeEventListener('dragover', dragOver)
      window.removeEventListener('dragleave', leave)
      window.removeEventListener('dragend', exit)
      window.removeEventListener('blur', exit)
      window.removeEventListener('drop', drop)
      window.removeEventListener('paste', paste)
    }
  }, [busy])

  if (drag && !busy)
    return (
      <div className="pt-drop-veil" role="status">
        <div>
          <FileUp size={36} />
          <strong>{tr('Thả tệp JSON để xem trước')}</strong>
          <span>{tr('Một tệp, tối đa 2 MiB')}</span>
        </div>
      </div>
    )
  if (error)
    return (
      <div className="pt-version" role="alert">
        <span>{tr.message(error)}</span>
        <button className="pt-ghost" type="button" aria-label={tr('Đóng')} onClick={() => setError('')}>
          <X size={18} />
        </button>
      </div>
    )
  return null
}
