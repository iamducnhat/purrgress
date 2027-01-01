import { browserStorage } from '@/lib/browser-storage'
import Updates from './Updates'
import { attachProcedure } from '@/lib/workflow'
import { SuggestedLook } from './Appearance'
import { measure } from '@/lib/hosted/usage'
import { TemplateAgent } from '../planning/Assistant'
import { useState, useMemo } from 'react'
import {
  ArrowRight,
  Ellipsis,
  Eye,
  Star,
  Copy,
  Download,
  Link2,
  Pencil,
  Trash2,
} from 'lucide-react'
import { useLanguage } from '../Language'
import {} from '../Navigation'
import { previewForUse, type Template } from '@/lib/templates'
import type { Language } from '@/lib/languages'
import { useEdition } from './Edition'
import { type Listing, hubRpc, shareUrl, deleteDevice } from '@/lib/hub'
import { todayInZone } from '@/lib/schedule'
import { quickPlan } from '@/lib/quick-plan'
import { replaceTask } from '@/lib/subtasks'
import { validateProjectPlan } from '@/lib/plan-validation'
import { cloudMessage, writeBoard, enabled } from '@/lib/cloud/client'
import { Variables } from './Fill'
import { ChooseBoard, type Destination } from './ChooseBoard'
import StorageHint from '../cloud/StorageHint'
import { Cover } from './Art'
import FocusPanel from '../board/FocusPanel'
import { score } from '@/lib/hub'
import { Byline, Icons, kinds, categories, Stars, hubError, downloadDoc } from './Common'
import { Preview, TrySteps } from './Preview'
import Reviews from './Reviews'
import type { HubProps } from './TemplateHub'

