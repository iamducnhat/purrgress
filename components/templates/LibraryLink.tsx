import { flushSync } from 'react-dom'
import { createContext, useContext } from 'react'
import { BookOpen } from 'lucide-react'
import type { ProjectPlan } from '@/lib/types'
import type { Template } from '@/lib/templates'
import { useLanguage } from '../Language'
export const TemplatesContext = createContext<{
  open: (source?: ProjectPlan | Template) => void
  used?: () => void
  account?: string
} | null>(null)
export const useTemplateAccount = () => useContext(TemplatesContext)?.account
// Navigation treats an open dialog as the first Back destination. Close
// only the invoking sheet, then run the normal checks for unsaved board edits.
export function enterLibrary(
  open: (source?: ProjectPlan | Template) => void,
  source?: ProjectPlan | Template,
  dismiss?: () => void,
) {
  if (dismiss) flushSync(dismiss)
  open(source)
}
export function LibraryLink({
  source,
  dismiss,
}: {
  source?: ProjectPlan | Template
  dismiss?: () => void
}) {
  const t = useLanguage()
  const open = useContext(TemplatesContext)?.open
  return open ? (
    <button type="button" className="pt-quiet" onClick={() => enterLibrary(open, source, dismiss)}>
      <BookOpen size={15} />
      {source ? t('Tạo mẫu để chia sẻ') : t('Thư viện mẫu')}
    </button>
  ) : null
}
