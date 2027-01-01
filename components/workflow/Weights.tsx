import {useState} from 'react'
import {PageTurn} from '../board/PageTurn'
import {readingPages,atAnchor} from '@/lib/reading-pages'
import { useLanguage } from '../Language'
import { activeItems } from '@/lib/workflow'
import { metrics, weightOf } from '@/lib/subtasks'
import type { Subtask, Workflow } from '@/lib/types'

type Mode = 'equal' | 'minutes' | 'weight'
function modeOf(parts: Subtask[]): Mode {
  return parts.some((p) => p.minutes !== undefined)
    ? 'minutes'
    : parts.some((p) => p.weight !== undefined)
      ? 'weight'
      : 'equal'
}
function setWeight(part: Subtask, mode: Mode, amount = weightOf(part)) {
  const next = { ...part }
  delete next.minutes
  delete next.weight
  if (mode !== 'equal') next[mode] = amount
  return next
}
export function Weights({
  parts,
  workflow,
  onChange,
  expanded,
}: {
  expanded?: boolean
  parts: Subtask[]
  workflow?: Workflow
  onChange?: (next: Subtask[]) => void
}) {
  const t = useLanguage()
  const [anchor,turn]=useState(0)
  const mode = modeOf(parts)
  if (parts.length < 2 || (!onChange && mode === 'equal')) return null
  const active = activeItems(parts, workflow)
  const total = active.reduce((sum, p) => sum + weightOf(p), 0) || 1
  const percent = (p: Subtask) => (active.includes(p) ? (100 * weightOf(p)) / total : 0)
  const pages=readingPages(parts,onChange?72:89,p=>p.title.length+13,4)
  const index=atAnchor(pages,anchor)
  const group=pages[index]
  const formatPercent = new Intl.NumberFormat(t.language, { style: 'percent',maximumFractionDigits:1 })
  function share(pct: number) {
    if (pct > 0 && pct < 0.1) return '<' + formatPercent.format(0.001)
    if (pct > 99.9 && pct < 100) return '>' + formatPercent.format(0.999)
    return formatPercent.format(pct / 100)
  }
  function explanation() {
    // After saving, explain the live contribution rather than showing
    // instructions for controls that are only available in the editor.
    const example = !onChange && active.find(p => p.kind === 'slider' && p.value > 0 && p.value < p.steps)
    if (example) {
      const weight = percent(example)
      if(parts.length>2)return <>{example.title} · {example.value}/{example.steps} × {share(weight)} ≈ {share(weight*example.value/example.steps)}</>
      return t(
        '“{0}” chiếm {1} công việc. Với {2}/{3} đã xong, phần này đóng góp {4} vào tiến độ chung.',
        example.title, share(weight), example.value, example.steps, share(weight * example.value / example.steps),
      )
    }
    if (mode === 'equal') return t('Mỗi việc con góp một phần bằng nhau, dù bạn dùng ô tích hay thanh trượt.')
    if (mode === 'minutes') return t('Một việc 30 phút đóng góp gấp đôi một việc 15 phút.')
    return onChange
      ? t('Cho nhiều điểm hơn cho phần tốn công hơn. Tổng không cần bằng 100.')
      : parts.length>2?t('Mỗi phần tính theo số điểm.'):t('Tỉ lệ của mỗi phần bằng số điểm của phần đó chia cho tổng điểm.')
  }
  const label = {
    equal: t('Chia đều từng phần'),
    minutes: t('Theo số phút'),
    weight: t('Tự chia điểm'),
  }
  return (
    <details className="pt-weights" open={expanded || undefined}>
      <summary>
        <span>{t('Cách tính tiến độ')}</span>
        <small>
          {onChange && <>{label[mode]} · </>}{metrics(parts, workflow).percent}%
        </small>
      </summary>
      <div className="pt-weights-body">
        {onChange && (
          <div className="pt-choices" role="group" aria-label={t('Cách tính tiến độ')}>
            {(['equal', 'minutes', 'weight'] as const).map((key) => (
              <button
                type="button"
                key={key}
                aria-pressed={mode === key}
                onClick={() => {
                  if (mode !== key) onChange(parts.map((p) => setWeight(p, key)))
                }}
              >
                {label[key]}
              </button>
            ))}
          </div>
        )}
        <small>{explanation()}</small>
        {mode !== 'equal' && (
          <div className="pt-weight-list">
            {group.rows.map((part, offset) => {
              const i=group.first+offset
              const pct = percent(part)
              const text = part.title.trim() || t('Nội dung mục {0}', i + 1)
              const unit = mode === 'minutes' ? t('phút') : t('điểm')
              return (
                <label key={part.id} className="pt-weight-row">
                  <span>
                    {text}
                    <span className="pt-weight-rail" aria-hidden>
                      <i style={{ width: Math.min(pct, 100) + '%' }} />
                    </span>
                  </span>
                  {onChange ? (
                    <input
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={10000}
                      required
                      step={1}
                      value={weightOf(part) || ''}
                      aria-label={text + ' · ' + unit}
                      onChange={(e) => {
                        const amount = Math.min(
                          10000,
                          Math.max(0, Math.round(Number(e.target.value))),
                        )
                        onChange(
                          parts.map((p) =>
                            setWeight(p, mode, p.id === part.id ? amount : weightOf(p)),
                          ),
                        )
                      }}
                    />
                  ) : (
                    <b>
                      {weightOf(part)} {unit}
                    </b>
                  )}
                  <span>
                    {share(pct)}
                  </span>
                </label>
              )
            })}
            {active.length!==parts.length && <small>{t('Chỉ tính các bước áp dụng.')}</small>}
            <PageTurn pages={pages} index={index} total={parts.length} move={turn}/>
          </div>
        )}
      </div>
    </details>
  )
}
