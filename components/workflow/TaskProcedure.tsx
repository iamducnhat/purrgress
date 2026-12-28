import {
  canAddReview,
  reviewDraft,
  undoReview,
  countHint,
  type ReviewDraft,
} from '@/lib/task-presets'
import { progressLabel } from '@/lib/progress-label'
import { Weights } from './Weights'
import { useEffect, useLayoutEffect, useRef, useState, type Ref, type RefObject } from 'react'
import {
  GitFork,
  BookOpen,
  BookmarkPlus,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Plus,
  Unlink2,
  Undo2,
} from 'lucide-react'
import { useLanguage } from '../Language'
import { ProcedureEditor, newProcedure, tidyProcedure, type WorkflowCheck } from './Builder'
import { useDisplay } from '../Display'
import { extractProcedure, inspectFlow } from '@/lib/workflow'
import { metrics, progressUnits, rollup } from '@/lib/subtasks'
import { pct } from '../board/view'
import type { PlanTask, Procedure, Subtask } from '@/lib/types'
import { previewForUse, procedureTemplate, type Template } from '@/lib/templates'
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
  const { body, result } = previewForUse(doc, { values, today: date, start: date })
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
      <Variables preview={body} id={item.id} doc={doc} values={values} change={change} />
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

function ReviewImpact({ edit, tasks }: { edit: ReviewDraft; tasks: PlanTask[] }) {
  const t = useLanguage()
  const label = progressLabel(edit.before, t)
  const share = new Intl.NumberFormat(t.language, {
    style: 'percent', maximumFractionDigits: 1,
  }).format(edit.firstShare)
  const project = (task: PlanTask) =>
    pct(progressUnits(tasks.map(item => item.id === task.id ? task : item)), tasks.length)
  const from = project(edit.before)
  const to = project(edit.after)
  return (
    <div role="status">
      <strong>{edit.before.title}</strong>
      {label && <b>{label.text}</b>}
      <p>{t('Bước đầu chiếm {0} công việc. Bạn giữ nguyên phần đã làm.', share)}</p>
      <p>{t('Khi duyệt, chọn “Cần sửa” để thêm việc sửa. Nếu bản đã ổn, chuyển thẳng sang bàn giao.')}</p>
      {edit.from !== edit.to && (
        <dl>
          <div><dt>{t('Công việc')}</dt><dd>{edit.from}% → {edit.to}%</dd></div>
          {from !== to && <div><dt>{t('Tiến độ dự án')}</dt><dd>{from}% → {to}%</dd></div>}
        </dl>
      )}
    </div>
  )
}

