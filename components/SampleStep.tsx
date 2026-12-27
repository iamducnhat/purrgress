import { Check, LockKeyhole, CornerDownRight, Circle } from 'lucide-react'
import { useLanguage } from './Language'
import type { ProjectPlan } from '@/lib/types'

export default function SampleStep({
  sample,
  onChange,
}: {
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
        <strong>{permission.title}</strong>
      </label>
      <div className="pg-after" data-ready={approved}>
        <CornerDownRight size={18} />
        <div>
          {selection.title}
          <strong>
            {approved ? <Circle size={14} /> : <LockKeyhole size={14} />}
            {approved ? tr('Làm được ngay') : tr('Đang chờ')}
          </strong>
        </div>
      </div>
      <p className="pg-tip" role="status">
        {approved
          ? tr('Giờ nhóm có thể chọn ảnh để in.')
          : tr('Tích vào ô trên để xem bạn có thể làm gì tiếp.')}
      </p>
    </div>
  )
}
