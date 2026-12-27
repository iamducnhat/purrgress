'use client'

import { useLanguage } from '@/components/Language'
import { feedback, type Feedback } from '@/lib/i18n'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Braces,
  Check,
  ChevronDown,
  CircleAlert,
  Download,
  FileJson2,
  FileUp,
  FileText,
  MessagesSquare,
  Undo2,
  Workflow,
  X,
} from 'lucide-react'
import type { PlanIssue, ProjectPlan, ValidationResult } from '@/lib/types'
import { examplePlan } from '@/lib/example-language'
import studio from '@/contracts/examples/studio.json'
import solo from '@/contracts/examples/solo.json'
import schema from '@/contracts/project-plan.v1.schema.json'
import extended from '@/contracts/project-plan.v1.1.schema.json'
import tracking from '@/contracts/examples/tracking.json'
import { fromAnswer, parseProjectPlanJson, sourceRange } from '@/lib/plan-validation'
import type { Brief } from '@/lib/intake'
import { repairText, briefChanges } from '@/lib/external'
import { ConnectAgent } from './Agent'
import { HostedAgent } from '../HostedTools'
import { measure } from '@/lib/hosted/usage'
import { readPlanFile } from './QuickImport'
import { CopyPrompt, download } from '../Files'
import { periodLabel } from '../board/board-logic'

type Props = {
  initialFilename?: string
  source: string
  setSource: (value: string) => void
  onBack: () => void
  onValid: (value: ProjectPlan, notes: string[]) => void
  brief?: Brief | null
  prompt: string
}

const referenceFiles = [
  ['Cá nhân · 1 tuần', 'solo.json', solo],
  ['Nhóm · 3 sprint', 'studio.json', studio],
  ['Việc con · 4 kỳ', 'tracking.json', tracking],
  ['Cấu trúc tệp 1.1', 'project-plan.v1.1.schema.json', extended],
  ['Cấu trúc tệp 1.0', 'project-plan.v1.schema.json', schema],
] as const

