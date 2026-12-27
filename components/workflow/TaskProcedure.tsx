import { canAddReview, withReview, countHint } from '@/lib/task-presets'
import { Weights } from './Weights'
import { useEffect, useLayoutEffect, useRef, useState, type Ref, type RefObject } from 'react'
import {
  GitFork,
  BookOpen,
  BookmarkPlus,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Plus,
  Unlink2,
} from 'lucide-react'
import { useLanguage } from '../Language'
import { ProcedureEditor, newProcedure, tidyProcedure, type WorkflowCheck } from './Builder'
import { useDisplay } from '../Display'
import { extractProcedure, inspectFlow } from '@/lib/workflow'
import { rollup } from '@/lib/subtasks'
import type { PlanTask, Procedure, Subtask } from '@/lib/types'
import { previewTemplate, procedureTemplate, type Template } from '@/lib/templates'
import {
  deviceItems,
  starterCards,
  saveDevice,
  getListing,
  deviceOrOriginal,
  templateAddress,
  hubRpc,
  matchCard,
  type Page,
  type Summary,
  type Listing,
} from '@/lib/hub'
import { todayInZone } from '@/lib/schedule'
import { enabled } from '@/lib/cloud/client'
import { Variables, defaults } from '../templates/Fill'
import { useTemplateAccount } from '../templates/LibraryLink'
import { Steps } from './Steps'
import TrackingEditor from '../board/TrackingEditor'

