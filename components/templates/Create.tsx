import { useState } from 'react'
import { TemplateAgent } from '../planning/Assistant'
import { ArrowRight, FileJson, FilePlus2, GitFork, FolderOpen } from 'lucide-react'
import { useLanguage } from '../Language'
import {
  procedureTemplate,
  parseTemplate,
  projectTemplate,
  shareDraft,
  type Template,
} from '@/lib/templates'
import { parseProjectPlanJson } from '@/lib/plan-validation'
import { quickPlan } from '@/lib/quick-plan'
import { newProcedure } from '../workflow/Builder'
import { ChooseBoard, type Boards, type Destination } from './ChooseBoard'
import { hubError } from './Common'

export function Create({
  boards,
  start,
  initial,
}: {
  boards: Boards
  start: (d: Template) => void
  initial: 'choose' | 'import'
}) {
  const t = useLanguage()
  const [mode, set] = useState<'choose' | 'import' | 'project' | 'existing'>(initial)
  const [name, rename] = useState('')
  const [tasks, type] = useState('')
  const [board, select] = useState<Destination>()
  const [text, paste] = useState('')
  const [error, hint] = useState('')
  const tabs = [
    { value: 'project', icon: FilePlus2, label: t('Dự án mới') },
    { value: 'existing', icon: FolderOpen, label: t('Từ dự án có sẵn') },
    { value: 'workflow', icon: GitFork, label: t('Quy trình hoặc bộ quy trình') },
    { value: 'import', icon: FileJson, label: t('Nhập JSON') },
  ] as const
  function next() {
    if (mode === 'existing' && board) start(shareDraft(board.plan, (i) => t('Thành viên {0}', i)))
    if (mode === 'project') {
      const result = quickPlan(t.language, name, tasks)
      if ('message' in result) {
        hint(result.message)
        return
      }
      start(projectTemplate(result.plan, ''))
    }
    if (mode === 'import') {
      const source = text.trim()
      try {
        start(parseTemplate(source))
      } catch (e) {
        const result = parseProjectPlanJson(source)
        if (result.plan) start(shareDraft(result.plan, (i) => t('Thành viên {0}', i)))
        else
          hint(
            e instanceof Error &&
              [
                'plan',
                'procedure',
                'field',
                'target',
                'choices',
                'default',
                'placeholder',
              ].includes(e.message)
              ? hubError(t, e)
              : t('Chọn tệp mẫu hoặc dự án Purrgress hợp lệ.'),
          )
      }
    }
  }
  async function read(file?: File) {
    if (!file) return
    if (file.size > 2 * 1024 * 1024) {
      hint(t('Chọn tệp mẫu hoặc dự án Purrgress hợp lệ.'))
      return
    }
    try {
      paste(await file.text())
      hint('')
    } catch {
      hint(t('Chọn tệp mẫu hoặc dự án Purrgress hợp lệ.'))
    }
  }
  return (
    <div className="hub-make">
      <h1>{t('Tạo mẫu')}</h1>
      <div className="hub-paths">
        {tabs.map(({ value, icon: Icon, label }) => (
          <button
            key={value}
            type="button"
            aria-pressed={mode === value}
            onClick={() => {
              hint('')
              if (value === 'workflow') start(procedureTemplate(newProcedure(t), t.language, ''))
              else {
                set(value)
                select(undefined)
              }
            }}
          >
            <Icon size={23} />
            <span>{label}</span>
            <ArrowRight size={16} />
          </button>
        ))}
      </div>
      <TemplateAgent importDoc={() => set('import')} />
      {mode !== 'choose' && (
        <section className="hub-paper hub-panel">
          {mode === 'existing' && (
            <>
              <ChooseBoard {...boards} choose={select} empty={t('Chọn dự án')} />
              <p>
                {t(
                  'Tên thành viên sẽ thành biến. Hãy kiểm tra phần mô tả và các ghi chú trước khi chia sẻ.',
                )}
              </p>
            </>
          )}
          {mode === 'project' && (
            <>
              <label className="field">
                <span>{t('Tên dự án')}</span>
                <input maxLength={120} value={name} onChange={(e) => rename(e.target.value)} />
              </label>
              <label className="field">
                <span>{t('Mỗi dòng một việc')}</span>
                <textarea rows={6} value={tasks} onChange={(e) => type(e.target.value)} />
              </label>
            </>
          )}
          {mode === 'import' && (
            <>
              <label
                className="field hub-drop"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault()
                  void read(e.dataTransfer.files[0])
                }}
              >
                <span>{t('Thả tệp mẫu hoặc dự án vào đây')}</span>
                <input
                  type="file"
                  accept=".json,application/json"
                  onChange={(e) => void read(e.currentTarget.files?.[0])}
                />
              </label>
              <label className="field">
                <span>{t('Dán JSON')}</span>
                <textarea
                  value={text}
                  rows={6}
                  spellCheck={false}
                  onChange={(e) => paste(e.target.value)}
                />
              </label>
            </>
          )}
          {error && <p role="alert">{error}</p>}
          <button
            type="button"
            className="primary-action"
            disabled={
              mode === 'existing'
                ? !board
                : mode === 'import'
                  ? !text.trim()
                  : !name.trim() || !tasks.trim()
            }
            onClick={next}
          >
            {t('Tiếp tục')}
            <ArrowRight size={16} />
          </button>
        </section>
      )}
    </div>
  )
}
