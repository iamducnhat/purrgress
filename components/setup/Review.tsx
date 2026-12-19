'use client'
import { useMemo } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  ChevronDown,
  CircleAlert,
  ClipboardCheck,
  Cloud as CloudIcon,
  FileJson2,
  Laptop,
  ListChecks,
} from 'lucide-react'
import type { ProjectPlan } from '@/lib/types'
import type { Origin } from '@/lib/draft'
import type { Cloud } from '@/lib/cloud/use-cloud'
import type { Coverage } from '@/lib/planning/proposal'
import { validateProjectPlan } from '@/lib/plan-validation'
import { IssueList } from '../Files'

const sourceNames: Record<Origin, string> = {
  ai: 'AI trên máy',
  platform: 'AI của ứng dụng',
  brief: 'Tự lập',
  import: 'Tệp JSON',
  agent: 'Agent MCP',
}

export function ReviewChecks({
  plan,
  coverage,
  notes,
  inspect,
  limits,
}: {
  plan: ProjectPlan
  coverage: Coverage[]
  notes: string[]
  inspect: (taskId: string) => void
  limits: string
}) {
  const issues = useMemo(() => validateProjectPlan(plan).issues, [plan])
  const tasks = new Map(plan.tasks.map((t) => [t.id, t]))
  const gaps = coverage.filter((r) => !r.tasks.some((id) => tasks.has(id))).length
  if (!coverage.length && !notes.length && !issues.length && !limits) return null
  return (
    <section className="pt-check-review" aria-label="Kiểm tra bản nháp">
      {!!coverage.length && (
        <details className="review-notes pt-review-detail">
          <summary>
            <ListChecks size={18} />
            <span>Từng tiêu chí đã có việc tương ứng chưa?</span>
            <small>{gaps ? gaps + ' tiêu chí chưa gắn việc' : coverage.length + ' tiêu chí'}</small>
            <ChevronDown size={16} />
          </summary>
          <div className="pt-evidence">
            <div>
              <p className="pt-hint">Mở từng việc để kiểm tra. AI có thể bỏ sót hoặc gắn nhầm việc.</p>
              {!!limits && (
                <div className="pt-review-constraints">
                  <strong>Ghi chú của bạn</strong>
                  <p>{limits}</p>
                </div>
              )}
            </div>
            <ol className="criterion-list">
              {coverage.map(({ criterion, tasks: ids }, i) => {
                const work = ids.flatMap((id) => tasks.get(id) ?? [])
                return (
                  <li key={i}>
                    <span>{i + 1}</span>
                    <div>
                      <strong>{criterion}</strong>
                      <div className="evidence-links">
                        {work.map((t) => (
                          <button
                            className="pt-reference-link"
                            type="button"
                            aria-haspopup="dialog"
                            key={t.id}
                            onClick={() => inspect(t.id)}
                          >
                            {t.title}
                            <ArrowUpRight size={14} />
                          </button>
                        ))}
                        {!work.length && (
                          <span className="pt-hint">
                            <CircleAlert size={15} />
                            {ids.length
                              ? 'Việc đã bị xóa. Kiểm tra lại trước khi tạo dự án.'
                              : 'AI chưa chỉ ra việc tương ứng. Kiểm tra hoặc thêm việc trên bảng.'}
                          </span>
                        )}
                      </div>
                    </div>
                  </li>
                )
              })}
            </ol>
          </div>
        </details>
      )}
      {!!notes.length && (
        <details className="review-notes pt-review-detail">
          <summary>
            <CircleAlert size={17} />
            <span>{notes.length} điểm cần xem lại trong đề xuất ban đầu</span>
            <ChevronDown size={16} />
          </summary>
          <ul>
            {notes.map((tip, i) => (
              <li key={i}>{tip}</li>
            ))}
          </ul>
        </details>
      )}
      {!coverage.length && !!limits && (
        <details className="pt-review-detail">
          <summary>
            Ghi chú của bạn
            <ChevronDown size={16} />
          </summary>
          <p className="pt-hint">{limits}</p>
        </details>
      )}
      <IssueList issues={issues} />
    </section>
  )
}

export function ReviewBar({
  plan,
  origin,
  cloud,
  back,
  confirm,
  warning,
}: {
  plan: ProjectPlan
  origin: Origin
  cloud: Cloud
  warning: string
  back: () => void
  confirm: () => void
}) {
  const imported = origin === 'import' || origin === 'agent'
  const links = plan.tasks.reduce((n, t) => n + t.dependsOn.length, 0)
  const Icon = imported ? FileJson2 : ClipboardCheck
  const available = cloud.info?.workspaces.filter((w) => w.canCreate)
  return (
    <section className="pt-review-bar" aria-label="Tạo dự án từ bản nháp">
      {warning && (
        <p className="form-error pt-review-issue" role="alert">
          {warning}
        </p>
      )}
      <div className="pt-review-stat">
        <Icon size={20} />
        <div>
          <strong>
            {plan.tasks.length
              ? plan.tasks.length + ' việc trong ' + plan.periods.length + ' kỳ'
              : 'Bảng chưa có việc'}
          </strong>
          <span>
            {sourceNames[origin]}
            {links ? ' · ' + links + ' liên kết' : ''} ·{' '}
            {cloud.account ? 'Chưa lưu' : 'Sẽ lưu trên trình duyệt'}
          </span>
        </div>
      </div>
      {cloud.account && cloud.info && available && (
        <label className="pt-save-place">
          {cloud.destination ? <CloudIcon size={15} /> : <Laptop size={15} />}
          <span>Nơi lưu</span>
          <select
            aria-label="Nơi lưu"
            value={cloud.destination}
            disabled={cloud.busy}
            onChange={(e) => cloud.setDestination(e.target.value)}
          >
            <option value="">Trình duyệt này</option>
            {available.map((w) => (
              <option key={w.id} value={w.id}>
                {w.id === cloud.info?.personal ? 'Tài khoản của tôi' : w.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="pt-actions">
        <button type="button" className="pt-quiet" disabled={cloud.busy} onClick={back}>
          <ArrowLeft size={15} />
          {imported ? 'Sửa JSON' : 'Sửa thông tin'}
        </button>
        <button type="button" className="primary-action" disabled={cloud.busy} onClick={confirm}>
          {cloud.busy ? 'Đang lưu…' : 'Tạo dự án'}
          <ArrowRight size={16} />
        </button>
      </div>
    </section>
  )
}
