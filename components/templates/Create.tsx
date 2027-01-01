import FocusPanel from '../board/FocusPanel'
import { useMemo, useState, useRef } from 'react'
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
import { readTasks, taskCandidate, quickPlan } from '@/lib/quick-plan'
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
  const tick = useRef(0)
  const [reading, busy] = useState(false)
  function leave() {
    tick.current++
    busy(false)
    hint('')
    set('choose')
    select(undefined)
  }
  const hasProjects =
    boards.entries.length > 0 ||
    boards.cloud.info?.projects.some((p) => !p.archived && ['owner', 'editor'].includes(p.role))
  const candidate = useMemo(() => {
    const raw = mode === 'import' ? text : mode === 'project' ? tasks : ''
    const value = taskCandidate(raw, true)
    if (!value) return
    const parsed = readTasks(t.language, value.text)
    if ('message' in parsed) return { error: parsed.message }
    return {
      value,
      total: parsed.items.length,
      done: parsed.items.some((item) => item.status === 'done'),
    }
  }, [mode, text, tasks, t.language])
  const tabs = [
    { value: 'project', icon: FilePlus2, label: t('Dự án mới') },
    { value: 'existing', icon: FolderOpen, label: t('Từ dự án có sẵn') },
    { value: 'workflow', icon: GitFork, label: t('Quy trình hoặc bộ quy trình') },
    { value: 'import', icon: FileJson, label: t('Dán danh sách hoặc mở tệp') },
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
      if (candidate?.error) return hint(candidate.error)
      if (candidate?.value) {
        const result = quickPlan(
          t.language,
          (candidate.value.heading || t('Dự án mới')).slice(0, 120),
          candidate.value.text,
        )
        if ('message' in result) return hint(result.message)
        start(projectTemplate(result.plan, ''))
        return
      }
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
    const readAt = ++tick.current
    busy(false)
    paste('')
    if (file.size > 2 * 1024 * 1024) {
      hint(t('Chọn tệp mẫu hoặc dự án Purrgress hợp lệ.'))
      return
    }
    try {
      busy(true)
      const content = await file.text()
      if (readAt !== tick.current) return
      paste(content)
      hint('')
    } catch {
      if (readAt === tick.current) hint(t('Chọn tệp mẫu hoặc dự án Purrgress hợp lệ.'))
    } finally {
      if (readAt === tick.current) busy(false)
    }
  }
  return (
    <div className="hub-make">
      <h1>{t('Tạo mẫu')}</h1>
      <div className="hub-paths">
        {tabs
          .filter((x) => x.value !== 'existing' || hasProjects)
          .map(({ value, icon: Icon, label }) => (
            <button
              key={value}
              type="button"
              aria-haspopup={value === 'workflow' ? undefined : 'dialog'}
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
        <FocusPanel title={tabs.find((x) => x.value === mode)!.label} back={leave} close={leave}>
          <section className="hub hub-sheet-body hub-panel">
            {mode === 'existing' && (
              <>
                <ChooseBoard {...boards} choose={select} empty={t('Chọn dự án')} />
                <p>
                  {t(
                    'Mẫu thay tên thành viên bằng biến. Kiểm tra mô tả và ghi chú trước khi chia sẻ.',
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
                  className="pt-quiet hub-drop hub-translation-upload"
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault()
                    void read(e.dataTransfer.files[0])
                  }}
                >
                  <FileJson size={16} />
                  <span>{t('Chọn tệp')}</span>
                  <small>JSON · TXT · MD</small>
                  <input
                    type="file"
                    accept=".json,.txt,.md,application/json,text/plain,text/markdown"
                    onChange={(e) => {
                      void read(e.currentTarget.files?.[0])
                      e.currentTarget.value = ''
                    }}
                  />
                </label>
                <label className="field">
                  <span>{t('Danh sách hoặc kế hoạch')}</span>
                  <textarea
                    value={text}
                    rows={6}
                    spellCheck={false}
                    onChange={(e) => {
                      tick.current++
                      busy(false)
                      hint('')
                      paste(e.target.value)
                    }}
                  />
                </label>
              </>
            )}
            {candidate?.value && (
              <small role="status">
                {t('{0} việc', candidate.total)}
                {candidate.done && <> · {t('Mẫu mới bắt đầu từ 0%.')}</>}
              </small>
            )}
            {error && <p role="alert">{error}</p>}
            <button
              type="button"
              className="primary-action"
              disabled={
                mode === 'existing'
                  ? !board
                  : mode === 'import'
                    ? reading || !text.trim()
                    : !name.trim() || !tasks.trim()
              }
              onClick={next}
            >
              {reading ? t('Đang tải…') : candidate?.value ? t('Tạo từ danh sách') : t('Tiếp tục')}
              <ArrowRight size={16} />
            </button>
          </section>
        </FocusPanel>
      )}
    </div>
  )
}