function ImportGuide({ prompt }: { prompt: string }) {
  const tr = useLanguage()
  return (
    <aside className="pt-import-guide" id="ai-guide" tabIndex={-1}>
      <section>
        <div className="pt-side-title">
          <MessagesSquare size={18} />
          <h2>{tr('Nhờ AI tạo tệp JSON')}</h2>
        </div>
        <ol className="pt-how">
          <li>
            <span>1</span>
            {tr('Chép hướng dẫn vào cuộc trò chuyện với AI bạn dùng.')}
          </li>
          <li>
            <span>2</span>
            {tr('Mô tả dự án, trả lời câu hỏi rồi lấy tệp JSON.')}
          </li>
          <li>
            <span>3</span>
            {tr('Thả tệp hoặc dán kết quả vào đây để duyệt.')}
          </li>
        </ol>
        <CopyPrompt text={prompt} />
        <button
          type="button"
          className="pt-link pg-paste"
          onClick={() => {
            const area = document.getElementById('pt-json')
            area?.focus({ preventScroll: true })
            area?.scrollIntoView({ block: 'center' })
          }}
        >
          {tr('Dán câu trả lời của AI')} <ArrowRight size={15} />
        </button>
        {process.env.NEXT_PUBLIC_PURRGRESS_STATIC !== '1' && <ConnectAgent />}
      </section>
      {process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1' && <HostedAgent />}
      <section>
        <div className="pt-side-title">
          <FileText size={17} />
          <h2>{tr('Tệp tham khảo')}</h2>
        </div>
        <div className="pt-files">
          {referenceFiles.map(([label, name, file]) => (
            <button
              key={name}
              className="download-line"
              type="button"
              onClick={() =>
                download(
                  'project' in file ? examplePlan(file as ProjectPlan, tr.language) : file,
                  name,
                )
              }
            >
              {tr.message(label)}
              <span>
                {name.endsWith('.schema.json') ? 'schema.json' : name}
                <Download size={14} />
              </span>
            </button>
          ))}
        </div>
      </section>
    </aside>
  )
}

function Summary({ plan }: { plan: ProjectPlan }) {
  const tr = useLanguage()
  const links = plan.tasks.reduce((sum, t) => sum + t.dependsOn.length, 0)
  return (
    <div className="pt-import-result" role="status">
      <Check size={18} />
      <div>
        <strong>{plan.project.name}</strong>
        <p>
          {' '}
          {tr(
            '{0} · {1} kỳ · {2} việc ·',
            periodLabel(plan.project.startDate, plan.project.endDate, tr.language),
            plan.periods.length,
            plan.tasks.length,
          )}{' '}
          {plan.people.length ? tr('{0} người', plan.people.length) : tr('Cá nhân')}
        </p>
      </div>
      <span>
        <Workflow size={16} /> {tr('{0} liên kết', links)}{' '}
      </span>
    </div>
  )
}

export default function ImportPlan({
  initialFilename,
  source,
  setSource,
  onBack,
  onValid,
  brief,
  prompt,
}: Props) {
  const tr = useLanguage()
  const [validation, setValidation] = useState<{ value: string; result: ValidationResult } | null>(
    null,
  )
  const [failed, setFailed] = useState('')
  const [cursor, setCursor] = useState<Feedback>('')
  const [previous, setPrevious] = useState<{ text: string; name: string } | null>(null)
  const [dragging, setDragging] = useState(false)
  const [pending, setPending] = useState(false)
  const [filename, setFilename] = useState(initialFilename ?? '')
  const input = useRef<HTMLInputElement>(null)
  const area = useRef<HTMLTextAreaElement>(null)
  const seq = useRef(0)
  const payload = source.trim()
  const result = validation?.value === source ? validation.result : null
  const errors = result?.issues.filter((i) => i.severity === 'error') ?? []
  const warnings = result?.issues.filter((i) => i.severity === 'warning') ?? []
  const items = errors.length ? errors : warnings
  // Only a schema-checked plan can have an unknown task. Look up titles once
  // per such result, never on keystrokes or once per broken reference.
  const taskTitles = useMemo(() => {
    if (!result?.issues.some((i) => i.code === 'unknown_task' && i.path.startsWith('/tasks/')))
      return
    const plan = JSON.parse(source) as ProjectPlan
    return plan.tasks.map((task) => task.title)
  }, [result, source])
  function issueTitle(issue: PlanIssue) {
    const hit = issue.code === 'unknown_task' && /^\/tasks\/(\d+)\/dependsOn\/\d+$/.exec(issue.path)
    const title = hit && taskTitles?.[Number(hit[1])]
    if (title) return tr('“{0}” đang chờ một việc không có trong tệp.', title)
    return tr.issue(issue.message)
  }
  const changes = result?.plan && brief ? briefChanges(brief, result.plan, tr) : []
  const block = errors.some((i) => i.code === 'invalid_json') ? fromAnswer(source) : null

  useEffect(() => {
    if (result || !payload || pending) return
    const timer = window.setTimeout(
      () => setValidation({ value: source, result: parseProjectPlanJson(source) }),
      420,
    )
    return () => window.clearTimeout(timer)
  }, [source, payload, pending, result])
  function change(text: string, name = '') {
    seq.current++
    setFailed('')
    setCursor('')
    setSource(text)
    setPending(false)
    setFilename(name)
    setPrevious(null)
  }
  function replace(text: string, name = '') {
    const before = { text: source, name: filename }
    change(text, name)
    if (source && text !== source) setPrevious(before)
    setValidation(text.trim() ? { value: text, result: parseProjectPlanJson(text) } : null)
  }

  async function read(files: FileList | null) {
    if (!files?.length) return
    const request = ++seq.current
    setDragging(false)
    setFailed('')
    setPending(true)
    try {
      const file = await readPlanFile(files)
      if (request === seq.current) replace(file.text, file.filename)
    } catch (e) {
      if (request === seq.current) {
        if (process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1') measure('problem', 'read')
        setFailed(e instanceof Error ? e.message : 'Thử lại với tệp JSON khác.')
      }
    } finally {
      if (request === seq.current) setPending(false)
    }
  }
  function check() {
    const checked = result ?? parseProjectPlanJson(source)
    setValidation({ value: source, result: checked })
    if (checked.plan) onValid(checked.plan, briefChanges(brief ?? null, checked.plan, tr))
  }

  function jump(issue: PlanIssue) {
    const element = area.current
    if (!element) return
    element.focus()
    const at = sourceRange(element.value, issue)
    if (!at) {
      setCursor(feedback('Kiểm tra cú pháp trong ô JSON.'))
      return
    }
    element.setSelectionRange(at.from, at.to)
    const lineHeight = parseFloat(getComputedStyle(element).lineHeight) || 21
    element.scrollTop = Math.max(0, (at.line - 1) * lineHeight - element.clientHeight / 2)
    element.scrollIntoView({ block: 'nearest' })
    setCursor(
      issue.code === 'schema_required'
        ? feedback('Dòng {0} · Bổ sung trường còn thiếu trong mục này', at.line)
        : feedback('Dòng {0}', at.line),
    )
  }

  return (
    <div className="pt-import">
      <section
        className="pt-import-main"
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes('Files')) {
            e.preventDefault()
            setDragging(true)
          }
        }}
        onDragLeave={(e) => {
          if (!(e.relatedTarget instanceof Node) || !e.currentTarget.contains(e.relatedTarget))
            setDragging(false)
        }}
        onDrop={(e) => {
          if (e.dataTransfer.files.length) {
            e.preventDefault()
            setDragging(false)
            void read(e.dataTransfer.files)
          }
        }}
      >
        <div className="pt-import-title">
          <h1>{tr('Nhập dự án')}</h1>
          <a
            className="pt-link"
            href="#ai-guide"
            onClick={(event) => {
              event.preventDefault()
              const guide = document.getElementById('ai-guide')
              guide?.focus({ preventScroll: true })
              guide?.scrollIntoView({ block: 'start' })
            }}
          >
            {tr('Nhờ AI tạo tệp JSON')}
          </a>
        </div>
        <p className="pt-hint">
          {tr(
            'Bạn đã có kế hoạch? Chọn tệp JSON hoặc dán nội dung bên dưới. Bạn có thể sửa từng việc trước khi lưu.',
          )}
        </p>
        <input
          hidden
          ref={input}
          type="file"
          accept=".json,application/json"
          aria-label={tr('Tệp JSON')}
          onChange={(e) => {
            void read(e.target.files)
            e.target.value = ''
          }}
        />
        <button
          className="drop-area pt-drop"
          data-over={dragging}
          onClick={() => input.current?.click()}
          type="button"
        >
          <span className="pt-drop-art" aria-hidden="true">
            <i />
            <i />
            {filename ? <FileJson2 size={28} /> : <FileUp size={28} />}
          </span>
          <span>
            <strong>{pending ? tr('Đang đọc tệp…') : filename || tr('Chọn tệp JSON')}</strong>{' '}
            <small>
              {dragging
                ? tr('Thả để đọc tệp')
                : filename
                  ? tr('Chọn tệp khác')
                  : tr('hoặc thả tệp vào đây')}{' '}
              {tr('· UTF-8 · Tối đa 2 MiB')}
            </small>
          </span>
        </button>
        {failed && (
          <div role="alert" className="form-error issues">
            {tr.message(failed)}
            {payload && (
              <button type="button" className="pt-link" onClick={() => setFailed('')}>
                {tr('Giữ nội dung trước')}
              </button>
            )}
          </div>
        )}
        <div className="pt-json-top">
          <label htmlFor="pt-json">
            <Braces size={16} />
            {tr('Nội dung JSON')}
          </label>
          {previous ? (
            <button
              type="button"
              className="pt-link"
              onClick={() => change(previous.text, previous.name)}
            >
              <Undo2 size={14} />
              {tr('Hoàn tác')}
            </button>
          ) : source ? (
            <button type="button" className="pt-link" onClick={() => replace('')}>
              <X size={14} />
              {tr('Xóa nội dung')}
            </button>
          ) : (
            <button
              type="button"
              className="pt-link"
              onClick={() =>
                replace(JSON.stringify(examplePlan(studio as ProjectPlan, tr.language), null, 2))
              }
            >
              {tr('Thử với tệp mẫu')}
            </button>
          )}
        </div>
        <div className="pt-json-editor">
          <textarea
            ref={area}
            id="pt-json"
            className="pt-json-area"
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            aria-invalid={!!errors.length}
            wrap="off"
            placeholder={tr(
              'Dán JSON vào đây\n\n{\n  "schemaVersion": "1.0",\n  "project": { … }\n}',
            )}
            value={source}
            rows={8}
            onChange={(e) => change(e.target.value)}
          />
          {payload && (
            <div className="pt-json-meta" role="status">
              <span>
                {tr.message(cursor) ||
                  (pending
                    ? tr('Đang đọc…')
                    : !result
                      ? tr('Đang kiểm tra…')
                      : errors.length
                        ? tr('Cần kiểm tra')
                        : tr('JSON hợp lệ'))}
              </span>
              <span>{tr('{0} ký tự', source.length.toLocaleString(tr.language))}</span>
            </div>
          )}
        </div>
        {block && (
          <div className="pt-take-json">
            <span>{tr('Câu trả lời có cả phần giải thích. Bạn có thể tách riêng JSON.')}</span>
            <button className="pt-quiet" type="button" onClick={() => replace(block)}>
              {tr('Tách JSON')}
            </button>
          </div>
        )}
        {!failed && !!items.length && (
          <section
            className={'issues pt-problems' + (errors.length ? ' form-error' : ' gentle')}
            role={errors.length ? 'alert' : 'status'}
          >
            <h2>
              <CircleAlert size={16} />
              {errors.length
                ? tr('Cần sửa {0} lỗi trước khi tiếp tục', errors.length)
                : tr('Kiểm tra lại lịch')}
            </h2>
            {items.slice(0, 10).map((issue, i) => (
              <button type="button" key={i} onClick={() => jump(issue)}>
                <span>
                  {issueTitle(issue)}
                  {issue.path && <code className="pg-issue-path">{issue.path}</code>}
                </span>
                <ArrowUpRight size={14} />
              </button>
            ))}
            {items.length > 10 && (
              <p>
                {tr('Còn {0} mục. Hãy sửa những dòng trên rồi kiểm tra lại.', items.length - 10)}
              </p>
            )}
          </section>
        )}
        {!failed && !block && errors.length > 0 && (
          <details className="pt-repair">
            <summary>
              {tr('Nhờ AI sửa tệp')} <ChevronDown size={16} />
            </summary>
            <p>
              {tr(
                'Dán danh sách lỗi vào cuộc trò chuyện đã tạo tệp. Nội dung chép chỉ gồm yêu cầu sửa và tối đa 20 lỗi.',
              )}
            </p>
            <CopyPrompt
              text={repairText(errors, tr)}
              title={tr('Chép yêu cầu sửa')}
              filename="purrgress-fix.txt"
            />
          </details>
        )}
        {result?.plan && !failed && <Summary plan={result.plan} />}
        {!failed && changes.length > 0 && (
          <div className="issues gentle pt-differences" role="status">
            <strong>{tr('Tệp khác với thông tin bạn đã nhập')}</strong>
            <ul>
              {changes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
            <p>{tr('Bạn vẫn có thể xem trước và chỉnh lại trên bảng.')}</p>
          </div>
        )}
        <div className="pt-step-end">
          <button className="pt-link" type="button" onClick={onBack}>
            <ArrowLeft size={16} />
            {tr('Quay lại')}
          </button>
          <button
            className="primary-action"
            type="button"
            disabled={!payload || pending || !!failed || !!errors.length}
            onClick={check}
          >
            {tr('Xem trước dự án')}
            <ArrowRight size={16} />
          </button>
        </div>
      </section>
      <ImportGuide prompt={prompt} />
    </div>
  )
}
