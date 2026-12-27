import { ArrowDown, ArrowUp, ArrowUpDown, X } from 'lucide-react'
import { allColumns, type VisibleColumns } from '@/lib/display'
import { useLanguage } from '@/components/Language'
import { nextOrder, type SortField, type TaskOrder } from './view'

type Props = { columns?: VisibleColumns; order: TaskOrder; change: (order: TaskOrder) => void }
const fields: SortField[] = ['title', 'status', 'priority', 'estimate', 'owner', 'due']

export function visibleFields(columns: VisibleColumns) {
  return fields.filter((key) => key === 'title' || key === 'status' || columns[key])
}

function useLabels() {
  const tr = useLanguage()
  const names = {
    title: tr('Công việc'),
    status: tr('Trạng thái'),
    priority: tr('Ưu tiên'),
    estimate: tr('Ước lượng'),
    owner: tr('Phụ trách'),
    due: tr('Hạn'),
  }
  const direction = (field: SortField, down: boolean) => {
    switch (field) {
      case 'priority':
        return down ? tr('Ưu tiên thấp trước') : tr('Ưu tiên cao trước')
      case 'status':
        return down ? tr('Đã xong trước') : tr('Đang làm trước')
      case 'estimate':
        return down ? tr('Nhiều thời gian nhất trước') : tr('Ít thời gian nhất trước')
      case 'due':
        return down ? tr('Hạn xa nhất trước') : tr('Hạn gần nhất trước')
      default:
        if (['ja', 'ko', 'zh-Hans'].includes(tr.language))
          return down ? tr('Giảm dần') : tr('Tăng dần')
        return down ? 'Z → A' : 'A → Z'
    }
  }
  function label(order: TaskOrder) {
    if (!order) return tr('Thứ tự mặc định')
    const { field, descending } = order
    if (field === 'due' || field === 'priority') return direction(field, descending)
    return [names[field], direction(field, descending)].join(' · ')
  }
  return { names, label, sort: tr('Sắp xếp') }
}

export function TaskColumns({ order, change, columns = allColumns }: Props) {
  const { names, label, sort } = useLabels()
  return (
    <div className="pt-row-labels" role="group" aria-label={sort}>
      {visibleFields(columns).map((field) => {
        const next = nextOrder(order, field)
        const active = order?.field === field
        const Indicator = !active ? ArrowUpDown : order.descending ? ArrowDown : ArrowUp
        return (
          <span
            key={field}
            data-field={field}
            className={field === 'estimate' || field === 'priority' ? 'pt-wide' : undefined}
          >
            <button
              type="button"
              onClick={() => change(next)}
              title={label(next)}
              aria-pressed={active}
              aria-label={sort + ' · ' + names[field]}
            >
              {names[field]}
              <Indicator size={13} aria-hidden="true" />
            </button>
          </span>
        )
      })}
    </div>
  )
}

// When the active column isn't visible, keep the order and its reset in view.
export function ActiveOrder({ order, change, timeline }: Props & { timeline: boolean }) {
  const tr = useLanguage()
  const { label } = useLabels()
  if (!order) return null
  return (
    <div
      className="pt-filter-summary pg-active-order"
      data-column={timeline ? 'timeline' : order.field}
    >
      <button
        type="button"
        onClick={() => change(null)}
        title={tr('Thứ tự mặc định')}
        aria-label={label(order) + ' · ' + tr('Thứ tự mặc định')}
      >
        {label(order)}
        <X size={13} />
      </button>
    </div>
  )
}

// A native menu also exposes columns folded into the task description on narrow screens.
export function OrderMenu({
  order,
  change,
  compact = false,
  columns = allColumns,
}: Props & { compact?: boolean }) {
  const { label, sort } = useLabels()
  const options = visibleFields(columns)
  const choices: TaskOrder[] = [
    null,
    ...options.flatMap((field) => [false, true].map((descending) => ({ field, descending }))),
  ]
  const selected = order ? options.indexOf(order.field) * 2 + 1 + Number(order.descending) : 0
  const Icon = !order ? ArrowUpDown : order.descending ? ArrowDown : ArrowUp
  return (
    <label className="pg-sort" title={sort + ' · ' + label(order)} data-active={!!order}>
      <Icon size={16} aria-hidden="true" />
      {compact && <span>{order ? label(order) : sort}</span>}
      <select
        value={selected}
        aria-label={sort}
        onChange={(event) => change(choices[Number(event.target.value)])}
      >
        {choices.map((choice, index) => (
          <option key={index} value={index}>
            {label(choice)}
          </option>
        ))}
      </select>
      <span className="sr-only" role="status">
        {label(order)}
      </span>
    </label>
  )
}
