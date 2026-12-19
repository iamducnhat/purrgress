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
  const signedIn = !!cloud.account
  return (
    <aside className="pt-local-save" aria-label="Bản lưu trên trình duyệt">
      <HardDrive size={19} />
      <div>
        <strong>{signedIn ? 'Lưu thêm một bản trên tài khoản?' : 'Đã lưu vào trình duyệt này'}</strong>
        <p>
          {signedIn
            ? 'Bản trên máy vẫn ở đây. Mỗi bản sẽ lưu thay đổi riêng.'
            : 'Xóa dữ liệu trang hoặc đóng cửa sổ riêng tư có thể làm mất dự án. Người dùng chung trình duyệt cũng xem được bảng.'}
          {!signedIn &&
            enabled &&
            (sandbox
              ? ' Đăng nhập để thử chia sẻ trên máy này.'
              : ' Đăng nhập để sao lưu và mời nhóm.')}
          {signedIn && sandbox && ' Tài khoản thử chỉ dùng trên máy này.'}
        </p>
      </div>
      <div className="pt-local-actions">
        {enabled &&
          (signedIn ? (
            <button
              type="button"
              className="primary-action"
              disabled={cloud.busy || !cloud.info || outdated}
              onClick={copy}
            >
              <CloudUpload size={15} />
              {cloud.busy ? 'Đang chép…' : 'Chép lên tài khoản'}
            </button>
          ) : (
            <button type="button" className="primary-action" aria-haspopup="dialog" onClick={login}>
              <UserRound size={15} />
              Đăng nhập
            </button>
          ))}
        <button type="button" className="pt-quiet" onClick={() => download(plan, 'project-plan.json')}>
          <Download size={15} />
          Lưu JSON
        </button>
        <button className="pt-link pt-use-local" type="button" onClick={dismiss}>
          Tiếp tục trên máy
        </button>
      </div>
    </aside>
  )
}
