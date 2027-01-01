'use client'
import { useLanguage } from '@/components/Language'
import { useMemo, useState } from 'react'
import FocusPanel from '../board/FocusPanel'
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  ChevronDown,
  CircleAlert,
  Info,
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
import StorageHint from '../cloud/StorageHint'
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
  const tr = useLanguage()
  const issues = useMemo(() => validateProjectPlan(plan).issues, [plan])
  const tasks = new Map(plan.tasks.map((t) => [t.id, t]))
  const gaps = coverage.filter((r) => !r.tasks.some((id) => tasks.has(id))).length
  if (!coverage.length && !notes.length && !issues.length && !limits) return null
  return (
    <section className="pt-check-review" aria-label={tr('Kiểm tra bản nháp')}>
      {!!coverage.length && (
        <details className="review-notes pt-review-detail">
          <summary>
            <ListChecks size={18} />
            <span>{tr('Từng tiêu chí đã có việc tương ứng chưa?')}</span>
            <small>
              {gaps ? tr('{0} tiêu chí chưa gắn việc', gaps) : tr('{0} tiêu chí', coverage.length)}
            </small>
            <ChevronDown size={16} />
          </summary>
          <div className="pt-evidence">
            <div>
              <p className="pt-hint">
                {tr('Mở từng việc để kiểm tra. AI có thể bỏ sót hoặc gắn nhầm việc.')}
              </p>
              {!!limits && (
                <div className="pt-review-constraints">
                  <strong>{tr('Ghi chú của bạn')}</strong>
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
                              ? tr('Việc đã bị xóa. Kiểm tra lại trước khi tạo dự án.')
                              : tr(
                                  'AI chưa chỉ ra việc tương ứng. Kiểm tra hoặc thêm việc trên bảng.',
                                )}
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
            <span>{tr('{0} điểm cần xem lại trong đề xuất ban đầu', notes.length)}</span>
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
            {tr('Ghi chú của bạn')}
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
  listSource,
  cloud,
  back,
  confirm,
  signIn,
  warning,
}: {
  plan: ProjectPlan
  origin: Origin
  listSource?: boolean
  cloud: Cloud
  warning: string
  back: () => void
  confirm:()=>void
  signIn?: () => void
}) {
  const tr = useLanguage()
  const [inspect,showDetails]=useState(false)
  const hide=()=>showDetails(false)
  const imported = origin === 'import' || origin === 'agent'
  const summary = !plan.tasks.length
    ? tr('Bảng chưa có việc')
    :tr('{0} việc trong {1} kỳ',plan.tasks.length,plan.periods.length)
  const links = plan.tasks.reduce((n, t) => n + t.dependsOn.length, 0)
  const Icon = listSource ? ListChecks : imported ? FileJson2 : ClipboardCheck
  const available = cloud.info?.workspaces.filter((w) => w.canCreate)
  const missing = !!cloud.destination && !available?.some((w) => w.id === cloud.destination)
  const full = cloud.destination === cloud.info?.personal && cloud.projectSlots === 0
  const destinationIssue = missing
    ? tr('Tài khoản đã thay đổi. Hãy chọn lại nơi lưu.')
    : full
      ? tr('Đã đủ số dự án trên tài khoản. Hãy lưu trữ bớt dự án hoặc chọn “Trình duyệt này”.')
      : ''
  return (
    <section className="pt-review-bar" aria-label={tr('Tạo dự án từ bản nháp')}>
      {(destinationIssue || warning) && (
        <p className="form-error pt-review-issue" role="alert">
          {destinationIssue || tr.message(warning)}
        </p>
      )}
      <button type="button" className="pt-review-stat" onClick={()=>showDetails(true)} aria-haspopup="dialog">
          <strong aria-live="polite">{summary}</strong>
          <Info size={15} />
      </button>
      {inspect&&<FocusPanel title={tr('Chi tiết')} back={hide} close={hide}>
        <section className="pi-sheet">
          <p className="pt-review-origin"><Icon size={18}/>
              {listSource ? tr('Danh sách') : tr.message(sourceNames[origin])}
              {links?' '+tr('· {0} liên kết',links):''}
          </p>
          <p>{summary}</p>
          <p>{tr('Nơi lưu')} · {cloud.destination?
            <span data-user-content={cloud.destination!==cloud.info?.personal||undefined}>
              {cloud.destination===cloud.info?.personal?tr('Tài khoản của tôi'):available?.find(w=>w.id===cloud.destination)?.name||tr('Chưa lưu')}
            </span>:tr('Trình duyệt này')}</p>
        </section>
      </FocusPanel>}
      {cloud.account && cloud.info && available && (
        <label className="pt-save-place">
          {cloud.destination ? <CloudIcon size={15} /> : <Laptop size={15} />}
          <span>{tr('Nơi lưu')}</span>
          <select
            aria-label={tr('Nơi lưu')}
            value={cloud.destination}
            disabled={cloud.busy}
            onChange={(e) => cloud.setDestination(e.target.value)}
          >
            {missing && (
              <option value={cloud.destination} disabled>
                {tr('Nơi lưu')}
              </option>
            )}
            <option value="">{tr('Trình duyệt này')}</option>
            {available.map((w) => (
              <option key={w.id} value={w.id}>
                {w.id === cloud.info?.personal ? tr('Tài khoản của tôi') : w.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {(signIn || cloud.account) && (
        <StorageHint compact signIn={cloud.account ? undefined : signIn} />
      )}
      <div className="pt-actions">
        <button type="button" className="pt-quiet" disabled={cloud.busy} onClick={back}
        aria-label={listSource ? tr('Sửa danh sách') : imported ? tr('Sửa JSON') : tr('Sửa thông tin')}>
          <ArrowLeft size={15} />
          {tr('Sửa')}
        </button>
        <button
          type="button"
          className="primary-action"
          disabled={cloud.busy || !!destinationIssue}
          onClick={() => confirm()}
        >
          {cloud.busy ? tr('Đang lưu…') : tr('Tạo dự án')}
          <ArrowRight size={16} />
        </button>
      </div>
    </section>
  )
}