function FlowUse({
  item,
  attach,
  applyText,
  close,
  back,
}: {
  back: Ref<HTMLButtonElement>
  item: Listing
  applyText?: string
  attach: (value: Procedure, id: string) => void | false
  close: () => void
}) {
  const t = useLanguage()
  const [overLimit, setOverLimit] = useState(false)
  const doc = item.document
  const [values, change] = useState(() => defaults(doc))
  const date = todayInZone(Intl.DateTimeFormat().resolvedOptions().timeZone)
  const { body, result } = previewTemplate(doc, { values, today: date, start: date })
  const selected = result && 'workflow' in result ? result : undefined
  return (
    <div className="wf-select">
      <button ref={back} type="button" className="pt-ghost wf-back" onClick={close}>
        <ChevronLeft size={16} />
        {t('Chọn mẫu khác')}
      </button>
      <div className="wf-intro">
        <strong>{doc.name}</strong>
        <p>{doc.description}</p>
      </div>
      <Variables id={item.id} doc={doc} values={values} change={change} />
      {!selected && <p className="pt-hint">{t('Kiểm tra các giá trị trước khi dùng mẫu.')}</p>}
      {'workflow' in body && <Steps {...body} compact parentTitle={doc.name} />}
      <div className="wf-apply">
        {overLimit && (
          <p className="form-error" role="alert">
            {t('Quy trình vượt giới hạn của việc này.')}
          </p>
        )}
        <button
          type="button"
          className="primary-action"
          disabled={!selected}
          onClick={() => {
            if (selected && attach(selected, item.id) === false) setOverLimit(true)
          }}
        >
          {applyText ?? t('Gắn vào việc này')}
        </button>
      </div>
    </div>
  )
}
type PickFlow = { close?: () => void; applyText?: string; taskLabel?: string } & (
  | { attach: (recipe: Procedure, id: string) => void | false; include?: never }
  | { include: (doc: Template) => void; attach?: never }
)
export function FlowPicker(props: PickFlow) {
  const account = useTemplateAccount()
  return <FlowSource key={account ?? 'guest'} signed={!!account} {...props} />
}
function FlowSource({
  attach,
  include,
  close,
  signed,
  applyText,
  taskLabel,
}: PickFlow & { signed: boolean }) {
  const t = useLanguage()
  const [scope, setScope] = useState<'originals' | 'public' | 'mine' | 'used'>('originals')
  const [device] = useState(() => {
    try {
      return deviceItems(localStorage)
    } catch {
      return []
    }
  })
  const lang = t.language
  const [rows, setRows] = useState<Summary[]>([])
  const [query, setQuery] = useState('')
  const [pending, setPending] = useState(false)
  const [problem, setProblem] = useState<false | 'project' | 'failed'>(false)
  const request = useRef(0)
  const [chosen, choose] = useState<Listing>()
  const back = useRef<HTMLButtonElement>(null)
  const search = useRef<HTMLInputElement>(null)
  const options = useRef(new Map<string, HTMLButtonElement>())
  const lastChoice = useRef<string | null>(null)
  useLayoutEffect(() => {
    if (!chosen && !lastChoice.current) return
    const target = chosen
      ? back.current
      : (options.current.get(lastChoice.current!) ?? search.current)
    lastChoice.current = chosen?.id ?? null
    target?.focus({ preventScroll: true })
    target?.scrollIntoView({ block: 'nearest' })
  }, [chosen])
  const [page, setPage] = useState(0)
  const [more, showMore] = useState(false)
  const address = templateAddress(
    query,
    typeof window === 'undefined' ? undefined : window.location.href,
  )
  const isAddress = !!address
  async function read(id: string) {
    if (pending) return
    const current = ++request.current
    setPending(true)
    setProblem(false)
    try {
      const item = deviceOrOriginal(id, t.language) ?? (await getListing(id, t.language))
      if (current !== request.current) return
      if (item.kind === 'project') setProblem('project')
      else choose(item)
    } catch {
      if (current === request.current) setProblem('failed')
    } finally {
      if (current === request.current) setPending(false)
    }
  }
  useEffect(() => {
    let live = true
    if (scope === 'originals' || isAddress) return
    const timer = setTimeout(async () => {
      setPending(true)
      setProblem(false)
      try {
        const [pages, originals] = await Promise.all([
          Promise.all(
            (['workflow', 'bundle'] as const).map((kind) =>
              hubRpc<Page>('list', { scope, kind, query: query.trim(), offset: page * 24 }),
            ),
          ),
          scope === 'used' && !page
            ? hubRpc<Page>('list', { scope: 'originals' })
            : Promise.resolve(null),
        ])
        const used = originals
          ? starterCards(lang, originals.items).filter(
              (r) => r.used && matchCard(r, { query, scope }),
            )
          : []
        if (live) {
          setRows([...pages.flatMap((p) => p.items).filter((r) => !r.builtIn), ...used])
          showMore(pages.some((p) => p.more))
        }
      } catch {
        if (live) {
          setProblem('failed')
          setRows([])
        }
      } finally {
        if (live) setPending(false)
      }
    }, 220)
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [scope, query, page, lang, isAddress])
  if (chosen && attach)
    return (
      <FlowUse
        back={back}
        item={chosen}
        attach={attach}
        applyText={applyText}
        close={() => choose(undefined)}
      />
    )
  if (chosen && include && chosen.document.kind !== 'project')
    return (
      <div className="wf-select">
        <button
          ref={back}
          type="button"
          className="pt-ghost wf-back"
          onClick={() => choose(undefined)}
        >
          <ChevronLeft size={16} />
          {t('Chọn mẫu khác')}
        </button>
        <div className="wf-intro">
          <strong>{chosen.name}</strong>
          <p>{chosen.description}</p>
        </div>
        <Steps {...chosen.document.procedure} compact parentTitle={chosen.name} />
        <button className="pt-ghost" type="button" onClick={() => include(chosen.document)}>
          <Plus size={16} />
          {applyText ?? t('Thêm vào mẫu')}
        </button>
      </div>
    )
  const list = (scope === 'originals' ? [...device, ...starterCards(t.language)] : rows).filter(
    (row) => row.kind !== 'project' && (scope !== 'originals' || matchCard(row, { scope, query })),
  )
  return (
    <div className="wf-select">
      {(taskLabel !== '' || close) && (
        <div className="wf-actions">
          <strong>{taskLabel ?? t('Chọn quy trình')}</strong>
          {close && (
            <button type="button" className="pt-quiet" onClick={close}>
              {t('Đóng')}
            </button>
          )}
        </div>
      )}
      {enabled && (
        <span className="wf-source">
          <select
            aria-label={t('Nguồn mẫu')}
            value={scope}
            onChange={(e) => {
              request.current++
              if (isAddress) setQuery('')
              setScope(e.target.value as typeof scope)
              setPage(0)
              setRows([])
              setProblem(false)
              setPending(false)
              showMore(false)
            }}
          >
            <option value="originals">{t('Có sẵn và trên máy')}</option>
            <option value="public">{t('Cộng đồng')}</option>
            {signed && <option value="mine">{t('Trong tài khoản')}</option>}
            {signed && <option value="used">{t('Đã dùng')}</option>}
          </select>
          <ChevronDown size={16} />
        </span>
      )}
      <input
        ref={search}
        type="search"
        maxLength={120}
        aria-label={t('Tìm mẫu')}
        placeholder={t('Tìm mẫu hoặc dán liên kết')}
        value={query}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
            e.preventDefault()
            if (address?.id) void read(address.id)
          }
        }}
        onChange={(e) => {
          request.current++
          setQuery(e.target.value)
          setRows([])
          setProblem(false)
          setPending(false)
          showMore(false)
          setPage(0)
        }}
      />
      {address &&
        (address.id ? (
          <button
            type="button"
            className="pt-quiet"
            disabled={pending}
            onClick={() => {
              if (address.id) void read(address.id)
            }}
          >
            <BookOpen size={15} />
            {t('Mở mẫu từ liên kết')}
          </button>
        ) : (
          <p className="pt-hint" role="status">
            {t('Dán liên kết mẫu đã sao chép từ Purrgress.')}
          </p>
        ))}
      {!address &&
        list.map((row) => (
          <button
            className="wf-pick"
            ref={(el) => {
              if (el) options.current.set(row.id, el)
              else options.current.delete(row.id)
            }}
            type="button"
            disabled={pending}
            key={row.id}
            onClick={() => void read(row.id)}
          >
            <GitFork size={16} />
            <span>
              {row.name}
              <small>{row.description}</small>
            </span>
            <ChevronRight size={16} />
          </button>
        ))}
      {pending ? (
        <small>{t('Đang tải…')}</small>
      ) : problem ? (
        <p role="alert" className="form-error">
          {problem === 'project'
            ? t('Đây là mẫu dự án. Hãy chọn một quy trình hoặc bộ quy trình để gắn vào công việc.')
            : t('Không mở được mẫu. Kiểm tra kết nối và quyền truy cập.')}
        </p>
      ) : (
        !address && !list.length && <p>{t('Không tìm thấy mẫu phù hợp.')}</p>
      )}
      {!address && scope !== 'originals' && (
        <div className="wf-actions">
          {page > 0 && (
            <button type="button" className="pt-quiet" onClick={() => setPage(page - 1)}>
              {t('Trang trước')}
            </button>
          )}
          {more && (
            <button type="button" className="pt-quiet" onClick={() => setPage(page + 1)}>
              {t('Trang sau')}
            </button>
          )}
        </div>
      )}
    </div>
  )
}

