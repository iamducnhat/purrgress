import { tabHref } from '@/lib/browser-storage'
import { useEffect, useRef, type ReactNode } from 'react'
import { Star, Layers, GitFork, SquareLibrary, ArrowUpRight } from 'lucide-react'
import { useLanguage } from '../Language'
import { authorPath, authorEntry } from '@/lib/author-links'
import {LANGUAGE_NAMES,type Language} from '@/lib/languages'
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
export function penLabel(t: Translator, name: string, id: string) {
  return id === 'purrgress'
    ? 'Purrgress'
    : name.trim() || t('Tác giả {0}', id.slice(0, 6).toUpperCase())
}
export function Byline({ row, visit }: { row: Summary; visit?: (id: string) => void }) {
  const t = useLanguage()
  const id =
    row.visibility === 'public' && !row.held ? (row.builtIn ? 'purrgress' : row.author) : null
  const page = id && authorEntry(id)
  if (!page || !id)
    return <>{row.byline || t.message(row.mine ? visibility[row.visibility] : 'Cộng đồng')}</>
  const label = penLabel(t, row.byline, id)
  return (
    <a
      className="hub-author-link"
      href={tabHref(authorPath(id, t.language))}
      aria-label={t('Xem các mẫu của {0}', label)}
      onClick={(e) => {
        if (!visit || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || e.button !== 0) return
        e.preventDefault()
        visit(page)
      }}
    >
      <span data-user-content={id!=='purrgress'&&!!row.byline||undefined}>{label}</span>
      <ArrowUpRight size={16} aria-hidden="true" />
    </a>
  )
}
export const localizedCard=(row:Summary,language:Language)=>row.languages?.find(x=>x.language===language)??row
export function Card({
  language,
  row,
  open,
  visit,
  hideAuthor = false,
  compact,
}: {
  row: Summary
  open: () => void
  visit?: (id: string) => void
  hideAuthor?: boolean
  compact?: 'phone'|'large'
  language?:Language
}) {
  const t = useLanguage()
  const Icon = Icons[row.kind]
  const display = localizedCard(row,language??t.language)
  return (
    <article className="hub-card" data-card={compact}>
      <button
        className="hub-card-open"
        data-template={row.id}
        type="button"
        onClick={open}
        aria-label={display.name + ' · ' + t.message(kinds[row.kind])}
      />
      <Cover item={row} />
      <span className="hub-card-copy">
        <span className="hub-meta">
          <Icon size={15} aria-label={t.message(kinds[row.kind])}/>
          {compact!=='phone'&&<>{t.message(kinds[row.kind])}<span>·</span></>}
          {row.kind === 'project' ? t('{0} việc', row.steps) : t('{0} bước', row.steps)}
          <ArrowUpRight className="hub-corner" size={16} />
        </span>
        <strong data-user-content={!row.builtIn||undefined}>{display.name}</strong>
        {!compact && <span className="hub-blurb">{display.description}</span>}
        {!!row.pending?<small className="hub-card-locale">{t('{0} bản dịch chờ duyệt',row.pending)}</small>:
          row.followed&&row.followed<row.revision?<small className="hub-card-locale">{t('Có phiên bản mới')} · v{row.revision}</small>:
          !!row.languages?.length&&<small className="hub-card-locale">{LANGUAGE_NAMES[display.language]} +{row.languages.length}</small>}
      </span>
      {(!compact || !hideAuthor || score(row).count>0) && <span className="hub-base">
        {hideAuthor ? compact?null:(
          <span>
            {row.uses ? t('{0} người đã dùng', row.uses) : t.message(categories[row.category])}
          </span>
        ) : (
          <>
            {row.mine && <span>{t.message(visibility[row.visibility])}</span>}
            {(!row.mine || row.author) && <Byline row={row} visit={visit} />}
          </>
        )}
        {(!compact||score(row).count>0)&&<Stars row={row} />}
      </span>}
    </article>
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
    case 'stale_preferences':
      return t('Hồ sơ vừa thay đổi. Xem lại tên tác giả trước khi đăng.')
    case 'invalid_author':
      return t('Chọn bút danh khác. Tên Purrgress và ký tự @ không dùng được.')
    case 'invalid_byline':
      return t('Dùng bút danh thay cho địa chỉ email.')
    case 'shape':
    case 'invalid_template':
      return t('Kiểm tra nội dung mẫu, các trường bắt buộc và giới hạn 512 KB.')
    case 'formula':
      return t('Chỉ dùng biến kiểu số. Kiểm tra phép tính và các biến tham chiếu lẫn nhau.')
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
