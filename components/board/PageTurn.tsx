import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useLanguage } from '../Language'

// For ordered pages with uneven lengths (workflows, template titles, people).
// Announce a range, not a page number that changes with the available width.
export function PageTurn({
  pages,
  index,
  total,
  move,
  before,
  after,
  offset = 0,
}: {
  pages: { first: number }[]
  index: number
  total: number
  move: (anchor: number) => void
  before?: () => void
  after?: () => void
  offset?: number
}) {
  const t = useLanguage()
  const current = pages[index]
  if (!current || (pages.length < 2 && !before && !after)) return null
  const previous = pages[index - 1],
    next = pages[index + 1]
  return (
    <div className="pt-pages">
      <button
        type="button"
        aria-label={t('Trang trước')}
        aria-disabled={!previous && !before}
        onClick={() => (previous ? move(previous.first) : before?.())}
      >
        <ChevronLeft size={18} />
      </button>
      <span aria-live="polite" aria-atomic="true">
        {offset + current.first + 1}
        {(next?.first ?? total) > current.first + 1 ? '–' + (offset + (next?.first ?? total)) : ''}
        {!after && ' / ' + (offset + total)}
      </span>
      <button
        type="button"
        aria-label={t('Trang sau')}
        aria-disabled={!next && !after}
        onClick={() => (next ? move(next.first) : after?.())}
      >
        <ChevronRight size={18} />
      </button>
    </div>
  )
}
