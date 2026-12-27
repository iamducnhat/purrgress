import { useEffect, useRef, type ReactNode } from 'react'
import { Star, Layers, GitFork, SquareLibrary, ArrowUpRight } from 'lucide-react'
import { useLanguage } from '../Language'
import { score, type Summary } from '@/lib/hub'
import { Cover } from './Art'
import type { TemplateKind } from '@/lib/templates'
import type { Translator } from '@/lib/i18n'

// Pin short forms only. Tall ones scroll with the rest of the page so
// every field remains reachable even with a zoomed or short viewport.
export function HubActions({ children }: { children: ReactNode }) {
  const pane = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const node = pane.current
    if (!node || typeof ResizeObserver === 'undefined') return
    const update = () =>
      node.toggleAttribute('data-fits', node.offsetHeight + 112 <= window.innerHeight)
    const observer = new ResizeObserver(update)
    observer.observe(node)
    window.addEventListener('resize', update)
    update()
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', update)
    }
  }, [])
  return (
    <div ref={pane} className="hub-use-wrap">
      {children}
    </div>
  )
}

export const kinds: Record<TemplateKind, string> = {
  project: 'Mẫu dự án',
  workflow: 'Quy trình',
  bundle: 'Bộ quy trình',
}
export const categories = {
  work: 'Công việc',
  study: 'Học tập',
  creative: 'Sáng tạo',
  personal: 'Cá nhân',
  engineering: 'Phần mềm',
}
export const visibility = {
  private: 'Riêng tư',
  public: 'Công khai',
  link: 'Ai có liên kết',
  device: 'Trên máy này',
}
export const Icons = { project: SquareLibrary, workflow: GitFork, bundle: Layers }
export function ratingLabel(t: Translator, row: Summary) {
  const stats = score(row)
  return stats.count
    ? new Intl.NumberFormat(t.language, {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
      }).format(stats.average)
    : ''
}
export function Stars({ row }: { row: Summary }) {
  const t = useLanguage()
  const { count } = score(row)
  return count ? (
    <span className="hub-rating">
      <Star size={14} fill="currentColor" />
      {ratingLabel(t, row)}
      <small>({t.number(count)})</small>
    </span>
  ) : (
    <span className="hub-empty-stars">{t('Chưa có đánh giá')}</span>
  )
}
export function Card({ row, open }: { row: Summary; open: () => void }) {
  const t = useLanguage()
  const Icon = Icons[row.kind]
  return (
    <button
      className="hub-card"
      type="button"
      onClick={open}
      aria-label={row.name + ' · ' + t.message(kinds[row.kind])}
    >
      <Cover item={row} />
      <span className="hub-card-copy">
        <span className="hub-meta">
          <Icon size={14} />
          {t.message(kinds[row.kind])}
          <span>·</span>
          {row.kind === 'project' ? t('{0} việc', row.steps) : t('{0} bước', row.steps)}
          <ArrowUpRight className="hub-corner" size={17} />
        </span>
        <strong>{row.name}</strong>
        <span className="hub-blurb">{row.description}</span>
      </span>
      <span className="hub-base">
        <span>
          {row.mine ? t.message(visibility[row.visibility]) : row.byline || t('Cộng đồng')}
        </span>
        <Stars row={row} />
      </span>
    </button>
  )
}

export function downloadDoc(doc: object, filename = 'purrgress-template.json') {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' }),
  )
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
export function hubError(t: Translator, e: unknown) {
  const code = e instanceof Error ? e.message : ''
  switch (code) {
    case 'unauthorized':
      return t('Đăng nhập để tiếp tục.')
    case 'stale':
      return t('Mẫu đã thay đổi. Hãy mở lại trước khi sửa.')
    case 'slow_down':
      return t('Bạn vừa thực hiện quá nhiều thao tác. Thử lại sau.')
    case 'template_limit':
      return t('Tài khoản đã có 100 mẫu. Hãy xóa một mẫu hoặc lưu trên máy.')
    case 'use_first':
      return t('Dùng mẫu này trước khi đánh giá.')
    case 'invalid_byline':
      return t('Dùng bút danh thay cho địa chỉ email.')
    case 'shape':
    case 'invalid_template':
      return t('Kiểm tra nội dung mẫu, các trường bắt buộc và giới hạn 512 KB.')
    case 'field':
    case 'choices':
    case 'placeholder':
    case 'default':
    case 'target':
      return t('Kiểm tra tên biến, giá trị mặc định và các vị trí sử dụng.')
    case 'procedure':
    case 'plan':
      return t('Kiểm tra các bước, điều kiện và tiến độ của quy trình.')
    default:
      return t('Không mở được mẫu. Kiểm tra kết nối và quyền truy cập.')
  }
}
