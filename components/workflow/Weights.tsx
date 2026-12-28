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
  const mode = modeOf(parts)
  if (parts.length < 2 || (!onChange && mode === 'equal')) return null
  const active = activeItems(parts, workflow)
  const total = active.reduce((sum, p) => sum + weightOf(p), 0) || 1
  const percent = (p: Subtask) => (active.includes(p) ? (100 * weightOf(p)) / total : 0)
  const formatPercent = new Intl.NumberFormat(t.language, { style: 'percent' })
  function share(pct: number) {
    if (pct > 0 && pct < 1) return '<' + formatPercent.format(0.01)
    if (pct > 99 && pct < 100) return '>' + formatPercent.format(0.99)
    return formatPercent.format(pct / 100)
  }
  function explanation() {
    // After saving, explain the live contribution rather than showing
    // instructions for controls that are only available in the editor.
    const example = !onChange && active.find(p => p.kind === 'slider' && p.value > 0 && p.value < p.steps)
    if (example) {
      const weight = percent(example)
      return t(
        '“{0}” chiếm {1} công việc. Với {2}/{3} đã xong, phần này đóng góp {4} vào tiến độ chung.',
        example.title, share(weight), example.value, example.steps, share(weight * example.value / example.steps),
      )
    }
    if (mode === 'equal') return t('Mỗi việc con góp một phần bằng nhau, dù bạn dùng ô tích hay thanh trượt.')
    if (mode === 'minutes') return t('Một việc 30 phút đóng góp gấp đôi một việc 15 phút.')
    return onChange
      ? t('Cho nhiều điểm hơn cho phần tốn công hơn. Tổng không cần bằng 100.')
      : t('Tỉ lệ của mỗi phần bằng số điểm của phần đó chia cho tổng điểm.')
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
            {parts.map((part, i) => {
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
            {workflow?.nodes.some((n) => n.when) && (
              <small>{t('Bước được bỏ qua không tính vào tổng.')}</small>
            )}
          </div>
        )}
      </div>
    </details>
  )
}
