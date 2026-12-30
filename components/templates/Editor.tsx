import { browserStorage, tabHref } from '@/lib/browser-storage'
import { BackButton } from '../Navigation'
import { DiscardChanges } from '../board/BoardDialog'
import { PolicyLinks } from '@/components/Policy'
import { EditLook } from './Appearance'
import { measure } from '@/lib/hosted/usage'
import { TemplateAgent } from '../planning/Assistant'
import { useState, useEffect, useRef, useLayoutEffect } from 'react'
import { useFieldIssue } from '../FieldIssue'
import { FlowPicker } from '../workflow/TaskProcedure'
import { appendTemplate } from '@/lib/compose'
import {
  ArrowRight,
  Check,
  ChevronDown,
  GitFork,
  Download,
  Eye,
  Globe2,
  Link2,
  Lock,
  Monitor,
} from 'lucide-react'
import { useBeforeLeave } from '../Navigation'
import { useDisplay } from '../Display'
import { authorSettingsPath } from '@/lib/author-links'
import { useLanguage } from '../Language'
import { ProcedureEditor, tidyProcedure, type WorkflowCheck } from '../workflow/Builder'
import { enabled } from '@/lib/cloud/client'
import { LANGUAGE_NAMES, LANGUAGES, type Language } from '@/lib/languages'
import {
  CATEGORIES,
  inferFields,
  templateBody,
  previewTemplate,
  templateIssue,
  type Template,
  type Category,
} from '@/lib/templates'
import { Variables, defaults } from './Fill'
import { todayInZone } from '@/lib/schedule'
import { saveDevice, hubRpc, type Listing, type Summary, type Visibility } from '@/lib/hub'
import { HubActions, categories, visibility, hubError, downloadDoc } from './Common'
import { Slots, EditFields, updateBody } from './EditFields'
import { Preview, TrySteps } from './Preview'
import { ProjectFlows } from './ProjectFlows'