export default function TaskProcedure({
  validation,
  value,
  change,
  onWarning,
  openPicker,
}: {
  validation: RefObject<WorkflowCheck | null>
  value: PlanTask
  change: (task: PlanTask) => void
  onWarning: (on: boolean) => void
  openPicker: () => void
}) {
  const t = useLanguage()
  const [info, setInfo] = useState('')
  const [detach, confirm] = useState(false)
  const { settings } = useDisplay()
  const flow = value.workflow
  const parts = value.subtasks ?? []
  const independent = flow ? inspectFlow(flow, parts).independent : parts
  const assigned = flow ? parts.filter((part) => !independent.includes(part)) : []
  const recipe = flow ? { workflow: flow, subtasks: assigned } : null
  function merge(f: Procedure | null, free: Subtask[]) {
    const all = [...free, ...(f?.subtasks ?? [])]
    const task = { ...value }
    if (f) task.workflow = f.workflow
    else delete task.workflow
    if (all.length) {
      task.subtasks = all
      task.status = rollup(all, task.workflow)
    } else {
      delete task.subtasks
      task.status = 'todo'
    }
    change(task)
    setInfo('')
  }
  function store() {
    if (validation.current && !validation.current.validate()) return
    try {
      const saved = tidyProcedure(extractProcedure(value))
      saveDevice(
        localStorage,
        procedureTemplate(saved, t.language, saved.workflow.nodes[0].instructions.slice(0, 460)),
      )
      setInfo(t('Đã lưu vào Mẫu của tôi trên máy này.'))
    } catch {
      setInfo(t('Điền đủ tên, hướng dẫn và các mục theo dõi trước khi lưu.'))
    }
  }
  return (
    <div className="wf-task">
      {(!flow || !!independent.length) && (
        <TrackingEditor
          hint={!flow && value.status !== 'done' ? countHint(value.title) : undefined}
          title={value.title}
          items={independent}
          update={(p) => merge(recipe, p)}
          onWarning={onWarning}
        />
      )}
      {recipe && (
        <>
          <ProcedureEditor
            validation={validation}
            value={recipe}
            change={(p) => merge(p, independent)}
          />
          <div className="wf-actions">
            <button type="button" className="pt-quiet" onClick={store}>
              <BookmarkPlus size={15} />
              {t('Lưu quy trình làm mẫu')}
            </button>
            <button type="button" className="pt-quiet" onClick={() => confirm(true)}>
              <Unlink2 size={15} />
              {t('Gỡ quy trình')}
            </button>
          </div>
          {detach && (
            <div className="wf-warning">
              <p>
                {t('Giữ các mục theo dõi và tiến độ, bỏ hướng dẫn và điều kiện giữa các bước?')}
              </p>
              <div className="wf-actions">
                <button type="button" className="pt-ghost" onClick={() => confirm(false)}>
                  {t('Hủy')}
                </button>
                <button
                  type="button"
                  className="pt-quiet"
                  onClick={() => {
                    merge(null, parts)
                    confirm(false)
                  }}
                >
                  {t('Gỡ quy trình')}
                </button>
              </div>
            </div>
          )}
        </>
      )}
      <Weights
        parts={parts}
        workflow={flow}
        onChange={(next) => change({ ...value, subtasks: next })}
      />
      {settings.workflows && (
        <details className="pg-flow-add" open={flow ? true : undefined}>
          <summary>
            <GitFork size={16} />
            <span>{t('Quy trình và bàn giao')}</span>
            <ChevronDown size={16} />
          </summary>
          {canAddReview(value) && (
            <button
              type="button"
              className="pg-use-review"
              onClick={() => merge(withReview(value, t), [])}
            >
              <span>
                <strong>{t('Làm, duyệt và bàn giao')}</strong>
                <small>
                  {t(
                    'Khi duyệt, chọn “Cần sửa” để thêm việc sửa. Nếu bản đã ổn, chuyển thẳng sang bàn giao.',
                  )}
                </small>
              </span>
              <Plus size={17} />
            </button>
          )}
          <div className="wf-actions wf-pick-actions">
            {!flow && (
              <button
                type="button"
                className="pt-quiet"
                disabled={value.status === 'done'}
                onClick={() => merge(newProcedure(t, value), independent)}
              >
                <GitFork size={15} />
                {t('Tạo quy trình')}
              </button>
            )}
            <button
              type="button"
              className="pt-quiet"
              disabled={value.status === 'done'}
              data-pick-flow
              onClick={() => {
                setInfo('')
                openPicker()
              }}
            >
              <BookOpen size={16} />
              {t('Chọn quy trình')}
            </button>
          </div>
        </details>
      )}
      {settings.workflows && value.status === 'done' && (
        <small className="pt-hint">{t('Mở lại công việc trước khi thêm quy trình.')}</small>
      )}
      {!!info && (
        <p role="status" className="pt-hint">
          {info}
        </p>
      )}
    </div>
  )
}
