import { useLanguage } from '@/components/Language'
import { Download, HardDrive, UserRound } from 'lucide-react'
import { enabled, sandbox } from '@/lib/cloud/client'
import { download } from '../Files'
import type { ProjectPlan } from '@/lib/types'

type Props = {
  plan: ProjectPlan
  login: () => void
  dismiss: () => void
}
export default function LocalSave({ plan, login, dismiss }: Props) {
  const tr = useLanguage()
  return (
    <aside className="pt-local-save" aria-label={tr('Bản lưu trên trình duyệt')}>
      <HardDrive size={19} />
      <div>
        <strong>
          {tr('Đã lưu vào trình duyệt này')}
        </strong>
        <p>
          {tr('Xóa dữ liệu trang hoặc đóng cửa sổ riêng tư có thể làm mất dự án. Người dùng chung trình duyệt cũng xem được bảng.')}
          {enabled && sandbox && ' ' + tr('Đăng nhập để thử chia sẻ trên máy này.')}
        </p>
      </div>
      <div className="pt-local-actions">
        {enabled && (
          <button type="button" className="pt-quiet" aria-haspopup="dialog" onClick={login}>
            <UserRound size={15} />
            {tr('Đăng nhập')}
          </button>
        )}
        <button
          type="button"
          className="pt-quiet"
          onClick={() => download(plan, 'project-plan.json')}
        >
          <Download size={15} />
          {tr('Tải bản sao lưu')}
        </button>
        <button className="pt-link pt-use-local" type="button" onClick={dismiss}>
          {enabled ? tr('Tiếp tục trên máy') : tr('Đóng')}
        </button>
      </div>
    </aside>
  )
}
