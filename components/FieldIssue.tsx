import { useId, useLayoutEffect, useRef, useState } from 'react'
import { CircleAlert } from 'lucide-react'
import type { Message } from '@/lib/i18n'
import { useLanguage } from './Language'

// Move focus after React has mounted the field. It may be inside a step
// which was collapsed when the user chose Preview or Save.
export function useFieldIssue() {
  const t = useLanguage()
  const id = useId()
  const [issue, set] = useState<{ field: string; message: Message }>()
  const control = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null)
  useLayoutEffect(() => {
    if (!issue || !control.current) return
    control.current.focus({ preventScroll: true })
    const field = control.current
    const nearTop =
      window.scrollY + field.getBoundingClientRect().bottom <= window.innerHeight * 0.75
    if (nearTop && !field.closest('[role="dialog"]'))
      window.scrollTo({ top: 0, behavior: 'instant' })
    else field.scrollIntoView({ block: 'center', behavior: 'instant' })
  }, [issue])
  function clear() {
    set(undefined)
  }
  function field(name: string) {
    if (name !== issue?.field) return {}
    return {
      ref: (node: HTMLInputElement | HTMLTextAreaElement | null) => {
        control.current = node
      },
      'aria-invalid': true,
      'aria-describedby': id,
      onInput: clear,
    }
  }
  function hint(name: string) {
    if (name !== issue?.field) return null
    return (
      <p className="pg-field-error" role="alert" id={id}>
        <CircleAlert size={15} aria-hidden="true" />
        {t(issue.message)}
      </p>
    )
  }
  return {
    field,
    hint,
    clear,
    report: (field: string, message: Message) => set({ field, message }),
  }
}
