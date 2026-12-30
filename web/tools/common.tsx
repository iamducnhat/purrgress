import { useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { ArrowRight, Download, Info, Plus, X } from 'lucide-react'
import { temporaryTab } from '../../lib/browser-storage.ts'
import {
  checkPlan,
  keepToolPlan,
  changeTitle,
  namedTask,
  type ToolLang,
  type ToolId,
} from '../../lib/tool-plans.ts'
import type { ProjectPlan, PlanTask } from '../../lib/types.ts'
import type { View } from '../../lib/display.ts'

export type Context = { lang: ToolLang; id: ToolId; home: string; t: (en: string, vi: string) => string }
export type EditorProps = Context & { plan: ProjectPlan; update: Dispatch<SetStateAction<ProjectPlan>> }
export function revise(plan: ProjectPlan, task: PlanTask) {
  return {
    ...plan,
    tasks: plan.tasks.map((row) => (row.id === task.id ? task : row)),
    milestones: plan.milestones.map((m) =>
      m.taskIds.length === 1 &&
      m.taskIds[0] === task.id &&
      m.name === plan.tasks.find((row) => row.id === task.id)?.title
        ? { ...m, name: task.title, criteria: task.title }
        : m,
    ),
  }
}
export function ProjectName({ plan, update, t }: EditorProps) {
  return (
    <label className="edit-label">
      {t('Project name', 'Tên dự án')}
      <input
        maxLength={120}
        value={plan.project.name}
        onChange={(e) =>
          update({
            ...plan,
            project: { ...plan.project, name: e.target.value, objective: e.target.value },
          })
        }
      />
    </label>
  )
}
export function TaskName({
  task,
  onChange,
  onRemove,
  t,
}: Pick<Context, 't'> & { task: PlanTask; onChange: (next: PlanTask) => void; onRemove: () => void }) {
  return (
    <div className="task-title">
      <input
        aria-label={t('Task name', 'Tên công việc')}
        maxLength={160}
        value={task.title}
        onChange={(e) => onChange(changeTitle(task, e.target.value))}
      />
      <button className="icon-button" aria-label={t('Remove ', 'Xóa ') + task.title} onClick={onRemove}>
        <X size={17} />
      </button>
    </div>
  )
}
export function AddTask({ plan, update, t, dated = false }: EditorProps & { dated?: boolean }) {
  const [title, setTitle] = useState('')
  const input = useRef<HTMLInputElement>(null)
  function add() {
    if (!title.trim()) return
    const task = namedTask(title, plan.periods[0].id, plan.goals[0].id, 'item-' + crypto.randomUUID())
    if (dated) task.startDate = task.dueDate = plan.project.endDate
    update({ ...plan, tasks: [...plan.tasks, task] })
    setTitle('')
    input.current?.focus()
  }
  return (
    <div className="new-task">
      <input
        ref={input}
        maxLength={160}
        value={title}
        placeholder={t('New task', 'Việc mới')}
        aria-label={t('New task', 'Việc mới')}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.nativeEvent.isComposing) add()
        }}
      />
      <button onClick={add} disabled={!title.trim()}>
        <Plus size={16} />
        {t('Add', 'Thêm')}
      </button>
    </div>
  )
}
export function problem(plan: ProjectPlan, { t, lang }: Context) {
  if (!plan.project.name.trim()) return t('Give the project a name.', 'Đặt tên cho dự án.')
  if (!plan.tasks.length) return t('Add a task to begin.', 'Thêm ít nhất một việc.')
  if (plan.tasks.some((task) => !task.title.trim()))
    return t('Name each task or remove the blank row.', 'Điền tên công việc hoặc xóa dòng trống.')
  if (plan.people.some((person) => !person.name.trim()))
    return t('Add a name for each teammate.', 'Điền tên cho từng thành viên.')
  return checkPlan(plan, lang)
}
export function Keep(props: Context & { plan?: ProjectPlan; view?: View; error?: string }) {
  const { plan, view = 'list', t, home } = props
  const [storage, setStorage] = useState(false)
  const [busy, setBusy] = useState(false)
  const msg = props.error || (plan ? problem(plan, props) : '')
  const disabled = !plan || !!msg || busy
  function save() {
    if (!plan || disabled || temporaryTab) return
    setBusy(true)
    try {
      const { screen } = keepToolPlan(window.localStorage, plan, view)
      location.assign(home + '#' + screen)
    } catch {
      setStorage(true)
      setBusy(false)
    }
  }
  function download() {
    if (!plan || disabled) return
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(plan, null, 2)], { type: 'application/json' }),
    )
    const a = document.createElement('a')
    a.href = url
    a.download = 'purrgress-project.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 30000)
  }
  return (
    <>
      <a className="tool-jump" href="#tool">
        ↑ {t('Edit inputs', 'Sửa dữ liệu')}
      </a>
      <div className="tool-keep">
        <div aria-live="polite">
          {msg || storage ? (
            <p className="problem">
              <Info size={16} />
              {msg ||
                t(
                  'Couldn’t save in this browser. Download a JSON copy to keep your work.',
                  'Trình duyệt chưa lưu được. Tải tệp JSON để giữ lại công việc.',
                )}
            </p>
          ) : null}
          {temporaryTab ? (
            <small>
              {t(
                'Temporary tab. Download a copy to keep your work.',
                'Tab tạm thời. Tải tệp để giữ lại công việc.',
              )}
            </small>
          ) : (
            <small>
              {t(
                'Saving creates a new project in this browser. Your other projects stay as they are.',
                'Khi bạn lưu, dự án mới sẽ nằm trong trình duyệt này. Các dự án khác được giữ nguyên.',
              )}
            </small>
          )}
        </div>
        <div className="tool-actions">
          <button onClick={download} disabled={disabled}>
            <Download size={16} />
            {t('Download JSON', 'Tải JSON')}
          </button>
          {!temporaryTab && (
            <button className="primary" onClick={save} disabled={disabled}>
              {t('Save and open project', 'Lưu và mở dự án')}
              <ArrowRight size={17} />
            </button>
          )}
        </div>
      </div>
    </>
  )
}
export function formatDate(date: string, lang: ToolLang) {
  const d = new Date(date + 'T00:00:00Z')
  return Number.isNaN(d.getTime())
    ? '—'
    : d.toLocaleDateString(lang === 'vi' ? 'vi-VN' : 'en-GB', {
        day: 'numeric',
        month: 'short',
        timeZone: 'UTC',
      })
}
