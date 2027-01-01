'use client'

import { useListLinks } from './ListLinks'
import FocusPanel, { leavePanel } from '../board/FocusPanel'
import { PageTurn } from '../board/PageTurn'
import { readingPages, atAnchor } from '@/lib/reading-pages'
import { BackButton } from '../Navigation'
import { useLanguage } from '@/components/Language'
import { feedback, type Feedback } from '@/lib/i18n'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  Braces,
  Check,
  ChevronRight,
  Cable,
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

// Keep file editing in place. Guides, review and troubleshooting share a
// return path so a paste never disappears behind another onboarding step.
type Panel =
  | 'tools'
  | 'files'
  | 'prompt'
  | 'agent'
  | 'instructions'
  | 'list'
  | 'problems'
  | 'repair'
  | 'changes'

function Summary({ plan }: { plan: ProjectPlan }) {
  const tr = useLanguage()
  const links = plan.tasks.reduce((sum, t) => sum + t.dependsOn.length, 0)
  return (
    <div className="pt-import-result" role="status">
      <Check size={18} />
      <div>
        <strong data-user-content>{plan.project.name}</strong>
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
      {links > 0 && (
        <span>
          <Workflow size={16} /> {tr('{0} liên kết', links)}
        </span>
      )}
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
  const [panel, show] = useState<Panel | undefined>(() =>
    process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1' &&
    typeof location !== 'undefined' &&
    new URLSearchParams(location.search).get('focus') === 'mcp'
      ? 'agent'
      : undefined,
  )
  const [anchor, move] = useState(0)
  function openPanel(next?: Panel) {
    move(0)
    show(next)
  }
  const close = () => openPanel()
  const goBack = () => {
    if (panel === 'instructions') openPanel('agent')
    else if (panel === 'files' || panel === 'prompt' || panel === 'agent') openPanel('tools')
    else close()
  }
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
  const reviewRows = readingPages(items, 1, () => 1)
  const row = atAnchor(reviewRows, anchor)
  const problem = items[row]
  const listRows = readingPages(preview, 5, () => 1)
  const position = atAnchor(listRows, anchor)
  const titles = {
    tools: tr('Tệp và AI'),
    prompt: tr('Nhờ AI lập kế hoạch'),
    files: tr('Tệp tham khảo'),
    agent: 'MCP',
    instructions: tr('Hướng dẫn'),
    list: tr('Khi đưa lên bảng'),
    changes: tr('Xem thay đổi'),
    problems: errors.length ? tr('Xem lỗi ({0})', errors.length) : tr('Kiểm tra lại lịch'),
    repair: tr('Nhờ AI sửa tệp'),
  }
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
          <button
            className="pt-link"
            id="ai-guide"
            type="button"
            aria-haspopup="dialog"
            onClick={() => openPanel('tools')}
          >
            {tr('Tệp và AI')}
            <ChevronRight size={15} />
          </button>
        </div>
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
          <label className="visually-hidden" htmlFor="pt-json">
            {!asData ? <ListChecks size={16} /> : <Braces size={16} />}
            {asData ? tr('Nội dung JSON') : tr('Danh sách hoặc kế hoạch')}
          </label>
          <button
            className="pt-link pi-file"
            type="button"
            onClick={() => input.current?.click()}
            title={filename || tr('Chọn tệp') + ' · ' + tr('Tối đa 2 MB')}
          >
            {asData ? <FileJson2 size={16} /> : <FileUp size={16} />}
            <span data-user-content={!!filename || undefined}>
              {pending ? tr('Đang đọc tệp…') : filename || tr('Chọn tệp')}
            </span>
            {!payload && !pending && !filename && <small>{tr('Tối đa 2 MB')}</small>}
          </button>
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
        <div className="pt-json-editor" data-over={dragging || undefined}>
          <textarea
            ref={area}
            id="pt-json"
            className="pt-json-area"
            data-short-list={(list && list.count <= 5 && !list.error) || undefined}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            aria-invalid={asList ? !!list?.error : !!errors.length}
            aria-describedby={asList && list?.error && !failed ? 'pt-list-suggestion' : undefined}
            wrap={asData ? 'off' : 'soft'}
            placeholder={
              tr('Dán mỗi việc một dòng') +
              '\n\n[x] ' +
              tr('Chọn công ty') +
              '\n' +
              tr('Đọc báo cáo')
            }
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
          {dragging && <div className="pi-target">{tr('Thả để đọc tệp')}</div>}
          {payload && (asList || !result || pending || cursor || (list && jsonOnly)) && (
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
                  (pending ? (
                    tr('Đang đọc…')
                  ) : !result ? (
                    tr('Đang kiểm tra…')
                  ) : asList && list && !list.error ? (
                    <button
                      type="button"
                      className="pt-link"
                      aria-haspopup="dialog"
                      onClick={() => openPanel('list')}
                    >
                      {tr('{0} việc · Xong {1}', list.count, list.done)}
                      <ChevronRight size={14} />
                    </button>
                  ) : errors.length ? (
                    tr('Cần kiểm tra')
                  ) : (
                    tr('Đã đọc kế hoạch')
                  ))
                )}
              </span>
              {asData && <span>{tr('{0} ký tự', source.length.toLocaleString(tr.language))}</span>}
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
            {list.error && (
              <div id="pt-list-suggestion" role="alert">
                <CircleAlert size={17} />
                {tr.message(list.error)}
              </div>
            )}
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
            {brief && !list.error && <p>{tr('Các việc sẽ vào kỳ đầu.')}</p>}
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
            </div>
          </form>
        )}
        {block && (
          <button type="button" className="pt-quiet" onClick={() => replace(block)}>
            <Braces size={16} />
            {tr('Lấy phần kế hoạch')}
          </button>
        )}
        {!asList && !failed && !block && problem && (
          <div className="pi-issue-links" role={errors.length ? 'alert' : 'status'}>
            <button
              type="button"
              className="pt-link"
              aria-haspopup="dialog"
              onClick={() => openPanel('problems')}
            >
              <CircleAlert size={16} />
              {titles.problems}
              <ChevronRight size={15} />
            </button>
            {!!errors.length && (
              <button
                type="button"
                className="pt-link"
                aria-haspopup="dialog"
                onClick={() => openPanel('repair')}
              >
                {titles.repair}
                <ChevronRight size={15} />
              </button>
            )}
          </div>
        )}
        {result?.plan && !failed && <Summary plan={result.plan} />}
        {!failed && changes.length > 0 && (
          <button
            type="button"
            className="pt-link pi-review-diff"
            aria-haspopup="dialog"
            onClick={() => openPanel('changes')}
          >
            <CircleAlert size={16} />
            {tr('Tệp khác với thông tin bạn đã nhập')}
            <ChevronRight size={15} />
          </button>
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
      {panel && (
        <FocusPanel key={panel} title={titles[panel]} back={goBack} close={close}>
          {panel === 'tools' ? (
            <div className="pg-options">
              <button type="button" onClick={() => openPanel('prompt')}>
                <MessagesSquare size={17} />
                {titles.prompt}
                <ChevronRight size={15} />
              </button>
              {(process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1' ||
                process.env.NEXT_PUBLIC_PURRGRESS_STATIC !== '1') && (
                <button type="button" onClick={() => openPanel('agent')}>
                  <Cable size={17} />
                  {tr('Kết nối agent qua MCP')}
                  <ChevronRight size={15} />
                </button>
              )}
              <button type="button" onClick={() => openPanel('files')}>
                <Download size={17} />
                {titles.files}
                <ChevronRight size={15} />
              </button>
              <button
                type="button"
                onClick={() =>
                  leavePanel(close, () =>
                    replace(
                      JSON.stringify(examplePlan(studio as ProjectPlan, tr.language), null, 2),
                    ),
                  )
                }
              >
                <FileJson2 size={17} />
                {tr('Thử với tệp mẫu')}
                <ArrowRight size={15} />
              </button>
              {list && (
                <button
                  type="button"
                  onClick={() =>
                    leavePanel(close, () => {
                      setJsonOnly(!jsonOnly)
                      setCursor('')
                      area.current?.focus()
                    })
                  }
                >
                  <Braces size={17} />
                  {jsonOnly ? tr('Dùng danh sách') : tr('Tiếp tục sửa JSON')}
                  <ArrowRight size={15} />
                </button>
              )}
            </div>
          ) : panel === 'list' && listRows[position] ? (
            <section className="sr-list-preview">
              <ol>
                {listRows[position].rows.map((item, at) => {
                  const i = listRows[position].first + at
                  const link = order.links.find((link) => link.after === i)
                  return (
                    <li key={i}>
                      {item.status === 'done' ? (
                        <Check size={16} />
                      ) : link ? (
                        <LockKeyhole size={16} aria-hidden />
                      ) : (
                        <i />
                      )}
                      <span>
                        <bdi data-user-content>
                          {item.status === 'done' ? <s>{item.title}</s> : item.title}
                        </bdi>
                        {link && (
                          <small className="pg-waits-for">
                            {tr('Chờ “{0}”', '%task%')
                              .split(/(%task%)/)
                              .map((piece, n) =>
                                piece === '%task%' ? (
                                  <bdi key={n} data-user-content>
                                    {link.first}
                                  </bdi>
                                ) : (
                                  piece
                                ),
                              )}
                          </small>
                        )}
                      </span>
                    </li>
                  )
                })}
              </ol>
              <PageTurn pages={listRows} index={position} total={preview.length} move={move} />
            </section>
          ) : (
            <section className="pi-sheet">
              {panel === 'prompt' && (
                <>
                  <p>
                    {tr(
                      'Chép vào chat, mô tả dự án rồi dán kế hoạch về đây. AI lưu phần bạn gửi theo chính sách riêng.',
                    )}
                  </p>
                  <CopyPrompt title={tr('Chép hướng dẫn')} text={prompt} />
                </>
              )}
              {panel === 'agent' && (
                <>
                  {process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1' && (
                    <HostedAgent guide={() => openPanel('instructions')} />
                  )}
                  {process.env.NEXT_PUBLIC_PURRGRESS_STATIC !== '1' && <ConnectAgent />}
                </>
              )}
              {panel === 'instructions' && (
                <p>
                  {tr(
                    'Trong ứng dụng AI, thêm máy chủ MCP từ xa và chọn Streamable HTTP. Nhờ AI gửi lại liên kết để duyệt kế hoạch.',
                  )}
                </p>
              )}
              {panel === 'files' && (
                <>
                  <p>{tr('Đọc tệp JSON, Markdown và TXT ở dạng UTF-8.')}</p>
                  <div className="pt-files">
                    {referenceFiles.map(([label, name, file]) => (
                      <button
                        key={name}
                        className="download-line"
                        title={name}
                        type="button"
                        onClick={() =>
                          download(
                            'project' in file
                              ? examplePlan(file as ProjectPlan, tr.language)
                              : file,
                            name,
                          )
                        }
                      >
                        <FileText size={16} />
                        {tr.message(label)}
                        <Download size={16} />
                      </button>
                    ))}
                  </div>
                </>
              )}
              {panel === 'problems' && problem && (
                <>
                  <p role="status">{issueTitle(problem)}</p>
                  {problem.path && <code className="pg-issue-path">{problem.path}</code>}
                  <button
                    type="button"
                    className="pt-quiet"
                    onClick={() => leavePanel(close, () => jump(problem))}
                  >
                    {tr('Chỉnh nội dung')} <ArrowUpRight size={15} />
                  </button>
                  <PageTurn pages={reviewRows} index={row} total={items.length} move={move} />
                </>
              )}
              {panel === 'repair' && (
                <>
                  <p>{tr('Chỉ chép yêu cầu sửa và tối đa 20 lỗi. Dán vào chat đã tạo tệp.')}</p>
                  <CopyPrompt
                    text={repairText(errors, tr)}
                    title={tr('Chép yêu cầu sửa')}
                    filename="purrgress-fix.txt"
                  />
                </>
              )}
              {panel === 'changes' && (
                <ul data-reading>
                  {changes.map((note) => (
                    <li key={note}>{note}</li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </FocusPanel>
      )}
    </div>
  )
}
