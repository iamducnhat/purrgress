'use client'

import { useListLinks } from './ListLinks'
import { BackButton } from '../Navigation'
import { useLanguage } from '@/components/Language'
import { feedback, type Feedback } from '@/lib/i18n'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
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
  ListChecks,
  LockKeyhole,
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
import { taskCandidate, quickPlan, readTasks } from '@/lib/quick-plan'
import type { Brief } from '@/lib/intake'
import { repairText, briefChanges } from '@/lib/external'
import { ConnectAgent } from './Agent'
import { HostedAgent } from '../HostedTools'
import { measure } from '@/lib/hosted/usage'
import { readPlanFile } from '@/lib/plan-file'
import { CopyPrompt, download } from '../Files'
import { periodLabel } from '../board/board-logic'

type Props = {
  initialFilename?: string
  listName?: string
  setListName: (name?: string) => void
  listOrder?: number[]
  setListOrder: (order?: number[]) => void
  source: string
  setSource: (value: string, newFile?: boolean) => void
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
    <div className="pt-import-guide">
      <section>
        <div className="pt-side-title">
          <MessagesSquare size={18} />
          <h2>{tr('Nhờ AI tạo tệp JSON')}</h2>
        </div>
        <ol className="pt-how">
          <li>
            <span>1</span>
            {tr('Chép hướng dẫn vào cuộc trò chuyện với AI bạn dùng.')}{' '}
            {tr('Ứng dụng AI nhận phần bạn dán và lưu theo chính sách riêng.')}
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
    </div>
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
  listName,
  setListName,
  listOrder,
  setListOrder,
  source,
  setSource,
  onBack,
  onValid,
  brief,
  prompt,
}: Props) {
  const tr = useLanguage()
  const [validation, setValidation] = useState<{ value: string; result: ValidationResult } | null>(
    () => (source.trim() ? { value: source, result: parseProjectPlanJson(source) } : null),
  )
  const [failed, setFailed] = useState('')
  const [cursor, setCursor] = useState<Feedback>('')
  const [previous, setPrevious] = useState<{
    text: string
    name: string
    listName?: string
    listOrder?: number[]
  } | null>(null)
  const [dragging, setDragging] = useState(false)
  const [pending, setPending] = useState(false)
  const [filename, setFilename] = useState(initialFilename ?? '')
  const [jsonOnly, setJsonOnly] = useState(false)
  const [listError, setListError] = useState('')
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
  const alternative = useMemo(() => {
    if (!result || result.plan || !result.issues.some((i) => i.code === 'invalid_json')) return null
    const block = fromAnswer(source)
    if (block) return { block }
    const found = taskCandidate(source, true)
    if (!found) return null
    const parsed = readTasks(tr.language, found.text)
    if ('message' in parsed) return { list: { ...found, error: parsed.message, count: 0, done: 0 } }
    return {
      list: {
        ...found,
        preview: parsed.items,
        error: '',
        count: parsed.items.length,
        done: parsed.items.filter((item) => item.status === 'done').length,
      },
    }
  }, [result, source, tr.language])
  const block = alternative?.block
  const list = alternative?.list
  const asList = !!list && !jsonOnly
  const order = useListLinks(asList && !list.error ? list.text : '', tr, pending, {
    values: listOrder,
    change: setListOrder,
  })
  const sample = tr('[x] Chọn công ty\nĐọc 20 trang báo cáo\nLàm slide sau khi đọc xong báo cáo')
  const preview = list && 'preview' in list ? list.preview : []
  const asData =
    jsonOnly || (!!payload && !list && /^[{\[]/.test(payload) && !/^\[[ xX]\]/.test(payload))
  const name =
    listName ??
    (
      brief?.name.trim() ||
      list?.heading ||
      filename.replace(/\.[^.]+$/, '') ||
      tr('Dự án mới')
    ).slice(0, 160)

  function createFromList() {
    if (!list || pending || failed || list.error) return
    const checked = quickPlan(tr.language, name, list.text, brief)
    if ('message' in checked) {
      setListError(checked.message)
      return
    }
    setListName(checked.plan.project.name)
    const linked = order.apply(checked.plan)
    onValid(linked, briefChanges(brief ?? null, linked, tr))
  }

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
    setListError('')
    if (!text || name || !source) {
      setJsonOnly(false)
      setListName(undefined)
    }
    if (text !== source || name) setListOrder(undefined)
    setSource(text, !!name)
    setPending(false)
    setFilename(name)
    setPrevious(null)
  }
  function replace(text: string, name = '') {
    const before = { text: source, name: filename, listName, listOrder }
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
        setFailed(e instanceof Error ? e.message : 'Chọn tệp JSON, Markdown hoặc TXT.')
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
      <BackButton onBack={onBack} disabled={pending} />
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
          <h1>{tr('Nhập kế hoạch')}</h1>
        </div>
        <p className="pt-hint">
          {tr(
            'Dán công việc, mỗi dòng một việc. Dấu tích cũ sẽ được giữ. Bạn có thể sửa trước khi lưu.',
          )}
        </p>
        <input
          hidden
          ref={input}
          type="file"
          accept=".json,.md,.markdown,.txt,application/json,text/markdown,text/plain"
          aria-label={tr('Chọn tệp')}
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
            <strong>{pending ? tr('Đang đọc tệp…') : filename || tr('Chọn tệp')}</strong>{' '}
            <small>
              {dragging
                ? tr('Thả để đọc tệp')
                : filename
                  ? tr('Chọn tệp khác')
                  : tr('hoặc thả tệp vào đây')}{' '}
              <span>· {tr('Tối đa 2 MB')}</span>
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
            {!asData ? <ListChecks size={16} /> : <Braces size={16} />}
            {asData ? tr('Nội dung JSON') : tr('Danh sách hoặc kế hoạch')}
          </label>
          {previous ? (
            <button
              type="button"
              className="pt-link"
              onClick={() => {
                change(previous.text, previous.name)
                setListName(previous.listName)
                setListOrder(previous.listOrder)
              }}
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
            <button type="button" className="pt-link" onClick={() => replace(sample)}>
              {tr('Thử danh sách mẫu')}
            </button>
          )}
        </div>
        <div className="pt-json-editor">
          <textarea
            ref={area}
            id="pt-json"
            className="pt-json-area"
            data-short-list={(list && list.count <= 5 && !list.error) || undefined}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            aria-invalid={asList ? !!list?.error : !!errors.length}
            aria-describedby={asList && !failed ? 'pt-list-suggestion' : undefined}
            wrap={asData ? 'off' : 'soft'}
            placeholder={sample}
            value={source}
            rows={8}
            onChange={(e) => {
              const value = e.target.value
              change(value)
              if ((e.nativeEvent as InputEvent).inputType === 'insertFromPaste') {
                setJsonOnly(false)
                setValidation(value.trim() ? { value, result: parseProjectPlanJson(value) } : null)
              }
            }}
          />
          {payload && (
            <div className="pt-json-meta" role="status">
              <span>
                {list && jsonOnly ? (
                  <button
                    type="button"
                    className="pt-link"
                    onClick={() => {
                      setJsonOnly(false)
                      setCursor('')
                    }}
                  >
                    {tr('Dùng danh sách')}
                  </button>
                ) : (
                  tr.message(cursor) ||
                  (pending
                    ? tr('Đang đọc…')
                    : !result
                      ? tr('Đang kiểm tra…')
                      : asList && list && !list.error
                        ? tr('{0}/{1} đã xong', list.done, list.count)
                        : errors.length
                          ? tr('Cần kiểm tra')
                          : tr('Đã đọc kế hoạch'))
                )}
              </span>
              <span>{tr('{0} ký tự', source.length.toLocaleString(tr.language))}</span>
            </div>
          )}
        </div>
        {list && asList && !failed && (
          <form
            className="pg-list-import"
            onSubmit={(event) => {
              event.preventDefault()
              createFromList()
            }}
          >
            <div id="pt-list-suggestion" role="status">
              <ListChecks size={19} aria-hidden />
              <strong>
                {list.error || tr('Tạo dự án từ {0} việc trong danh sách này?', list.count)}
              </strong>
            </div>
            {!list.error && (
              <label className="field">
                <span>{tr('Tên dự án')}</span>
                <input
                  type="text"
                  maxLength={160}
                  value={name}
                  autoComplete="off"
                  placeholder={tr('Sinh nhật của Mơ')}
                  onChange={(e) => {
                    setListName(e.target.value)
                    setListError('')
                  }}
                  disabled={pending}
                />
              </label>
            )}
            {brief && !list.error && (
              <p>
                {tr(
                  'Các việc sẽ nằm trong kỳ đầu tiên. Bạn có thể phân công và đổi kỳ khi xem trước.',
                )}
              </p>
            )}
            {order.field}
            {listError && (
              <p className="form-error" role="alert">
                {listError}
              </p>
            )}
            <div className="pg-list-actions">
              {!list.error && (
                <button className="primary-action" type="submit" disabled={pending}>
                  {tr('Xem trước dự án')} <ArrowRight size={16} />
                </button>
              )}
              <button
                className="pt-link"
                type="button"
                disabled={pending}
                onClick={() => {
                  area.current?.focus()
                }}
              >
                {tr('Chỉnh nội dung')}
              </button>
            </div>
          </form>
        )}
        {block && (
          <div className="pt-take-json">
            <span>{tr('Câu trả lời có cả phần giải thích. Bạn có thể tách riêng JSON.')}</span>
            <button className="pt-quiet" type="button" onClick={() => replace(block)}>
              {tr('Tách JSON')}
            </button>
          </div>
        )}
        {!asList && !failed && !!items.length && (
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
        {!asList && !failed && !block && errors.length > 0 && (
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
        {!asList && (
          <div className="pt-step-end">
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
        )}
      </section>
      <aside className="sr-import-aside">
        {asList && list && preview.length > 0 ? (
          <section className="sr-list-preview">
            <h2>{tr('Khi đưa lên bảng')}</h2>
            <p>{tr('{0}/{1} đã xong', list.done, list.count)}</p>
            <ol>
              {preview.slice(0, 7).map((t, i) => {
                const link = order.links.find((link) => link.after === i)
                return (
                  <li key={i}>
                    {t.status === 'done' ? (
                      <Check size={16} />
                    ) : link ? (
                      <LockKeyhole size={16} aria-hidden />
                    ) : (
                      <i />
                    )}
                    <span>
                      {t.status === 'done' ? <s>{t.title}</s> : t.title}
                      {link && <small className="pg-waits-for">{tr('Chờ “{0}”', link.first)}</small>}
                    </span>
                  </li>
                )
              })}
            </ol>
            {preview.length > 7 && <small>{tr('Còn {0} việc khác', preview.length - 7)}</small>}
          </section>
        ) : (
          !asData && (
            <section className="sr-list-preview">
              <h2>{tr('Đã có sẵn kế hoạch?')}</h2>
              <p>
                {tr(
                  'Bạn có thể dán câu trả lời của AI, ghi chú của nhóm hoặc chọn tệp đã tải từ Purrgress.',
                )}
              </p>
            </section>
          )
        )}
        <details className="pg-advanced-import" id="ai-guide">
          <summary>
            {tr('Dùng AI và định dạng tệp')}
            <ChevronDown size={15} />
          </summary>
          <p>{tr('Đọc tệp JSON, Markdown và TXT ở dạng UTF-8.')}</p>
          {list && (
            <button
              type="button"
              className="pt-link"
              onClick={() => {
                setJsonOnly(!jsonOnly)
                area.current?.focus()
              }}
            >
              {jsonOnly ? tr('Dùng danh sách') : tr('Tiếp tục sửa JSON')}
            </button>
          )}
          <button
            type="button"
            className="pt-link"
            onClick={() =>
              replace(JSON.stringify(examplePlan(studio as ProjectPlan, tr.language), null, 2))
            }
          >
            {tr('Thử với tệp mẫu')}
          </button>
          <ImportGuide prompt={prompt} />
        </details>
      </aside>
    </div>
  )
}