export function Detail({
  manage,
  preferred,
  row,
  props,
  reload,
  edit,
  back,
  offline,
}: {
  row: Listing
  manage: () => void
  preferred?: Language
  props: HubProps
  reload: () => Promise<void>
  edit: (copy: boolean, doc?: Template) => void
  back: () => void
  offline: boolean
}) {
  const t = useLanguage()
  const [page, open] = useState<'preview' | 'use' | 'tools' | 'reviews' | 'fields'>()
  const [fromPreview, cameFrom] = useState(false)
  const [today] = useState(() => todayInZone(Intl.DateTimeFormat().resolvedOptions().timeZone))
  const [start, setStart] = useState(today)
  const { values, change, doc, picker, choosing, localized } = useEdition(row, preferred)
  const [follow, setFollow] = useState(false)
  const [name, rename] = useState('')
  const [info, hint] = useState('')
  const [share, show] = useState('')
  const [error, warn] = useState('')
  const [destination, choose] = useState<Destination>()
  const [task, pick] = useState('')
  const [busy, setBusy] = useState(false)
  const [workspace, store] = useState('')
  const [waiting, wait] = useState(false)
  const [deleting, remove] = useState(false)
  const canAttach =
    props.entries.length > 0 ||
    props.cloud.info?.projects.some((p) => !p.archived && ['owner', 'editor'].includes(p.role))
  function leave() {
    if (busy) return
    if (waiting) wait(false)
    open(undefined)
    remove(false)
    cameFrom(false)
  }
  function previous() {
    if (busy) return
    if (waiting) wait(false)
    if (page === 'fields') open('use')
    else if (page === 'use' && fromPreview) {
      open('preview')
      cameFrom(false)
    } else leave()
  }
  const Icon = Icons[row.kind]
  const signed = !!props.cloud.account
  const shareable = !row.held && (row.visibility === 'public' || row.visibility === 'link')
  const targets = props.cloud.info?.workspaces.filter((w) => w.canCreate) ?? []
  const placeIssue =
    workspace && !targets.some((w) => w.id === workspace)
      ? t('Tài khoản đã thay đổi. Hãy chọn lại nơi lưu.')
      : workspace && workspace === props.cloud.info?.personal && props.cloud.projectSlots === 0
        ? t('Đã đủ số dự án trên tài khoản. Hãy lưu trữ bớt dự án hoặc chọn “Trình duyệt này”.')
        : ''
  const tasks = destination?.plan.tasks.filter((i) => i.status !== 'done') ?? []
  const chosen = tasks.find((t) => t.id === task)
  const { result, issue, body } = useMemo(
    () => previewForUse(doc, { start, today, values, name }),
    [doc, name, start, today, values],
  )
  function used() {
    if (process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1') measure('template_action', doc.kind)
    if (!row.mine && signed && shareable && !offline)
      void hubRpc('use', { id: row.id, revision: row.revision }).catch(() => {})
  }
  async function create(plan: import('@/lib/types').ProjectPlan, id?: string) {
    if (placeIssue) return placeIssue
    const look = follow ? doc.appearance : undefined
    return workspace
      ? props.createOnAccount(plan, workspace, id, look)
      : props.create(plan, id, look)
  }
  async function apply() {
    if (busy || waiting || choosing || !result) return
    setBusy(true)
    warn('')
    try {
      if ('project' in result) {
        const problem = await create(result)
        if (problem) warn(problem)
        else used()
        return
      }
      const q = quickPlan(t.language, name.trim() || doc.name, result.workflow.title)
      const plan = destination?.plan ?? ('plan' in q ? q.plan : null)
      if (!plan) {
        warn('message' in q ? q.message : t('Không thể lưu kế hoạch.'))
        return
      }
      const target = destination ? plan.tasks.find((a) => a.id === task) : plan.tasks[0]
      if (!target || target.status === 'done') return
      const validation = validateProjectPlan(replaceTask(plan, attachProcedure(target, result)))
      const next = validation.plan
      if (!next) throw Error('workflow_invalid')
      const targetId = target.id
      if (destination && 'role' in destination) {
        const evidence = await props.requestProof(destination, next)
        if (evidence === null) return
        await writeBoard(destination, crypto.randomUUID(), next, undefined, evidence)
        used()
        const problem = await props.cloud.open(destination.id)
        if (problem) {
          wait(true)
          warn(t('Đã gắn quy trình. Mở lại dự án để xem.'))
          return
        }
        props.opened(task)
        return
      }
      const problem = destination
        ? props.saveLocal({ ...destination, plan: next }, task)
        : await create(next, targetId)
      if (problem) warn(problem)
      else used()
    } catch (e) {
      warn(
        e instanceof Error && e.message === 'workflow_invalid'
          ? t('Không thể thêm các bước này. Kiểm tra số nhánh và số việc con.')
          : t.message(cloudMessage(e)),
      )
    } finally {
      setBusy(false)
    }
  }
  async function erase() {
    if (busy) return
    setBusy(true)
    try {
      if (row.visibility === 'device') deleteDevice(browserStorage(), row)
      else await hubRpc('remove', { id: row.id, revision: row.revision })
      back()
    } catch (e) {
      hint(hubError(t, e))
    } finally {
      setBusy(false)
    }
  }
  async function copy() {
    const route = new URL(shareUrl(row.id, t.language))
    if (localized) route.searchParams.set('edition', doc.language)
    const url = route.href
    try {
      await navigator.clipboard.writeText(url)
      hint(t('Đã sao chép liên kết.'))
    } catch {
      show(url)
    }
  }
  const inline = doc.fields.length === 1 && !canAttach && !signed
  const valuesForm = (
    <Variables
      key={doc.language}
      preview={body}
      doc={doc}
      id={row.id}
      values={values}
      change={change}
    />
  )
  return (
    <div className="hub-detail hub-sheet">
      <div className="hub-sample-cover">
        <Cover item={row} />
      </div>
      <div className="hub-lead">
        <div className="hub-meta">
          <Icon size={16} />
          <span>
            {t.message(kinds[row.kind])} · {t.message(categories[row.category])}
          </span>
        </div>
        <h1 lang={doc.language} data-user-content={!row.builtIn || undefined}>
          {doc.name}
        </h1>
        <p lang={doc.language} data-user-content={!row.builtIn || undefined}>
          {doc.description}
        </p>
        <div className="wf-actions hub-first-use">
          <button
            className="primary-action"
            type="button"
            onClick={() => open('use')}
            aria-haspopup="dialog"
          >
            {t('Dùng mẫu này')} <ArrowRight size={16} />
          </button>
          <button
            className="pt-quiet"
            type="button"
            onClick={() => open('preview')}
            aria-haspopup="dialog"
          >
            <Eye size={16} /> {t('Xem trước')}
          </button>
        </div>
        <div className="hub-meta hub-byline">
          <Byline row={row} visit={props.select} />
          {!offline && enabled && row.visibility !== 'device' && row.visibility !== 'private' && (
            <button
              type="button"
              className="pt-link hub-score"
              aria-label={t('Đánh giá')}
              aria-haspopup="dialog"
              onClick={() => open('reviews')}
            >
              {score(row).count ? (
                <Stars row={row} />
              ) : (
                <>
                  <Star size={15} />
                  {t('Đánh giá')}
                </>
              )}
            </button>
          )}
          {row.uses > 0 && <span>{t('{0} người đã dùng', row.uses)}</span>}
          {shareable && (
            <button
              type="button"
              className="pt-quiet hub-share"
              title={t('Sao chép liên kết')}
              aria-label={t('Sao chép liên kết')}
              onClick={copy}
            >
              <Link2 size={15} />
              <span>{t('Sao chép liên kết')}</span>
            </button>
          )}
          {row.mine && (
            <button type="button" className="pt-ghost" disabled={busy} onClick={() => edit(false)}>
              <Pencil size={15} />
              {t('Sửa mẫu')}
            </button>
          )}

          <button
            className="hub-tools"
            type="button"
            aria-haspopup="dialog"
            aria-label={t('Tùy chọn')}
            title={t('Tùy chọn')}
            onClick={() => open('tools')}
          >
            <Ellipsis size={19} />
          </button>
        </div>
        {picker(signed ? manage : props.signIn, busy || waiting, offline, () => {
          show('')
          hint('')
        })}
        {share && (
          <input
            readOnly
            aria-label={t('Sao chép liên kết')}
            value={share}
            onFocus={(e) => e.target.select()}
          />
        )}
        {row.held && <p>{t('Mẫu đang chờ kiểm tra. Chỉ bạn xem được.')}</p>}
        {info && <p role="status">{info}</p>}
      </div>
      {page && (
        <FocusPanel
          key={page}
          title={
            page === 'use'
              ? t('Dùng mẫu này')
              : page === 'fields'
                ? t('Điền vào mẫu')
                : page === 'preview'
                  ? t('Xem trước')
                  : page === 'reviews'
                    ? t('Đánh giá')
                    : t('Tùy chọn')
          }
          close={leave}
          back={previous}
        >
          <div className="hub hub-sheet-body">
            {page === 'use' ? (
              <div className="hub-use-content">
                {inline
                  ? valuesForm
                  : doc.fields.length > 0 && (
                      <button
                        type="button"
                        className="pt-quiet hub-entry-fields"
                        onClick={() => open('fields')}
                        disabled={waiting || busy}
                      >
                        <Pencil size={16} />
                        {t('Điền vào mẫu')} ({doc.fields.length})<ArrowRight size={16} />
                      </button>
                    )}
                {doc.kind === 'project' ? (
                  <label className="field">
                    <span>{t('Ngày bắt đầu')}</span>
                    <input type="date" value={start} onChange={(e) => setStart(e.target.value)} />
                  </label>
                ) : (
                  <>
                    {canAttach && (
                      <ChooseBoard
                        selected={destination}
                        {...props}
                        locked={busy}
                        pending={wait}
                        choose={(b) => {
                          choose(b)
                          pick('')
                          warn('')
                        }}
                        empty={t('Tạo dự án')}
                      />
                    )}
                    {destination && (
                      <label className="field">
                        <span>{t('Gắn vào công việc')}</span>
                        <select
                          disabled={busy}
                          data-user-content={chosen ? true : undefined}
                          aria-label={t('Gắn vào công việc')}
                          aria-describedby={'task-target-help'}
                          value={task}
                          onChange={(e) => {
                            pick(e.target.value)
                            warn('')
                          }}
                        >
                          <option value="">
                            {tasks.length ? t('Chọn việc chưa xong') : t('Dự án đã xong hết việc')}
                          </option>
                          {tasks.map((item) => (
                            <option key={item.id} value={item.id}>
                              {item.title} ·{' '}
                              {destination.plan.periods.find((p) => p.id === item.periodId)?.label}
                            </option>
                          ))}
                        </select>
                        {
                          <small id="task-target-help">
                            {tasks.some(
                              (i) => i.id === task && i.status === 'in_progress' && !i.subtasks,
                            )
                              ? t('Việc này vẫn ở trạng thái Đang làm. Các mục mới bắt đầu từ 0.')
                              : t('Các bước mới sẽ nằm sau những bước bạn đã có.')}
                          </small>
                        }
                      </label>
                    )}
                  </>
                )}
                {!destination && (
                  <label className="field">
                    <span>{t('Tên dự án')}</span>
                    <input
                      maxLength={120}
                      value={name}
                      placeholder={'project' in body ? body.project.name : doc.name}
                      onChange={(e) => rename(e.target.value)}
                    />
                  </label>
                )}
                {!destination && signed && (
                  <>
                    <label className="field">
                      <span>{t('Nơi lưu')}</span>
                      <select
                        value={workspace}
                        onChange={(e) => {
                          store(e.target.value)
                          warn('')
                        }}
                        disabled={busy || waiting}
                      >
                        <option value="">{t('Trình duyệt này')}</option>
                        {targets.map((w) => (
                          <option value={w.id} key={w.id}>
                            {w.id === props.cloud.info?.personal ? t('Tài khoản của tôi') : w.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    {placeIssue && <small role="alert">{placeIssue}</small>}
                    <StorageHint compact />
                  </>
                )}
                <SuggestedLook look={doc.appearance} checked={follow} change={setFollow} />
                {!!issue && (
                  <small role="status">
                    {issue === 'missing'
                      ? t('Điền đủ các ô để dùng mẫu.')
                      : t('Kiểm tra lại ngày và độ dài của các giá trị.')}
                  </small>
                )}
                {error && <div role="alert">{error}</div>}
                <button
                  className="primary-action"
                  type="button"
                  onClick={() => void apply()}
                  disabled={
                    !result ||
                    busy ||
                    choosing ||
                    waiting ||
                    (!destination && !!placeIssue) ||
                    (!!destination && !chosen)
                  }
                >
                  {destination
                    ? t('Gắn quy trình')
                    : workspace
                      ? t('Tạo dự án')
                      : t('Tạo dự án trên máy')}
                  <ArrowRight size={16} />
                </button>
              </div>
            ) : page === 'fields' ? (
              <div className="hub-use-content">
                {valuesForm}
                <button type="button" className="primary-action" onClick={previous}>
                  {t('Tiếp tục')}
                  <ArrowRight size={16} />
                </button>
              </div>
            ) : page === 'preview' ? (
              <div className="hub-reading">
                {'project' in body ? (
                  <Preview key={JSON.stringify([start, values])} plan={body} />
                ) : (
                  <TrySteps value={body} key={JSON.stringify(values)} />
                )}

                <div className="hub-try-act">
                  <button
                    type="button"
                    className="primary-action"
                    onClick={() => {
                      cameFrom(true)
                      open('use')
                    }}
                  >
                    {t('Dùng mẫu này')}
                    <ArrowRight size={16} />
                  </button>
                </div>
              </div>
            ) : page === 'reviews' ? (
              <Reviews
                key={row.id}
                row={row}
                signed={signed}
                signIn={props.signIn}
                reload={reload}
              />
            ) : (
              <>
                <div className="wf-actions hub-manage">
                  <span>v{row.revision}</span>
                  <button
                    type="button"
                    className="pt-quiet"
                    disabled={busy}
                    onClick={() => edit(true, doc)}
                  >
                    <Copy size={15} />
                    {t('Sửa bản sao')}
                  </button>
                  <button type="button" className="pt-quiet" onClick={() => downloadDoc(doc)}>
                    <Download size={15} />
                    {t('Tải JSON')}
                  </button>
                  {row.mine && (
                    <button
                      type="button"
                      className="wf-icon"
                      aria-label={t('Xóa mẫu')}
                      disabled={busy}
                      onClick={() => remove(!deleting)}
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>

                <TemplateAgent doc={doc} />
                {!row.builtIn && !row.held && (row.used || row.revision > 1) && (
                  <Updates
                    props={props}
                    row={row}
                    source={result ?? undefined}
                    used={used}
                    busy={busy || waiting || choosing}
                    lock={setBusy}
                  />
                )}

                {deleting && (
                  <section className="wf-warning">
                    <p>{t('Xóa mẫu và các đánh giá? Các dự án đã tạo từ mẫu vẫn còn.')}</p>
                    <div className="wf-actions">
                      <button type="button" className="pt-ghost" disabled={busy} onClick={erase}>
                        {t('Xóa mẫu')}
                      </button>
                      <button className="pt-quiet" onClick={() => remove(false)} type="button">
                        {t('Hủy')}
                      </button>
                    </div>
                  </section>
                )}

                {info && <p role="status">{info}</p>}
              </>
            )}
          </div>
        </FocusPanel>
      )}
    </div>
  )
}
