import { useMemo, useState } from 'react'
import { Check, ChevronRight, RefreshCw } from 'lucide-react'
import { useLanguage } from '../Language'
import { ChooseBoard, type Destination } from './ChooseBoard'
import type { HubProps } from './TemplateHub'
import type { Listing } from '@/lib/hub'
import type { TemplateBody } from '@/lib/templates'
import type { ProjectPlan } from '@/lib/types'
import { updateChoices, applyUpdate } from '@/lib/template-updates'
import { cloudMessage, writeBoard } from '@/lib/cloud/client'

export default function Updates({
  props,
  row,
  source,
  used,
  busy,
  lock,
}: {
  props: HubProps
  row: Listing
  source?: TemplateBody
  used: () => void
  busy: boolean
  lock: (value: boolean) => void
}) {
  const t = useLanguage()
  const [destination, set] = useState<Destination>()
  const [task, pick] = useState('')
  const [show, open] = useState(false)
  const [error, warn] = useState('')
  const [working, wait] = useState(false)
  const update = !!row.followed && row.followed < row.revision
  const procedure = source && !('project' in source)
  const target = procedure ? task : ''
  const diff = useMemo(() => {
    if (!destination || !source || (!('project' in source) && !target)) return
    try {
      return updateChoices(destination.plan, source, target)
    } catch {
      return null
    }
  }, [destination, source, target])
  const [selected, choose] = useState<{ diff: typeof diff; keys: string[] }>()
  const ids = useMemo(
    () => (selected?.diff === diff ? (selected?.keys ?? []) : []),
    [diff, selected],
  )
  const draft = useMemo(() => {
    if (!destination || !diff || !ids.length) return
    try {
      return applyUpdate(destination.plan, diff.changes, ids)
    } catch {
      return null
    }
  }, [destination, diff, ids])
  async function apply(dest: Destination, next: ProjectPlan, id: string) {
    if (busy || working) return
    lock(true)
    wait(true)
    warn('')
    try {
      if ('role' in dest) {
        const evidence = await props.requestProof(dest, next)
        if (evidence === null) return
        await writeBoard(dest, crypto.randomUUID(), next, undefined, evidence)
        used()
        const problem = await props.cloud.open(dest.id)
        if (problem) {
          warn(t('Đã lưu thay đổi. Mở lại dự án để xem.'))
          return
        }
        props.opened(id)
      } else {
        const issue = props.saveLocal({ ...dest, plan: next }, id)
        if (issue) warn(issue)
        else used()
      }
    } catch (e) {
      warn(t.message(cloudMessage(e)))
    } finally {
      lock(false)
      wait(false)
    }
  }
  return (
    <section className="hub-updates">
      <button
        type="button"
        className="hub-update-head"
        aria-expanded={show}
        onClick={() => open(!show)}
        disabled={busy}
      >
        <RefreshCw size={16} />
        <span>
          {update ? (
            <>
              <b>
                {t('Có phiên bản mới')} · v{row.followed} → v{row.revision}
              </b>
              <small>{t('So sánh với dự án')}</small>
            </>
          ) : (
            t('So sánh với dự án')
          )}
        </span>
        <ChevronRight size={15} />
      </button>
      {show && (
        <div className="hub-update-picker">
          <p>
            {t(
              'Chọn nội dung muốn nhận. Những gì bạn đã làm, hạn và người phụ trách vẫn giữ nguyên. Việc mới sẽ chưa giao cho ai.',
            )}
          </p>
          {!source ? (
            <p role="status">{t('Điền đủ các ô để dùng mẫu.')}</p>
          ) : (
            <>
              <ChooseBoard
                {...props}
                choose={(item) => {
                  set(item)
                  pick('')
                  warn('')
                  choose(undefined)
                }}
                locked={busy}
                empty={t('Chọn dự án')}
              />
              {procedure && destination && (
                <label className="field">
                  <span>{t('Công việc')}</span>
                  <select
                    value={task}
                    disabled={busy}
                    onChange={(e) => {
                      pick(e.target.value)
                      warn('')
                    }}
                  >
                    <option value="">{t('Chọn công việc')}</option>
                    {destination.plan.tasks
                      .filter((x) => x.status !== 'done' && x.workflow)
                      .map((x) => (
                        <option key={x.id} value={x.id}>
                          {x.title}
                        </option>
                      ))}
                  </select>
                </label>
              )}
              {diff === null && (
                <p role="alert">{t('Không thể áp dụng mẫu vào lịch dự án này.')}</p>
              )}
              {diff && !diff.matched && (
                <p role="status">{t('Không tìm thấy việc chung giữa dự án và mẫu.')}</p>
              )}
              {diff?.matched && (
                <>
                  {diff.changes.map((change) => {
                    const checked = ids.includes(change.id)
                    return (
                      <label className="hub-update-line" key={change.id}>
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={busy}
                          onChange={() => {
                            warn('')
                            choose({
                              diff,
                              keys: checked
                                ? ids.filter((k) => k !== change.id)
                                : [...ids, change.id],
                            })
                          }}
                        />
                        <span>
                          <b>{change.label}</b>
                          <small>
                            {change.kind === 'addTask'
                              ? t('Việc mới')
                              : change.kind === 'addSteps'
                                ? t('Thêm bước')
                                : t('Cập nhật hướng dẫn')}
                          </small>
                          {change.before && <del>{change.before}</del>}
                          <ins>{change.after}</ins>
                        </span>
                      </label>
                    )
                  })}
                  {!diff.changes.length && (
                    <small role="status">
                      {t('Không tìm thấy hướng dẫn hoặc bước mới phù hợp.')}
                    </small>
                  )}
                  {!!diff.skipped && (
                    <small>{t('Đã bỏ qua {0} mục đã xong hoặc không khớp.', diff.skipped)}</small>
                  )}
                  {draft === null && (
                    <small role="alert">
                      {t('Kiểm tra hạn và chọn đủ các bước cần làm trước.')}
                    </small>
                  )}
                  {!!diff.changes.length && (
                    <button
                      className="pt-quiet"
                      type="button"
                      disabled={!draft || busy}
                      onClick={() => {
                        if (destination && draft)
                          void apply(
                            destination,
                            draft,
                            diff.changes.find((c) => ids.includes(c.id))!.task,
                          )
                      }}
                    >
                      <Check size={15} />
                      {t('Áp dụng {0} thay đổi', ids.length)}
                    </button>
                  )}
                </>
              )}
            </>
          )}
          {error && <p role="alert">{error}</p>}
        </div>
      )}
    </section>
  )
}
