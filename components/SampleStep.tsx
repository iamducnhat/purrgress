import { Check, LockKeyhole, CornerDownRight, Circle } from 'lucide-react'
import { useLanguage } from './Language'
import type { ProjectPlan } from '@/lib/types'

export default function SampleStep({
  sample,
  onChange,
  compact = false,
}: {
  compact?: boolean
  sample: ProjectPlan
  onChange: (value: boolean) => void
}) {
  const tr = useLanguage()
  const permission = sample.tasks.find((t) => t.id === 'xac-nhan')
  const selection = sample.tasks.find((t) => t.id === 'chot-anh')
  if (!permission || !selection) return null
  const approved = permission.status === 'done'
  return (
    <div className="pg-step">
      <label className="pg-unlock">
        <input type="checkbox" checked={approved} onChange={(e) => onChange(e.target.checked)} />
        <span aria-hidden="true">{approved && <Check size={16} />}</span>
        <strong>{compact?tr('Xin phép'):permission.title}</strong>
      </label>
      <div className="pg-after" data-ready={approved}>
        <CornerDownRight size={18} />
        <div>
          {compact?tr('Chốt ảnh'):selection.title}
          <strong>
            {approved ? <Circle size={14} /> : <LockKeyhole size={14} />}
            {approved ? tr('Làm được ngay') : tr('Đang chờ')}
          </strong>
        </div>
      </div>
      {!compact&&<p className="pg-tip" role="status">
        {approved
          ? tr('Giờ nhóm có thể chốt 12 tấm để in.')
          : tr('Thử tích vào ô để hoàn tất việc của Linh.')}
      </p>}
    </div>
  )
}
