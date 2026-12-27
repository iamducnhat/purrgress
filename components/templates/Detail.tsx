import { measure } from '@/lib/hosted/usage'
import { TemplateAgent } from '../planning/Assistant'
import { useState, useMemo, useRef } from 'react'
import { ArrowRight, ArrowDown, ArrowUp, Copy, Download, Link2, Pencil, Trash2 } from 'lucide-react'
import { useLanguage } from '../Language'
import { useBeforeLeave } from '../Navigation'
import { previewTemplate } from '@/lib/templates'
import { type Listing, hubRpc, shareUrl, deleteDevice } from '@/lib/hub'
import { todayInZone } from '@/lib/schedule'
import { quickPlan } from '@/lib/quick-plan'
import { replaceTask } from '@/lib/subtasks'
import { validateProjectPlan } from '@/lib/plan-validation'
import { attachProcedure } from '@/lib/workflow'
import { cloudMessage, writeBoard } from '@/lib/cloud/client'
import { Variables, defaults } from './Fill'
import { ChooseBoard, type Destination } from './ChooseBoard'
import { Cover } from './Art'
import {
  HubActions,
  Icons,
  kinds,
  categories,
  visibility,
  Stars,
  hubError,
  downloadDoc,
} from './Common'
import { Preview, TrySteps } from './Preview'
import Reviews from './Reviews'
import type { HubProps } from './TemplateHub'

export function Detail({
  row,
  props,
  reload,
  edit,
  back,
  offline,
}: {
  row: Listing
  props: HubProps
  reload: () => Promise<void>
  edit: (copy: boolean) => void
  back: () => void
  offline: boolean
}) {
  const t = useLanguage()
  const formRef = useRef<HTMLElement>(null)
  const previewRef = useRef<HTMLHeadingElement>(null)
  function jump(target: HTMLElement | null) {
    target?.focus({ preventScroll: true })
    target?.scrollIntoView({ block: 'start' })
  }
  const [today] = useState(() => todayInZone(Intl.DateTimeFormat().resolvedOptions().timeZone))
  const [start, setStart] = useState(today)
  const doc = row.document
  const [values, change] = useState(() => defaults(doc))
  const [name, rename] = useState('')
  const [info, hint] = useState('')
  const [share, show] = useState('')
  const [error, warn] = useState('')
  const [destination, choose] = useState<Destination>()
  const [task, pick] = useState('')
  const [busy, setBusy] = useState(false)
  const [waiting, wait] = useState(false)
  const [deleting, remove] = useState(false)
  const Icon = Icons[row.kind]
  const signed = !!props.cloud.account
  const shareable = !row.held && (row.visibility === 'public' || row.visibility === 'link')
  const tasks = destination?.plan.tasks.filter((i) => i.status !== 'done') ?? []
  useBeforeLeave(() => !busy, busy)
  const { result, issue, body } = useMemo(
    () => previewTemplate(doc, { start, today, values, name }),
    [doc, name, start, today, values],
  )
  function used() {
    if (process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1') measure('template_action', doc.kind)
    if (!row.mine && signed && shareable && !offline)
      void hubRpc('use', { id: row.id }).catch(() => {})
  }
  async function apply() {
    if (busy || waiting || !result) return
    setBusy(true)
    warn('')
    try {
      if ('project' in result) {
        const problem = props.create(result)
        if (problem) warn(problem)
        else used()
        return
      }
      const q = quickPlan(t.language, name.trim() || row.name, result.workflow.title)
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
      if (destination && 'role' in destination) {
        await writeBoard(destination, crypto.randomUUID(), next)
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
        : props.create(next, target.id)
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
      if (row.visibility === 'device') deleteDevice(localStorage, row)
      else await hubRpc('remove', { id: row.id, revision: row.revision })
      back()
    } catch (e) {
      hint(hubError(t, e))
    } finally {
      setBusy(false)
    }
  }
  async function copy() {
    const url = shareUrl(row.id, t.language)
    try {
      await navigator.clipboard.writeText(url)
      hint(t('Đã sao chép liên kết.'))
    } catch {
      show(url)
    }
  }
  return (
    <div className="hub-detail">
      <div className="hub-lead">
        <div className="hub-meta">
          <Icon size={16} />
          <span>
            {t.message(kinds[row.kind])} · {t.message(categories[row.category])} · v{row.revision}
          </span>
          <button
            className="pt-link hub-jump"
            type="button"
            onClick={() => jump(previewRef.current)}
          >
            {t('Xem trước')} <ArrowDown size={15} />
          </button>
        </div>
        <h1>{row.name}</h1>
        <p>{row.description}</p>
        <div className="hub-meta hub-byline">
          {row.byline || t.message(row.mine ? visibility[row.visibility] : 'Cộng đồng')}
          <Stars row={row} />
          {row.uses > 0 && <span>{t('{0} người đã dùng', row.uses)}</span>}
        </div>
        <div className="wf-actions hub-manage">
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
          <button type="button" className="pt-quiet" disabled={busy} onClick={() => edit(true)}>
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
      </div>
      <HubActions>
        <section className="hub-use" tabIndex={-1} ref={formRef} aria-label={t('Điền vào mẫu')}>
          <Cover item={row} />
          <div className="hub-use-content">
            <Variables doc={doc} id={row.id} values={values} change={change} />
            {doc.kind === 'project' ? (
              <label className="field">
                <span>{t('Ngày bắt đầu')}</span>
                <input type="date" value={start} onChange={(e) => setStart(e.target.value)} />
              </label>
            ) : (
              <>
                <ChooseBoard
                  {...props}
                  locked={busy}
                  pending={wait}
                  choose={(b) => {
                    choose(b)
                    pick('')
                    warn('')
                  }}
                  empty={t('Tạo dự án mới trên máy')}
                />
                {destination && (
                  <label className="field">
                    <span>{t('Gắn vào công việc')}</span>
                    <select
                      disabled={busy}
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
                    <small>
                      {tasks.some((i) => i.id === task && i.status === 'in_progress' && !i.subtasks)
                        ? t('Sau khi lưu, tiến độ sẽ tính theo các mục mới và bắt đầu từ 0%.')
                        : t('Các bước mới sẽ nằm sau những bước bạn đã có.')}
                    </small>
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
                  placeholder={'project' in body ? body.project.name : row.name}
                  onChange={(e) => rename(e.target.value)}
                />
              </label>
            )}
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
              disabled={!result || busy || waiting || (!!destination && !task)}
            >
              {destination ? t('Gắn quy trình') : t('Tạo dự án trên máy')}
              <ArrowRight size={17} />
            </button>
          </div>
        </section>
      </HubActions>
      <div className="hub-reading">
        <div className="hub-between hub-group-top">
          <h2 ref={previewRef} tabIndex={-1}>
            {t('Xem trước')}
          </h2>
          <button className="pt-link hub-jump" type="button" onClick={() => jump(formRef.current)}>
            {t('Điền vào mẫu')} <ArrowUp size={15} />
          </button>
        </div>
        {'project' in body ? (
          <Preview key={JSON.stringify([start, values])} plan={body} />
        ) : (
          <TrySteps value={body} key={JSON.stringify(values)} />
        )}
        <TemplateAgent doc={doc} />
        {!offline && (
          <Reviews key={row.id} row={row} signed={signed} signIn={props.signIn} reload={reload} />
        )}
      </div>
    </div>
  )
}
