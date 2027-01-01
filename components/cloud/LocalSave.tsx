import { useState } from 'react'
import { useLanguage } from '@/components/Language'
import { Download, HardDrive, UserRound, X } from 'lucide-react'
import { enabled, sandbox } from '@/lib/cloud/client'
import { download } from '../Files'
import FocusPanel, { leavePanel } from '../board/FocusPanel'
import type { ProjectPlan } from '@/lib/types'

type Props = {
  plan: ProjectPlan
  login?: () => void
  dismiss?: () => void
}
export default function LocalSave({ plan, login, dismiss }: Props) {
  const tr = useLanguage()
  const [details, show] = useState(false)
  const close = () => show(false)
  const backup = (
    <button
      type="button"
      className="pt-link pg-open-backup"
      aria-haspopup="dialog"
      onClick={() => show(true)}
    >
      {!dismiss && <HardDrive size={15} aria-hidden />}
      {tr('Sao lưu')}
    </button>
  )
  return (
    <>
      {dismiss ? (
        <aside className="pt-local-save" aria-label={tr('Bản lưu trên trình duyệt')}>
          <HardDrive size={17} aria-hidden />
          <span>{tr('Ai dùng trình duyệt này cũng xem được.')}</span>
          {backup}
          <button
            className="pt-ghost pt-use-local"
            type="button"
            title={tr('Đóng')}
            aria-label={tr('Đóng')}
            onClick={dismiss}
          >
            <X size={16} />
          </button>
        </aside>
      ) : (
        backup
      )}
      {details && (
        <FocusPanel title={tr('Bản lưu trên trình duyệt')} close={close}>
          <div className="pg-backup-options">
            <h3 data-user-content>{plan.project.name}</h3>
            <p>
              {tr('Ai dùng trình duyệt này cũng xem được.')}{' '}
              {tr('Xóa dữ liệu trang hay đóng cửa sổ riêng tư có thể làm mất bản này.')}
            </p>
            <div className="pt-actions">
              <button
                type="button"
                className="pt-quiet"
                onClick={() => download(plan, 'project-plan.json')}
              >
                <Download size={15} />
                {tr('Tải bản sao lưu')}
              </button>
              {enabled && login && (
                <button
                  type="button"
                  className="pt-link"
                  aria-haspopup="dialog"
                  title={sandbox ? tr('Đăng nhập để thử chia sẻ trên máy này.') : undefined}
                  onClick={() => leavePanel(close, login)}
                >
                  <UserRound size={15} />
                  {tr('Đăng nhập')}
                </button>
              )}
            </div>
          </div>
        </FocusPanel>
      )}
    </>
  )
}