function TestTemplate({ doc }: { doc: Template }) {
  const t = useLanguage()
  const [values, change] = useState(() => defaults(doc))
  const [today] = useState(() => todayInZone(Intl.DateTimeFormat().resolvedOptions().timeZone))
  const { body, result: instance } = previewTemplate(doc, { today, start: today, values })
  const key = JSON.stringify(values)
  return (
    <>
      {doc.fields.length > 0 && (
        <>
          <p>{t('Điền thử ở đây. Các giá trị này không được lưu vào mẫu.')}</p>
          <Variables doc={doc} values={values} change={change} />
          {!instance && (
            <small role="status">{t('Kiểm tra các giá trị trước khi dùng mẫu.')}</small>
          )}
        </>
      )}
      {'project' in body ? <Preview key={key} plan={body} /> : <TrySteps key={key} value={body} />}
    </>
  )
}
export type Draft = { doc: Template; original?: Listing; account?: string }
export function Editor({
  draft,
  owner,
  signIn,
  done,
  exit,
}: {
  draft: Draft
  owner?: string
  signIn: () => void
  done: (id: string) => void
  exit: () => void
}) {
  const t = useLanguage()
  const original = draft.original
  const [doc, set] = useState(draft.doc)
  const { prefs } = useDisplay()
  const author = prefs?.author
  const [pen, sign] = useState('')
  const linkName = original?.visibility === 'link' ? original.byline : ''
  const [byline, type] = useState(linkName)
  const [access, change] = useState<Visibility>(original?.visibility ?? 'device')
  const [preview, show] = useState<Template>()
  const [picking, pick] = useState(false)
  const [note, notify] = useState('')
  function include(other: Template) {
    if (doc.kind === 'project' || other.kind === 'project') return
    try {
      const pristine =
        !original &&
        doc.procedure === draft.doc.procedure &&
        doc.procedure.workflow.nodes.length === 1 &&
        !doc.procedure.workflow.nodes[0].instructions
      if (pristine) {
        set({
          ...structuredClone(other),
          language: doc.language,
          name: doc.name === draft.doc.name ? other.name : doc.name,
          description: doc.description || other.description,
          category: doc.category === draft.doc.category ? other.category : doc.category,
        })
        notify(t('Đã chép các bước và biến. Bạn có thể ghép thêm quy trình khác.'))
      } else {
        const { template, renamed, shared } = appendTemplate(doc, other)
        set(template)
        notify(
          [
            t('Đã thêm nhánh. Mở một bước để chọn các bước cần xong trước ở nhánh khác.'),
            shared.length ? t('Biến dùng chung') + ' · ' + shared.join(', ') : '',
            ...Array.from(renamed, ([old, key]) => old + ' → ' + key),
          ]
            .filter(Boolean)
            .join(' '),
        )
      }
      pick(false)
      alert('')
    } catch {
      notify(t('Một mẫu có tối đa 16 nhánh, 100 mục theo dõi và 40 biến.'))
    }
  }
  const [error, alert] = useState('')
  const missing = useFieldIssue()
  const workflowCheck = useRef<WorkflowCheck>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const previous = useRef(preview)
  useLayoutEffect(() => {
    if (previous.current === preview) return
    previous.current = preview
    heading.current?.focus({ preventScroll: true })
    window.scrollTo(0, 0)
  }, [preview])
  const [busy, wait] = useState(false)
  const [leaving, askToLeave] = useState(false)
  const [approved, accept] = useState('')
  const publishing = access === 'public'
  const locked = publishing && !!owner && (!prefs?.ready || prefs.userId !== owner || prefs.saving)
  const signature = publishing
    ? author?.revision
      ? author.name
      : pen
    : access === 'link'
      ? byline
      : ''
  const consent = JSON.stringify([access, owner, publishing ? author?.revision : null, signature])
  const confirmed = approved === consent
  const confirm = (yes: boolean) => accept(yes ? consent : '')
  const external = access === 'link' || access === 'public'
  const prior =
    original && (original.visibility === 'device') === (access === 'device') ? original : undefined
  const dirty =
    doc !== draft.doc ||
    byline !== linkName ||
    !!pen ||
    access !== (original?.visibility ?? 'device')
  function leave() {
    return !busy && (!dirty || window.confirm(t('Bỏ những thay đổi chưa lưu?')))
  }
  useBeforeLeave(leave, dirty || busy)
  useEffect(() => {
    if (!dirty && !busy) return
    function block(e: BeforeUnloadEvent) {
      e.preventDefault()
      e.returnValue = true
    }
    window.addEventListener('beforeunload', block)
    return () => window.removeEventListener('beforeunload', block)
  }, [dirty, busy])
  function check() {
    alert('')
    if (!doc.name.trim()) return missing.report('name', 'Đặt tên cho mẫu.')
    if (!doc.description.trim())
      return missing.report('description', 'Mô tả ngắn gọn mẫu này giúp làm gì.')
    if (workflowCheck.current && !workflowCheck.current.validate()) return
    const prepared = {
      ...doc,
      name: doc.name.trim(),
      description: doc.description.trim(),
      fields: inferFields(templateBody(doc), doc.fields).map((f) => ({
        ...f,
        label: f.label.trim(),
        ...(f.options ? { options: f.options.map((v) => v.trim()).filter(Boolean) } : {}),
      })),
    }
    const next =
      prepared.kind === 'project'
        ? prepared
        : updateBody(prepared, tidyProcedure(prepared.procedure))
    const why = templateIssue(next)
    if (why) {
      alert(hubError(t, Error(why)))
      return
    }
    show(next)
    confirm(false)
  }
  async function save() {
    if (busy || locked || !preview || (external && !confirmed)) return
    wait(true)
    alert('')
    try {
      const item =
        access === 'device'
          ? saveDevice(browserStorage(), preview, prior)
          : await hubRpc<Summary>('save', {
              document: preview,
              visibility: access,
              byline: signature.trim(),
              userId: owner,
              ...(publishing ? { authorRevision: author?.revision } : {}),
              ...(prior ? { id: prior.id, revision: prior.revision } : {}),
            })
      if (process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1' && access === 'public')
        measure('template_action', 'published')
      if (publishing || prior?.visibility === 'public') void prefs?.refresh()
      done(item.id)
    } catch (e) {
      if (e instanceof Error && e.message === 'stale_preferences') {
        confirm(false)
        void prefs?.refresh()
      }
      alert(
        access === 'device' && e instanceof DOMException
          ? t(
              'Không thể lưu trên trình duyệt này. Hãy kiểm tra dung lượng hoặc quyền lưu dữ liệu. Bạn vẫn có thể tải bản JSON.',
            )
          : hubError(t, e),
      )
    } finally {
      wait(false)
    }
  }
  if (original && original.visibility !== 'device' && draft.account !== owner)
    return (
      <BackButton className="hub-back" onBack={exit} label={t('Thư viện mẫu')} />
    )
  return (
    <>
      {leaving && <DiscardChanges onKeep={() => askToLeave(false)} onDiscard={exit} />}
      <BackButton
        className="hub-back"
        label={preview ? t('Sửa mẫu') : t('Quay lại')}
        disabled={busy}
        onBack={() => {
          if (preview) {
            show(undefined)
            alert('')
          } else if (dirty) askToLeave(true)
          else exit()
        }}
      />
      <div className="hub-detail hub-compose">
        <div className="hub-lead">
          <h1 tabIndex={-1} ref={heading}>
            {preview ? preview.name : original ? t('Sửa mẫu') : t('Tạo mẫu')}
          </h1>
          <p>
            {preview
              ? preview.description
              : t('Mỗi lần dùng mẫu, bạn sẽ có một bản mới với tiến độ từ đầu.')}
          </p>
        </div>
        <div className="hub-reading">
          {preview ? (
            <div className="hub-proof">
              <h2>{t('Xem trước')}</h2>
              <TestTemplate doc={preview} />
              {!!preview.fields.length && (
                <>
                  <h3>{t('Biến của mẫu')}</h3>
                  {preview.fields.map((f) => (
                    <p key={f.key}>
                      <code>{'{{' + f.key + '}}'}</code> · {f.label} · {f.default || '—'}{' '}
                      {f.options?.join(' / ')}
                    </p>
                  ))}
                </>
              )}
              <details className="hub-fold">
                <summary>
                  {t('Xem toàn bộ tệp JSON')} <ChevronDown size={16} />
                </summary>
                <pre>{JSON.stringify(preview, null, 2)}</pre>
              </details>
              <button type="button" className="pt-quiet" onClick={() => downloadDoc(preview)}>
                <Download size={16} />
                {t('Tải JSON')}
              </button>
            </div>
          ) : (
            <>
              <TemplateAgent doc={doc} />
              <div className="hub-paper hub-panel">
                <label className="field">
                  <span>{t('Tên mẫu')}</span>
                  <input
                    {...missing.field('name')}
                    value={doc.name}
                    required
                    maxLength={120}
                    onChange={(e) => set({ ...doc, name: e.target.value })}
                  />
                </label>
                {missing.hint('name')}
                <label className="field">
                  <span>{t('Mẫu này giúp làm gì?')}</span>
                  <textarea
                    rows={3}
                    required
                    {...missing.field('description')}
                    value={doc.description}
                    maxLength={640}
                    onChange={(e) => set({ ...doc, description: e.target.value })}
                  />
                </label>
                {missing.hint('description')}
                <div className="hub-edit-pair">
                  <label className="field">
                    <span>{t('Danh mục')}</span>
                    <select
                      value={doc.category}
                      onChange={(e) => set({ ...doc, category: e.target.value as Category })}
                    >
                      {CATEGORIES.map((key) => (
                        <option key={key} value={key}>
                          {t.message(categories[key])}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="field">
                    <span>{t('Ngôn ngữ')}</span>
                    <select
                      value={doc.language}
                      onChange={(e) => {
                        const language = e.target.value as Language
                        set(
                          doc.kind === 'project'
                            ? {
                                ...doc,
                                language,
                                plan: { ...doc.plan, project: { ...doc.plan.project, language } },
                              }
                            : { ...doc, language },
                        )
                      }}
                    >
                      {LANGUAGES.map((key) => (
                        <option key={key} value={key}>
                          {LANGUAGE_NAMES[key]}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                {doc.kind === 'project' ? (
                  <>
                    <Slots doc={doc} change={set} />
                    <ProjectFlows doc={doc} change={set} />
                  </>
                ) : (
                  <>
                    {picking ? (
                      <FlowPicker include={include} close={() => pick(false)} />
                    ) : (
                      <div className="wf-actions">
                        <button
                          className="pt-ghost"
                          type="button"
                          onClick={() => {
                            notify('')
                            pick(true)
                          }}
                        >
                          <GitFork size={16} />
                          {t('Ghép quy trình có sẵn')}
                        </button>
                      </div>
                    )}
                    {note && (
                      <p role="status" className="pt-hint">
                        {note}
                      </p>
                    )}
                    <ProcedureEditor
                      validation={workflowCheck}
                      forTemplate
                      value={doc.procedure}
                      change={(p) => {
                        notify('')
                        set(updateBody(doc, p))
                      }}
                    />
                  </>
                )}
              </div>
              <div className="hub-paper">
                <EditFields doc={doc} change={set} />
              </div>
              <EditLook doc={doc} change={set} />
            </>
          )}
        </div>
        <HubActions>
          <section className="hub-use hub-use-content">
            <h2>{t('Ai xem được?')}</h2>
            {(['device', 'private', 'link', 'public'] as const).map((v, i) => {
              const Icon = [Monitor, Lock, Link2, Globe2][i]
              return (
                (enabled || v === 'device') && (
                  <button
                    key={v}
                    type="button"
                    className="hub-access"
                    aria-pressed={access === v}
                    disabled={busy}
                    onClick={() => {
                      change(v)
                      confirm(false)
                      alert('')
                    }}
                  >
                    <Icon size={17} />
                    <span>{t.message(visibility[v])}</span>
                    {access === v && <Check size={16} />}
                  </button>
                )
              )
            })}
            {publishing && owner && locked && (
              <div role="status" className="hub-pen">
                {prefs?.offline ? (
                  <>
                    <span>{t('Chưa tải được cài đặt từ tài khoản.')}</span>
                    <button type="button" className="pt-link" onClick={prefs.refresh}>
                      {t('Thử lại')}
                    </button>
                  </>
                ) : (
                  t('Đang tải…')
                )}
              </div>
            )}
            {publishing && owner && !locked && author?.revision ? (
              <div className="hub-pen">
                <span>{t('Tên tác giả')}</span>
                <strong>{author.name || t('Dùng mã tác giả')}</strong>
                <a
                  className="pt-link"
                  href={tabHref(authorSettingsPath(t.language))}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {t('Sửa hồ sơ')} ↗
                </a>
              </div>
            ) : null}
            {(access === 'link' || (publishing && !!owner && !locked && !author?.revision)) && (
              <label className="field">
                <span>{t('Bút danh (không bắt buộc)')}</span>
                <input
                  maxLength={48}
                  value={publishing ? pen : byline}
                  placeholder={t('Mực Tím')}
                  autoComplete="off"
                  onChange={(e) => {
                    if (publishing) sign(e.target.value)
                    else type(e.target.value)
                    confirm(false)
                  }}
                />
              </label>
            )}
            {prior && !!(prior.languages?.length || prior.pending || prior.accepting) && (
              <small role="status">
                {prior.visibility !== access
                  ? t('Đổi phạm vi chia sẻ sẽ gỡ các bản dịch của cộng đồng và ngừng nhận bản mới.')
                  : t('Khi lưu phiên bản mới, bản dịch cũ sẽ tạm ẩn đến khi được cập nhật.')}
              </small>
            )}
            {original && !prior && (
              <small>
                {original.visibility === 'public' || original.visibility === 'link'
                  ? t(
                      'Bạn đang lưu một bản sao. Để ngừng chia sẻ bản gốc, hãy chọn “{0}”.',
                      t('Riêng tư'),
                    )
                  : t('Bạn sẽ lưu thêm một bản. Bản gốc vẫn ở chỗ cũ.')}
              </small>
            )}
            {access === 'public' && (
              <>
                <small>{t('Mọi người có thể tìm, tải và đánh giá mẫu trong thư viện.')}</small>
                <small>
                  {t('Mẫu này sẽ xuất hiện cùng các mẫu công khai khác trên trang tác giả.')}
                </small>
                {owner && !locked && !author?.revision && (
                  <small>{t('Mọi mẫu công khai sẽ dùng bút danh này. Bạn có thể đổi sau.')}</small>
                )}
              </>
            )}
            {access === 'link' && (
              <small>{t('Ai có liên kết đều có thể mở, sao chép và gửi lại mẫu.')}</small>
            )}
            {access === 'device' && <small>{t('Xóa dữ liệu trình duyệt sẽ xóa mẫu này.')}</small>}
            {preview && external && (
              <label className="hub-consent">
                <input
                  type="checkbox"
                  checked={confirmed}
                  disabled={busy || locked || !owner}
                  onChange={(e) => confirm(e.target.checked)}
                />
                <span>
                  {t(
                    'Tôi có quyền chia sẻ mẫu này và đã kiểm tra tên riêng, tài liệu và giá trị mặc định.',
                  )}
                </span>
              </label>
            )}
            {access !== 'private' && <PolicyLinks mode="terms" />}
            {error && <div role="alert">{error}</div>}
            {!preview ? (
              <button type="button" className="primary-action" onClick={check}>
                <Eye size={17} />
                {t('Xem trước khi lưu')}
              </button>
            ) : access !== 'device' && !owner ? (
              <button className="primary-action" type="button" onClick={signIn}>
                {t('Đăng nhập để tiếp tục.')}
              </button>
            ) : (
              <button
                type="button"
                className="primary-action"
                disabled={busy || locked || (external && !confirmed)}
                onClick={save}
              >
                {access === 'public' ? t('Đăng lên thư viện') : t('Lưu mẫu')}
                <ArrowRight size={16} />
              </button>
            )}
          </section>
        </HubActions>
      </div>
    </>
  )
}