export default function TaskProcedure({
  focused = false,
  recordFirst,
  tasks,
  review,
  onReview,
  showReview = false,
  showWeights = false,
  changingParts = false,
  validation,
  value,
  change,
  onWarning,
  openPicker,
}: {
  focused?: boolean
  recordFirst: boolean
  tasks: PlanTask[]
  review?: ReviewDraft
  onReview: (edit?: ReviewDraft) => void
  showReview?: boolean
  showWeights?: boolean
  changingParts?: boolean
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
  const state = flow && inspectFlow(flow, parts)
  const independent = state?.independent ?? parts
  const [customize, setCustomize] = useState(false)
  const original = review && undoReview(value, review)
  const previewOnly = original && focused && !customize
  const impact =
    detach && state?.skipped.size
      ? {
          from: metrics(parts, flow).percent,
          to: metrics(parts).percent,
        }
      : null
  const undo = useRef<HTMLButtonElement>(null)
  const add = useRef<HTMLButtonElement>(null)
  const keep = useRef<HTMLButtonElement>(null)
  const ask = useRef<HTMLButtonElement>(null)
  const pane = useRef<HTMLDivElement>(null)
  const focusAfter = useRef<'add' | 'undo' | 'keep' | 'ask' | 'mode' | 'builder' | null>(null)
  function warnDetach(enabled: boolean, next: 'ask' | 'keep' | 'mode') {
    focusAfter.current = next
    onWarning(enabled)
    confirm(enabled)
  }
  useLayoutEffect(() => {
    const target = focusAfter.current
    if (!target) return
    const btn =
      target === 'builder'
        ? pane.current?.querySelector<HTMLElement>('.wf-builder')
      : target === 'mode'
        ? pane.current?.querySelector<HTMLButtonElement>('.pt-mode-buttons [aria-pressed="true"]')
        : { add, undo, ask, keep }[target].current
    focusAfter.current = null
    btn?.focus({ preventScroll: true })
    const notice = btn?.closest('.pg-review-added, .wf-warning') ?? btn
    notice?.scrollIntoView({ block: 'nearest' })
  }, [review, detach, customize])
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
    <div className="wf-task" ref={pane}>
      {(!flow || !!independent.length) && (
        <TrackingEditor
          key={flow ? 'independent' : 'task'}
          paused={detach}
          focused={focused}
          recordFirst={recordFirst}
          hint={!flow && value.status !== 'done' ? countHint(value.title) : undefined}
          title={value.title}
          items={independent}
          update={(p) => merge(recipe, p)}
          onWarning={onWarning}
        />
      )}
      {recipe && (
        <>
          {original && review && (
            <div className="pg-review-added" tabIndex={-1}>
              <ReviewImpact edit={review} tasks={tasks} />
              {previewOnly && (
                <button
                  type="button"
                  className="pt-quiet"
                  onClick={() => {
                    focusAfter.current = 'builder'
                    setCustomize(true)
                  }}
                >
                  <Pencil size={15} />{t('Chỉnh các bước')}
                </button>
              )}
              <button
                className="pt-quiet"
                type="button"
                ref={undo}
                disabled={detach}
                onClick={() => {
                  focusAfter.current = 'add'
                  change(original)
                  onReview(undefined)
                  setCustomize(false)
                  confirm(false)
                  setInfo('')
                }}
              >
                <Undo2 size={15} aria-hidden />
                {t('Hoàn tác')}
              </button>
            </div>
          )}
          {!previewOnly && <ProcedureEditor
            validation={validation}
            value={recipe}
            change={(p) => merge(p, independent)}
          />}
          {!previewOnly && !detach && (
            <div className="wf-actions">
              <button type="button" className="pt-quiet" onClick={store}>
                <BookmarkPlus size={15} />
                {t('Lưu quy trình làm mẫu')}
              </button>
              <button
                type="button"
                className="pt-quiet"
                disabled={changingParts}
                ref={ask}
                onClick={() => warnDetach(true, 'keep')}
              >
                <Unlink2 size={15} />
                {t('Gỡ quy trình')}
              </button>
            </div>
          )}
          {detach && (
            <div className="wf-warning pg-detach" role="group" aria-label={t('Gỡ quy trình')}>
              <p>
                {t(
                  'Gỡ hướng dẫn và điều kiện giữa các bước? Các mục theo dõi và câu trả lời sẽ được giữ lại.',
                )}
              </p>
              {impact && (
                <p role="status">
                  {impact.from === impact.to
                    ? t('Các bước đã bỏ qua sẽ trở thành bắt buộc.')
                    : t(
                        'Bạn sẽ cần làm cả những bước đã bỏ qua. Tiến độ sẽ đổi từ {0}% thành {1}%.',
                        impact.from,
                        impact.to,
                      )}
                </p>
              )}
              <div className="wf-actions">
                <button
                  type="button"
                  className="pt-quiet"
                  ref={keep}
                  onClick={() => warnDetach(false, 'ask')}
                >
                  {t('Giữ quy trình')}
                </button>
                <button
                  type="button"
                  className="pt-quiet"
                  onClick={() => {
                    merge(null, parts)
                    warnDetach(false, 'mode')
                  }}
                >
                  {t('Gỡ quy trình')}
                </button>
              </div>
            </div>
          )}
        </>
      )}
      {!previewOnly && <Weights
        expanded={showWeights}
        parts={parts}
        workflow={flow}
        onChange={(next) => change({ ...value, subtasks: next })}
      />}
      {settings.workflows && !previewOnly && (
        <details
          inert={changingParts}
          className="pg-flow-add"
          open={flow || showReview ? true : undefined}
        >
          <summary>
            <GitFork size={16} />
            <span>{t('Quy trình và bàn giao')}</span>
            <ChevronDown size={16} />
          </summary>
          {canAddReview(value) && (
            <button
              type="button"
              className="pg-use-review"
              ref={add}
              disabled={changingParts}
              onClick={() => {
                const edit = reviewDraft(value, t)
                focusAfter.current = 'undo'
                change(edit.after)
                onReview(edit)
                setCustomize(false)
                setInfo('')
              }}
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
