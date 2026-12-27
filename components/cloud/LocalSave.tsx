import { useLanguage } from '@/components/Language'
import { CloudUpload, Download, HardDrive, UserRound } from 'lucide-react'
import type { Cloud } from '@/lib/cloud/use-cloud'
import { enabled, sandbox } from '@/lib/cloud/client'
import { download } from '../Files'
import type { ProjectPlan } from '@/lib/types'

type Props = {
  cloud: Cloud
  plan: ProjectPlan
  login: () => void
  dismiss: () => void
  copy: () => void
  outdated: boolean
}
export default function LocalSave({ cloud, plan, login, dismiss, copy, outdated }: Props) {
  const tr = useLanguage()
  const signedIn = !!cloud.account
  return (
    <aside className="pt-local-save" aria-label={tr('Bản lưu trên trình duyệt')}>
      <HardDrive size={19} />
      <div>
        <strong>
          {signedIn ? tr('Lưu thêm một bản trên tài khoản?') : tr('Đã lưu vào trình duyệt này')}
        </strong>
        <p>
          {signedIn
            ? tr('Bản trên máy vẫn ở đây. Mỗi bản sẽ lưu thay đổi riêng.')
            : tr(
                'Xóa dữ liệu trang hoặc đóng cửa sổ riêng tư có thể làm mất dự án. Người dùng chung trình duyệt cũng xem được bảng.',
              )}
          {!signedIn &&
            enabled &&
            (sandbox
              ? ' ' + tr('Đăng nhập để thử chia sẻ trên máy này.')
              : ' ' + tr('Đăng nhập rồi chọn chép dự án để mời nhóm hoặc mở trên thiết bị khác.'))}
          {signedIn && sandbox && ' ' + tr('Tài khoản thử chỉ dùng trên máy này.')}
        </p>
      </div>
      <div className="pt-local-actions">
        {enabled &&
          (signedIn ? (
            <button
              type="button"
              className="primary-action"
              disabled={cloud.busy || !cloud.info || outdated}
              aria-haspopup="dialog"
              onClick={copy}
            >
              <CloudUpload size={15} />
              {cloud.busy ? tr('Đang chép…') : tr('Chép lên tài khoản')}
            </button>
          ) : (
            <button type="button" className="pt-quiet" aria-haspopup="dialog" onClick={login}>
              <UserRound size={15} />
              {tr('Đăng nhập')}
            </button>
          ))}
        <button
          type="button"
          className="pt-quiet"
          onClick={() => download(plan, 'project-plan.json')}
        >
          <Download size={15} />
          {tr('Tải bản sao lưu')}
        </button>
        <button className="pt-link pt-use-local" type="button" onClick={dismiss}>
          {signedIn ? tr('Giữ trên máy') : enabled ? tr('Tiếp tục trên máy') : tr('Đóng')}
        </button>
      </div>
    </aside>
  )
}
