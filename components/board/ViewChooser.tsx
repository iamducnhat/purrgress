import { useState } from 'react'
import {
  List,
  Check,
  ChartGantt,
  Columns2,
  Workflow,
  ChevronDown,
  LayoutGrid,
  ListPlus,
  SlidersHorizontal,
  X,
} from 'lucide-react'
import { useLanguage } from '../Language'
import { available, views, type View } from '@/lib/display'
import { useDisplay } from '../Display'
import { viewName } from '../display-text'
import BoardDialog from './BoardDialog'

const icons = {
  list: List,
  io: Columns2,
  map: Workflow,
  gantt: ChartGantt,
  eisenhower: LayoutGrid,
  compact: ListPlus,
}
const hints = {
  list: 'Lọc, sắp xếp và phân công',
  io: 'Xem cần gì và bàn giao gì',
  map: 'Việc nào đang chờ việc nào?',
  gantt: 'Xem lịch của từng việc',
  eisenhower: 'Việc nào cần làm trước?',
  compact: 'Bỏ bớt chi tiết để ghi việc nhanh',
} as const

export type BoardLayout = View | 'compact'
export default function ViewChooser({
  mode,
  simple,
  change,
  demo,
  short = false,
}: {
  mode: BoardLayout
  simple: boolean
  change: (id: BoardLayout) => void
  demo?: View
  short?: boolean
}) {
  const tr = useLanguage()
  const { settings, open } = useDisplay()
  const [visible, setVisible] = useState(false)
  const selected = mode === 'compact' ? tr('Danh sách gọn') : viewName(mode, tr)
  const shortName = short && {
    map: tr('Sơ đồ'),
    gantt: 'Gantt',
    io: tr('Đầu vào, đầu ra'),
    eisenhower: selected,
    list: selected,
    compact: tr('Cách xem'),
  }[mode]
  const title = tr('Chọn cách xem')
  const options: BoardLayout[] = views.filter((v) => available(settings, v) || demo === v)
  if (simple) options.unshift('compact')
  const Icon = icons[mode]
  return (
    <>
      <button
        className="pg-view-trigger"
        type="button"
        aria-label={tr('Cách xem') + ' · ' + selected}
        aria-haspopup="dialog"
        title={title}
        aria-expanded={visible}
        onClick={() => setVisible(true)}
      >
        <Icon size={16} />
        <span>{shortName || (mode === 'compact' ? tr('Cách xem') : selected)}</span>
        <ChevronDown size={14} />
      </button>
      {visible && (
        <BoardDialog title={title} onClose={() => setVisible(false)}>
          <div className="pg-view-options">
            <div className="pt-modal-head">
              <h2>{title}</h2>
              <button
                type="button"
                className="pt-ghost"
                aria-label={tr('Đóng')}
                onClick={() => setVisible(false)}
              >
                <X size={18} />
              </button>
            </div>
            <div>
              {options.map((key) => {
                const Shape = icons[key]
                const label =
                  key === 'compact'
                    ? tr('Danh sách gọn')
                    : key === 'list' && simple
                      ? tr('Bảng đầy đủ')
                      : viewName(key, tr)
                return (
                  <button
                    key={key}
                    type="button"
                    className="pg-view-option"
                    aria-label={label}
                    aria-describedby={'pg-view-hint-' + key}
                    aria-pressed={key === mode}
                    onClick={() => {
                      setVisible(false)
                      if (key !== mode) change(key)
                    }}
                  >
                    <Shape size={19} />
                    <span>
                      <strong>{label}</strong>
                      <small id={'pg-view-hint-' + key}>{tr(hints[key])}</small>
                    </span>
                    {key === mode && <Check size={17} />}
                  </button>
                )
              })}
            </div>
            <button
              type="button"
              className="pt-link"
              onClick={() => {
                setVisible(false)
                open()
              }}
            >
              <SlidersHorizontal size={16} />
              {tr('Tùy chỉnh bảng')}
            </button>
          </div>
        </BoardDialog>
      )}
    </>
  )
}
