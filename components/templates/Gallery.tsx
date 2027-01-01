'use client'
import { useState, type ReactNode } from 'react'
import { score, type Summary } from '@/lib/hub'
import type { Language } from '@/lib/languages'
import { atAnchor, readingPages } from '@/lib/reading-pages'
import { useLanguage } from '../Language'
import { usePhoneBoard } from '../board/usePhoneBoard'
import { PageTurn } from '../board/PageTurn'
import { Card, kinds, localizedCard, visibility } from './Common'

// One place for the public shelf, a member's templates and an author's page.
// Keep the selected template on the page after Back and after a rotation.
export function Gallery({
  rows,
  language,
  open,
  heading,
  selected,
  author = false,
  before,
  after,
  offset = 0,
}: {
  rows: Summary[]
  language?: Language
  open: (id: string) => void
  heading?: ReactNode
  selected?: string
  author?: boolean
  before?: () => void
  after?: () => void
  offset?: number
}) {
  const t = useLanguage()
  const phone = usePhoneBoard()
  const [chosen, select] = useState<string>()
  const anchor = rows.findIndex((r) => r.id === (chosen ?? selected))
  // Count all printed labels. A name supplied by a member has its own width
  // in the layout, even for a name that takes more than one line.
  const pages = readingPages(
    rows,
    phone ? 87 : 196,
    (row) => {
      const name = localizedCard(row, language ?? t.language).name
      const size = row.kind === 'project' ? t('{0} việc', row.steps) : t('{0} bước', row.steps)
      return (
        Array.from(name + size + (phone ? '' : t.message(kinds[row.kind]))).length +
        4 +
        (score(row).count ? 12 : 0) +
        (!author && row.mine ? t.message(visibility[row.visibility]).length : 0) +
        (row.pending || (row.followed && row.followed < row.revision)
          ? 32
          : row.languages?.length
            ? 17
            : 0)
      )
    },
    phone ? 2 : 3,
  )
  const index = atAnchor(pages, Math.max(0, anchor))
  if (!rows.length) return null
  return (
    <div className="hub-window">
      {(heading || pages.length > 1 || before || after) && (
        <div className="hub-between hub-group-top">
          {heading}
          <PageTurn
            before={before}
            after={after}
            offset={offset}
            pages={pages}
            index={index}
            total={rows.length}
            move={(i) => select(rows[i]?.id)}
          />
        </div>
      )}
      <div className="hub-grid">
        {pages[index].rows.map((row) => (
          <Card
            row={row}
            key={row.id}
            language={language}
            hideAuthor={author || row.builtIn}
            open={() => open(row.id)}
            visit={open}
            compact={phone ? 'phone' : 'large'}
          />
        ))}
      </div>
    </div>
  )
}
