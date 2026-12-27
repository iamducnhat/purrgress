import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import type { ProjectPlan } from '@/lib/types'
import { periodTargets } from '@/lib/batch'
import { useLanguage } from '../Language'

// Keep filters with the parent while the change preview replaces this view.
export function useScopeFilters(initiallyOpen: boolean) {
  const [query, search] = useState('')
  const [period, selectPeriod] = useState('')
  const [limit, more] = useState(40)
  const [expanded, expand] = useState(initiallyOpen)
  return { query, search, period, selectPeriod, limit, more, expanded, expand }
}
export function TaskScope({
  first,
  scope,
  pick,
  filters,
  inTemplate = false,
}: {
  first: ProjectPlan
  scope: string[]
  pick: (ids: string[]) => void
  filters: ReturnType<typeof useScopeFilters>
  inTemplate?: boolean
}) {
  const t = useLanguage()
  const { query, search, period, selectPeriod, limit, more, expanded, expand } = filters
  const choices = first.tasks.filter(
    (task) =>
      (!period || task.periodId === period) &&
      task.title.toLowerCase().includes(query.toLowerCase().trim()),
  )
  return (
    <>
      <details className="pa-scope" open={expanded} onToggle={(e) => expand(e.currentTarget.open)}>
        <summary>
          <span>
            {t('Chọn công việc')} · {scope.length}
          </span>
          <ChevronDown size={16} />
        </summary>
        <div className="pa-stack">
          <div className="pa-choose-scope">
            <div className="pa-period">
              <select
                aria-label={t('Chọn việc theo kỳ')}
                value={period}
                onChange={(e) => {
                  const selected = e.target.value
                  selectPeriod(selected)
                  pick(periodTargets(first, selected))
                  search('')
                  more(40)
                }}
              >
                <option value="">{t('Tất cả các kỳ')}</option>
                {first.periods.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
              <ChevronDown size={15} aria-hidden="true" />
            </div>
            <input
              type="search"
              aria-label={t('Tìm công việc')}
              placeholder={t('Tìm công việc')}
              value={query}
              onChange={(e) => {
                search(e.target.value)
                more(40)
              }}
            />
          </div>
          <div className="wf-actions">
            <button
              type="button"
              className="pt-link"
              onClick={() =>
                pick(
                  choices
                    .filter((v) => v.status !== 'done')
                    .slice(0, 100)
                    .map((v) => v.id),
                )
              }
            >
              {inTemplate ? t('Chọn các việc đang hiện') : t('Chọn việc chưa xong')}
            </button>
            <button type="button" className="pt-link" onClick={() => pick([])}>
              {t('Bỏ chọn')}
            </button>
            <span>{t('Tối đa 100 việc')}</span>
          </div>
          <div className="pa-list">
            {choices.slice(0, limit).map((task) => (
              <label key={task.id} className="pa-check">
                <input
                  type="checkbox"
                  checked={scope.includes(task.id)}
                  disabled={scope.length >= 100 && !scope.includes(task.id)}
                  onChange={(e) =>
                    pick(
                      e.target.checked ? [...scope, task.id] : scope.filter((id) => id !== task.id),
                    )
                  }
                />
                <span>
                  {task.title}{' '}
                  <small>
                    {first.periods.find((p) => p.id === task.periodId)?.label}
                    {inTemplate && task.workflow ? ' · ' + task.workflow.title : ''}
                    {task.status === 'done' ? ' · ' + t('Đã xong') : ''}
                  </small>
                </span>
              </label>
            ))}
            {choices.length > limit && (
              <button type="button" className="pt-quiet" onClick={() => more(limit + 60)}>
                {t('Xem thêm')}
              </button>
            )}
          </div>
        </div>
      </details>
      {scope.length > 0 && (
        <p className="pa-items">
          {first.tasks
            .filter((t) => scope.includes(t.id))
            .map((t) => t.title)
            .slice(0, 3)
            .join(' · ')}
          {scope.length > 3 ? ' +' + (scope.length - 3) : ''}
        </p>
      )}
    </>
  )
}
