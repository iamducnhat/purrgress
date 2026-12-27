import type { Display, Preset, View } from '@/lib/display'
import type { Message, Translator } from '@/lib/i18n'

const fields = {
  start: 'Mở dự án bằng',
  density: 'Hàng gọn',
  compactSidebar: 'Thu gọn thanh bên',
  priority: 'Ưu tiên',
  due: 'Hạn',
  owner: 'Phụ trách',
  estimate: 'Ước lượng',
  gantt: 'Biểu đồ Gantt',
  map: 'Sơ đồ phụ thuộc',
  io: 'Đầu vào và đầu ra',
  assistant: 'Nút AI trên bảng',
  workflows: 'Thêm quy trình vào việc',
} as const satisfies Record<Exclude<keyof Display, 'eisenhower'>, Message>
export const layoutNames = {
  simple: 'Tối giản',
  balanced: 'Vừa đủ',
  full: 'Đầy đủ',
} as const satisfies Record<Preset, Message>
export const details = {
  simple: 'Tập trung vào việc và hạn. Ẩn các công cụ nâng cao.',
  balanced: 'Chỉ hiện cột khi có dữ liệu. Mọi cách xem đều sẵn có.',
  full: 'Mở bảng đầy đủ với tất cả các cột và công cụ.',
} as const satisfies Record<Preset, Message>
export const levelsText = { auto: 'Khi có dữ liệu', show: 'Luôn hiện', hide: 'Ẩn' } as const
export const displayName = (key: keyof Display, tr: Translator) =>
  key === 'eisenhower' ? 'Eisenhower' : tr(fields[key])
export const viewName = (id: 'auto' | View, tr: Translator) =>
  id === 'auto' ? tr('Tự động') : id === 'list' ? tr('Danh sách') : displayName(id, tr)
export function choice(config: Display, key: keyof Display, tr: Translator) {
  if (key === 'start') return viewName(config.start, tr)
  if (key === 'compactSidebar') return config.compactSidebar ? tr('Có') : tr('Không')
  if (key === 'density') return config.density === 'compact' ? tr('Có') : tr('Không')
  const value = config[key]
  return typeof value === 'boolean' ? (value ? tr('Hiện') : tr('Ẩn')) : tr(levelsText[value])
}
