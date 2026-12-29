'use client'

import { useLanguage } from '@/components/Language'
import { useEffect, useEffectEvent, useState } from 'react'
import { FileUp, X } from 'lucide-react'
import { detectTaskList, looksLikePlanJson } from '@/lib/quick-plan'
import { readPlanFile, type ImportSource } from '@/lib/plan-file'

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
          setError(e instanceof Error ? e.message : 'Chọn tệp JSON, Markdown hoặc TXT.')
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
      if (!text) return
      if (!looksLikePlanJson(text) && !detectTaskList(text)) return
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
          <strong>{tr('Thả tệp để xem trước')}</strong>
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
