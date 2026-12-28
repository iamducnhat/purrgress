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
export function LibraryLink({ source }: { source?: ProjectPlan | Template }) {
  const t = useLanguage()
  const open = useContext(TemplatesContext)?.open
  return open ? (
    <button type="button" className="pt-quiet" onClick={() => open(source)}>
      <BookOpen size={15} />
      {source ? t('Tạo mẫu để chia sẻ') : t('Thư viện mẫu')}
    </button>
  ) : null
}
