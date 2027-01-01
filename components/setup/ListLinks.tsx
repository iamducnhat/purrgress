'use client'

import { useCallback, useMemo, useState } from 'react'
import type { Translator } from '../../lib/i18n.ts'
import type { ProjectPlan } from '../../lib/types.ts'
import { readTasks, taskCandidate } from '../../lib/quick-plan.ts'
import { linkList, suggestLinks } from '../../lib/list-links.ts'

// The plain list importer, quick creation and standalone checklist preview all
// need the same optional review, without mounting a second project editor.
export function useListLinks(
  source: string,
  t: Translator,
  disabled = false,
  selection?: { values?: number[]; change: (next?: number[]) => void },
) {
  const suggestions = useMemo(() => {
    if (!source.trim() || source.length > 2 * 1024 * 1024) return []
    const candidate = taskCandidate(source, true)
    if (!candidate) return []
    const parsed = readTasks(t.language, candidate.text)
    return 'items' in parsed ? suggestLinks(parsed.items) : []
  }, [source, t.language])
  const [state, select] = useState<{ source: string; selected: number[] }>()
  if (state && state.source !== source) select(undefined)
  const current = selection
    ? selection.values
    : state?.source === source
      ? state.selected
      : undefined
  const links = useMemo(
    () => suggestions.filter((s) => current?.includes(s.after)),
    [suggestions, current],
  )
  const apply = useCallback((plan: ProjectPlan) => linkList(plan, links), [links])
  if (!suggestions.length) return { field: null, count: 0, links, apply }
  const choices = suggestions.map((hint) => {
    const { before, after, first, then } = hint
    const checked = !!current?.includes(after)
    return (
      <label key={before + '-' + after}>
        <input
          type="checkbox"
          checked={checked}
          disabled={disabled}
          aria-label={t('Chờ “{0}” rồi mới làm “{1}”', first, then)}
          onChange={(event) => {
            const values = current ?? []
            const selected = event.target.checked
              ? [...values, after]
              : values.filter((n) => n !== after)
            if (selection) selection.change(selected.length ? selected : undefined)
            else select({ source, selected })
          }}
        />
        <span>
          <span data-user-content>{first}</span>{' '}
          <span className="pg-order-arrow" aria-hidden>
            →
          </span>{' '}
          <span data-user-content>{then}</span>
        </span>
      </label>
    )
  })
  const field = (
    <fieldset className="pg-suggest-order">
      <legend>
        {suggestions.length === 1 ? t('Làm theo thứ tự này') : t('Chọn việc cần xong trước')}
      </legend>
      {choices.slice(0, 3)}
      {choices.length > 3 && (
        <details>
          <summary>{t('Còn {0} việc khác', choices.length - 3)}</summary>
          {choices.slice(3)}
        </details>
      )}
    </fieldset>
  )
  return { field, count: suggestions.length, links, apply }
}
