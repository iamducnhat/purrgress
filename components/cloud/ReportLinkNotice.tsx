import { TriangleAlert } from 'lucide-react'
import { useLanguage } from '../Language'

export default function ReportLinkNotice({ id, moving = false }: { id: string; moving?: boolean }) {
  const t = useLanguage()
  return (
    <p className="pg-report-link-notice" id={id} role="note">
      <TriangleAlert size={16} aria-hidden />
      <span>
        <strong>{t('Mọi liên kết báo cáo của dự án sẽ ngừng hoạt động vĩnh viễn.')}</strong>{' '}
        {moving
          ? t('Chọn “Sao chép” để giữ các liên kết đang dùng.')
          : t('Sau khi khôi phục dự án, bạn cần tạo và gửi liên kết mới.')}
      </span>
    </p>
  )
}
