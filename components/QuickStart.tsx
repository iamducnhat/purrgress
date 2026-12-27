import { useId, useState } from 'react'
import {
  ArrowRight,
  BookOpen,
  CircleAlert,
  CalendarDays,
  ChevronRight,
  FileUp,
  ShieldCheck,
} from 'lucide-react'
import { quickPlan } from '@/lib/quick-plan'
import type { ProjectPlan } from '@/lib/types'
import { useLanguage } from './Language'

type Input = { name: string; tasks: string }
export type StartProps = {
  input: Input
  setInput: (value: Input) => void
  onQuick: (plan: ProjectPlan) => string | null
  onCreate?: (name: string, seed?: ProjectPlan) => void
  onImport?: () => void
  onTemplates?: () => void
}

export default function QuickStart({
  onQuick,
  onCreate,
  onImport,
  onTemplates,
  input,
  setInput,
}: StartProps) {
  const tr = useLanguage()
  const { name, tasks } = input
  const [error, setError] = useState<{ field?: string; message: string } | null>(null)
  const errorId = useId()
  const issue = error && (
    <p id={errorId} className="pg-issue" role="alert">
      <CircleAlert size={15} />
      {error.message}
    </p>
  )
  function change(field: keyof Input, value: string) {
    setInput({ ...input, [field]: value })
    if (!error?.field || error.field === field) setError(null)
  }
  return (
    <form
      className="pg-start"
      onSubmit={(event) => {
        event.preventDefault()
        const result = quickPlan(tr.language, name, tasks)
        if ('field' in result) {
          setError(result)
          event.currentTarget.querySelector<HTMLElement>('[name="' + result.field + '"]')?.focus()
          return
        }
        const message = onQuick(result.plan)
        if (message) setError({ message })
      }}
    >
      <div className="pg-field">
        <label>
          <span>{tr('Tên dự án')}</span>
          <input
            data-start-focus
            name="name"
            maxLength={160}
            placeholder={tr('Sinh nhật của Mơ')}
            autoComplete="off"
            value={name}
            onChange={(e) => change('name', e.target.value)}
            aria-describedby={error?.field === 'name' ? errorId : undefined}
            aria-invalid={error?.field === 'name'}
          />
        </label>
        {error?.field === 'name' && issue}
      </div>
      <div className="pg-field">
        <label>
          <span>
            {tr('Việc cần làm')} <small>{tr('Có thể để trống · Mỗi dòng một việc')}</small>
          </span>
          <textarea
            name="tasks"
            rows={2}
            placeholder={tr('Chọn ngày') + '\n' + tr('Mời bạn bè')}
            value={tasks}
            onChange={(e) => change('tasks', e.target.value)}
            aria-describedby={error?.field === 'tasks' ? errorId : undefined}
            aria-invalid={error?.field === 'tasks'}
          />
        </label>
        {error?.field === 'tasks' && issue}
      </div>
      {!error?.field && issue}
      <button type="submit" className="primary-action">
        {tr('Tạo dự án')} <ArrowRight size={17} />
      </button>
      <small className="pg-store">
        <ShieldCheck size={15} />
        {tr('Không cần tài khoản. Dự án chỉ lưu trong trình duyệt này.')}
      </small>
      {(onCreate || onImport || onTemplates) && (
        <div className="pg-options">
          {onTemplates && (
            <button type="button" onClick={onTemplates}>
              <BookOpen size={17} />
              <span>{tr('Thư viện mẫu')}</span>
              <ChevronRight size={15} />
            </button>
          )}
          {onCreate && (
            <button
              type="button"
              onClick={(event) => {
                if (!tasks.trim()) return onCreate(name.trim())
                const result = quickPlan(tr.language, name, tasks)
                if ('field' in result) {
                  setError(result)
                  event.currentTarget.form
                    ?.querySelector<HTMLElement>('[name="' + result.field + '"]')
                    ?.focus()
                  return
                }
                onCreate(name.trim(), result.plan)
              }}
            >
              <CalendarDays size={17} />
              <span>{tr('Lên lịch và phân công')}</span>
              <ChevronRight size={15} />
            </button>
          )}
          {onImport && (
            <button type="button" onClick={onImport}>
              <FileUp size={17} />
              <span>{tr('Dùng kế hoạch từ AI hoặc tệp JSON')}</span>
              <ChevronRight size={15} />
            </button>
          )}
        </div>
      )}
    </form>
  )
}
