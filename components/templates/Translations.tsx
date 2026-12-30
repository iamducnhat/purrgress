import { BackButton } from '../Navigation'
import { DiscardChanges } from '../board/BoardDialog'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, ChevronRight, Download, Languages, Pencil, X } from 'lucide-react'
import { LANGUAGES, LANGUAGE_NAMES, type Language } from '@/lib/languages'
import { hubRpc, type Listing, type HubAction } from '@/lib/hub'
import { type Template, readTemplate, parseTemplate, type Values } from '@/lib/templates'
import {
  editionDifferences,
  phrases,
  preservesWords,
  reuseWords,
  translateTemplate,
  type TranslationDesk,
  type TranslationFile,
} from '@/lib/template-locales'
import { searchText } from '../board/board-logic'
import { useBeforeLeave } from '../Navigation'
import { useLanguage } from '../Language'
import { hubError, downloadDoc } from './Common'
import type { Translator } from '@/lib/i18n'

type Submission = TranslationDesk['entries'][number]
type Job = { language: Language; initial: Values; credit: string }
type Preview = { doc: Template; edition?: Submission; version?: number; job?: Job }
type Action = 'approve' | 'withdraw' | 'translation_mode' | 'propose'

function locationLabel(key: string, t: Translator) {
  const pieces = key.replace(/^\//, '').split('/')
  const names: Record<string, string> = {
    name: t('Tên mẫu'),
    description: t('Mô tả'),
    field: t('Biến'),
    label: t('Nhãn'),
    options: t('Lựa chọn'),
    objective: t('Mục tiêu'),
    project: t('Dự án'),
    tasks: t('Công việc'),
    people: t('Thành viên'),
    goals: t('Mục tiêu'),
    role: t('Vai trò'),
    periods: t('Kỳ'),
    milestones: t('Mốc bàn giao'),
    successCriteria: t('Kết quả cần đạt'),
    workflow: t('Quy trình'),
    nodes: t('Bước'),
    chains: t('Nhánh'),
    instructions: t('Hướng dẫn'),
    criteria: t('Tiêu chí hoàn thành'),
    subtasks: t('Việc con'),
    inputs: t('Đầu vào'),
    outputs: t('Đầu ra'),
    input: t('Đầu vào'),
    output: t('Đầu ra'),
    definitionOfDone: t('Tiêu chí hoàn thành'),
    default: t('Mặc định'),
    unit: t('Đơn vị'),
    title: t('Tên'),
    group: t('Nhóm'),
    details: t('Chi tiết'),
  }
  return pieces
    .map((k, i) =>
      /^\d+$/.test(k)
        ? String(1 + Number(k))
        : i === 1 && pieces[0] === 'field'
          ? k
          : k === 'name' && i > 0
            ? t('Tên')
            : (names[k] ?? k),
    )
    .join(' · ')
}

function Differences({ source, target }: { source: Template; target: Template }) {
  const t = useLanguage()
  const diffs = useMemo(() => editionDifferences(source, target), [source, target])
  const [take, more] = useState(32)
  return (
    <section className="hub-phrases">
      {diffs.slice(0, take).map((p) => (
        <div className="hub-phrase" key={p.key}>
          <small>{locationLabel(p.key, t)}</small>
          <p>{p.from ?? '—'}</p>
          <p>{p.to ?? '—'}</p>
        </div>
      ))}
      {take < diffs.length && (
        <button type="button" className="pt-quiet" onClick={() => more(take + 50)}>
          {t('Xem thêm')}
        </button>
      )}
    </section>
  )
}

function TranslateFields({
  row,
  job,
  save,
  dirty,
  locked,
}: {
  row: Listing
  job: Job
  save: (next: Preview) => void
  dirty: (value: boolean) => void
  locked: boolean
}) {
  const t = useLanguage()
  const [credit, sign] = useState(job.credit)
  const [words, update] = useState(job.initial)
  const [query, search] = useState('')
  const [missing, only] = useState<Set<string>>()
  const [take, more] = useState(24)
  const [issue, warn] = useState('')
  const [info, say] = useState('')
  const all = useMemo(() => phrases(row.document), [row])
  const filled = all.filter((x) => words[x.key]?.trim()).length
  const needle = searchText(query.trim())
  const visible = all.filter(
    (p) =>
      (!missing || missing.has(p.key)) &&
      (!needle || searchText(p.text + ' ' + (words[p.key] ?? '')).includes(needle)),
  )
  function render(download = false) {
    warn('')
    if (
      /[@\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(credit) ||
      credit.trim().toLowerCase() === 'purrgress'
    ) {
      warn(t('Chọn bút danh khác. Tên Purrgress và ký tự @ không dùng được.'))
      return
    }
    try {
      const doc = translateTemplate(row.document, job.language, words)
      if (download) {
        downloadDoc(doc, 'purrgress-' + doc.language + '.json')
        return
      }
      save({ doc, job: { language: job.language, initial: words, credit: credit.trim() } })
    } catch {
      warn(t('Kiểm tra các biến trong dấu ngoặc, giới hạn độ dài và các lựa chọn bị trùng.'))
    }
  }
  return (
    <fieldset className="hub-locale-form" disabled={locked}>
      <label className="field">
        <span>{t('Tên ghi công')}</span>
        <input
          value={credit}
          onChange={(e) => {
            sign(e.target.value)
            dirty(true)
          }}
          maxLength={48}
          placeholder={t('Để trống nếu muốn ẩn danh')}
        />
        <small>{t('Tên này hiện bên cạnh bản dịch sau khi được duyệt.')}</small>
      </label>
      <p>{t('Giữ nguyên các biến trong ngoặc nhọn. Để trống để dùng câu gốc.')}</p>
      <div className="hub-locale-filter">
        <input
          type="search"
          value={query}
          onChange={(e) => {
            search(e.target.value)
            more(24)
          }}
          aria-label={t('Tìm câu')}
          placeholder={t('Tìm câu')}
        />
        <label>
          <input
            type="checkbox"
            checked={!!missing}
            onChange={(e) => {
              only(
                e.target.checked
                  ? new Set(all.filter((p) => !words[p.key]?.trim()).map((p) => p.key))
                  : undefined,
              )
              more(24)
            }}
          />
          {t('Chưa dịch')}
        </label>
        <span>
          {filled}/{all.length}
        </span>
      </div>
      <div className="hub-phrases">
        {!visible.length && <p>{t('Không còn câu nào trong bộ lọc này.')}</p>}
        {visible.slice(0, take).map((p) => {
          const value = words[p.key] ?? ''
          const invalid = !!value.trim() && !preservesWords(p.text, value)
          return (
            <label key={p.key} className="hub-phrase">
              <small>{locationLabel(p.key, t)}</small>
              <span>{p.text}</span>
              <textarea
                rows={p.text.length > 140 ? 4 : 2}
                value={value}
                aria-invalid={invalid}
                lang={job.language}
                placeholder={LANGUAGE_NAMES[job.language]}
                onChange={(e) => {
                  update({ ...words, [p.key]: e.target.value })
                  warn('')
                  dirty(true)
                }}
              />
              {invalid && <small role="alert">{t('Giữ nguyên các biến của câu gốc.')}</small>}
            </label>
          )
        })}
        {take < visible.length && (
          <button type="button" className="pt-quiet" onClick={() => more(take + 32)}>
            {t('Xem thêm')}
          </button>
        )}
      </div>
      <details className="hub-locale-files">
        <summary>{t('Dịch bằng tệp JSON')}</summary>
        <p>{t('Tải mẫu về để dịch. Khi nhập lại, Purrgress chỉ lấy câu chữ khớp với mẫu này.')}</p>
        <div className="wf-actions">
          <button type="button" className="pt-quiet" onClick={() => downloadDoc(row.document)}>
            <Download size={16} />
            {t('Tải bản gốc')}
          </button>
          <button
            type="button"
            className="pt-quiet"
            disabled={!filled}
            onClick={() => render(true)}
          >
            {t('Tải bản dịch')}
          </button>
          <label className="pt-quiet hub-translation-upload">
            {t('Nhập JSON')}
            <input
              type="file"
              accept=".json,application/json"
              onChange={async (e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                if (!file) return
                try {
                  if (file.size > 2 * 1024 * 1024) throw Error()
                  const imported = parseTemplate(await file.text())
                  if (
                    imported.kind !== row.kind ||
                    ![row.language, job.language].includes(imported.language)
                  )
                    throw Error()
                  const parsed = reuseWords(row.document, row.document, imported)
                  const count = Object.keys(parsed).length
                  if (!count) throw Error()
                  if (filled && !window.confirm(t('Thay các câu đã dịch bằng nội dung tệp?')))
                    return
                  update(parsed)
                  warn('')
                  dirty(true)
                  only(undefined)
                  say(t('Đã nhập {0} câu.', count))
                } catch {
                  say('')
                  warn(t('Kiểm tra nội dung mẫu, các trường bắt buộc và giới hạn 512 KB.'))
                }
              }}
            />
          </label>
        </div>
        {info && <small role="status">{info}</small>}
      </details>
      {issue && (
        <p className="form-error" role="alert">
          {issue}
        </p>
      )}
      <div className="hub-locale-save">
        <small>{t('{0} câu sẽ dùng bản gốc.', all.length - filled)}</small>
        <button
          type="button"
          className="primary-action"
          disabled={!filled}
          onClick={() => render()}
        >
          {t('Xem trước')} <ChevronRight size={15} />
        </button>
      </div>
    </fieldset>
  )
}

export default function Translations({
  row,
  reload,
  exit,
  edit,
}: {
  row: Listing
  reload: () => Promise<void>
  exit: () => void
  edit: (doc: Template) => void
}) {
  const t = useLanguage()
  const [desk, set] = useState<TranslationDesk>()
  const possible = LANGUAGES.filter((l) => l !== row.language)
  const [selected, pick] = useState<Language>(
    possible.includes(t.language) ? t.language : possible[0],
  )
  const [job, start] = useState<Job>()
  const [preview, show] = useState<Preview>()
  const [remove, ask] = useState<Submission>()
  const [error, warn] = useState('')
  const [note, announce] = useState('')
  const [dirty, changed] = useState(false)
  const [leaving, askToLeave] = useState(false)
  const [busy, wait] = useState(false)
  const lock = useRef(false)
  const root = useRef<HTMLHeadingElement>(null)
  const canWrite = row.mine || desk?.accepting
  const level = preview?.edition
  const target = preview?.doc.language ?? job?.language
  const swap = target && row.languages?.find((x) => x.language === target)
  function top() {
    requestAnimationFrame(() => {
      root.current?.focus({ preventScroll: true })
      root.current?.scrollIntoView({ block: 'start' })
    })
  }
  const leave = () => !lock.current && (!dirty || confirm(t('Bỏ những thay đổi chưa lưu?')))
  useBeforeLeave(leave, dirty || busy)
  useEffect(() => {
    if (!dirty) return
    const block = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = true
    }
    window.addEventListener('beforeunload', block)
    return () => window.removeEventListener('beforeunload', block)
  }, [dirty])
  useEffect(() => {
    let live = true
    void hubRpc<TranslationDesk>('translation_desk', { id: row.id })
      .then((x) => {
        if (!live) return
        if (x.revision !== row.revision) warn(t('Mẫu đã thay đổi. Hãy mở lại trước khi sửa.'))
        else set(x)
      })
      .catch((e) => {
        if (live) warn(hubError(t, e))
      })
    return () => {
      live = false
    }
  }, [row.id, row.revision, t])
  function reset() {
    changed(false)
    start(undefined)
    show(undefined)
    ask(undefined)
    warn('')
    top()
  }
  function back() {
    if (busy) return
    if (preview) {
      show(undefined)
      warn('')
      top()
      return
    }
    if (lock.current) return
    if (dirty) askToLeave(true)
    else if (job) reset()
    else exit()
  }
  async function run(fn: () => Promise<void>) {
    if (lock.current) return
    lock.current = true
    wait(true)
    warn('')
    announce('')
    try {
      await fn()
    } catch (e) {
      warn(
        e instanceof Error && e.message === 'invalid_translation'
          ? t('Kiểm tra các biến trong dấu ngoặc, giới hạn độ dài và các lựa chọn bị trùng.')
          : e instanceof Error && e.message === 'template_limit'
            ? t('Chủ mẫu cần xem bớt các bản dịch đang chờ.')
            : hubError(t, e),
      )
      top()
    } finally {
      lock.current = false
      wait(false)
    }
  }
  function save(op: Action, extra: object, msg: string) {
    const action: HubAction = op
    return run(async () => {
      if (!desk || desk.revision !== row.revision) throw Error('stale')
      await hubRpc(action, { id: row.id, revision: row.revision, serial: desk.serial, ...extra })
      reset()
      announce(msg)
      const [data] = await Promise.all([
        hubRpc<TranslationDesk>('translation_desk', { id: row.id }),
        reload(),
      ])
      set(data)
    })
  }
  function open(entry: Submission, update = false) {
    void run(async () => {
      const file = await hubRpc<TranslationFile>('translation', { id: row.id, edition: entry.id })
      const doc = readTemplate(file.document)
      if (update) {
        const base = file.source ? readTemplate(file.source) : row.document
        start({
          language: entry.language,
          initial: reuseWords(row.document, base, doc),
          credit: entry.credit,
        })
      } else show({ doc, edition: entry })
      top()
    })
  }
  return (
    <section className="hub-locales">
      {leaving && (
        <DiscardChanges
          onKeep={() => askToLeave(false)}
          onDiscard={() => {
            askToLeave(false)
            if (job) reset()
            else exit()
          }}
        />
      )}
      <BackButton className="hub-back" onBack={back} disabled={busy}
        label={preview?.job ? t('Sửa bản dịch') : job || preview ? t('Bản dịch') : t('Quay lại')} />
      <h1 ref={root} tabIndex={-1}>
        {row.name}
      </h1>
      <div className="hub-meta">
        <Languages size={16} />
        {LANGUAGE_NAMES[row.language]} · v{row.revision}
        {target && <> → {LANGUAGE_NAMES[target]}</>}
        {preview?.version && <> · v{preview.version}</>}
      </div>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {note && (
        <p role="status" className="hub-locale-status">
          <Check size={16} />
          {note}
        </p>
      )}
      {preview ? (
        <section className="hub-locale-form">
          <h2>{preview.version ? t('Lịch sử phiên bản') : t('Xem lại bản dịch')}</h2>
          {preview.version ? (
            <p>{t('Các câu đã đổi được đặt cạnh nhau. Tải JSON nếu bạn cần xem cả cấu trúc.')}</p>
          ) : (
            <p>{t('Bản dịch của {0}', preview.job?.credit || level?.credit || t('Ẩn danh'))}</p>
          )}
          {level && level.revision !== row.revision && (
            <p>{t('Mẫu gốc đã đổi. Chỉ những câu còn khớp mới được giữ khi sửa bản dịch.')}</p>
          )}
          <Differences source={row.document} target={preview.doc} />
          {swap && (preview.job || (row.mine && level && !level.published)) && (
            <p>{t('Khi đăng, bản này sẽ thay bản dịch hiện tại.')}</p>
          )}
          {preview.job && (
            <p>
              {row.mine
                ? t('Người dùng mẫu sẽ thấy bản dịch này ngay sau khi bạn đăng.')
                : t('Chủ mẫu sẽ xem bản dịch và tên ghi công trước khi đăng.')}
            </p>
          )}
          <div className="wf-actions">
            {preview.version && (
              <button
                type="button"
                disabled={busy}
                className="primary-action"
                onClick={() => edit(preview.doc)}
              >
                {t('Sửa bản sao')}
              </button>
            )}
            {preview.job && (
              <button
                type="button"
                disabled={busy}
                className="primary-action"
                onClick={() =>
                  void save(
                    'propose',
                    {
                      document: preview.doc,
                      language: preview.doc.language,
                      credit: preview.job?.credit,
                    },
                    row.mine ? t('Đã đăng bản dịch.') : t('Đã gửi bản dịch cho chủ mẫu.'),
                  )
                }
              >
                {row.mine ? t('Đăng bản dịch') : t('Gửi chủ mẫu duyệt')}
              </button>
            )}
            {level && row.mine && level.revision === row.revision && !level.published && (
              <button
                type="button"
                className="primary-action"
                disabled={busy}
                onClick={() => void save('approve', { edition: level.id }, t('Đã đăng bản dịch.'))}
              >
                {t('Duyệt và đăng')}
              </button>
            )}
            <button className="pt-quiet" type="button" onClick={() => downloadDoc(preview.doc)}>
              <Download size={15} />
              {t('Tải JSON')}
            </button>
          </div>
        </section>
      ) : job ? (
        <TranslateFields
          row={row}
          job={job}
          dirty={changed}
          locked={busy}
          save={(preview) => {
            show(preview)
            top()
          }}
        />
      ) : !desk ? (
        !error ? (
          <p role="status">{t('Đang tải…')}</p>
        ) : null
      ) : (
        <>
          {row.mine && row.visibility === 'public' && (
            <label className="pg-opt-in">
              <input
                type="checkbox"
                checked={desk.accepting}
                disabled={busy}
                onChange={(e) =>
                  void save(
                    'translation_mode',
                    { accepting: e.target.checked },
                    e.target.checked ? t('Đang nhận bản dịch.') : t('Đã ngừng nhận bản dịch.'),
                  )
                }
              />
              <span>
                {t('Nhận bản dịch từ cộng đồng')}
                <small>{t('Chỉ bạn mới có thể đăng hoặc thay bản dịch của mẫu này.')}</small>
              </span>
            </label>
          )}
          <section className="hub-locale-form">
            <h2>{t('Bản dịch')}</h2>
            {canWrite && (
              <div className="hub-locale-new wf-actions">
                <label className="field">
                  <span>{t('Dịch sang')}</span>
                  <select
                    value={selected}
                    onChange={(e) => pick(e.target.value as Language)}
                    disabled={busy}
                  >
                    {possible.map((l) => (
                      <option key={l} value={l}>
                        {LANGUAGE_NAMES[l]}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  type="button"
                  className="primary-action"
                  disabled={busy}
                  onClick={() => {
                    const old = desk.entries.find((x) => x.mine && x.language === selected)
                    if (old) {
                      open(old, true)
                      return
                    }
                    start({ language: selected, initial: {}, credit: row.mine ? row.byline : '' })
                    announce('')
                    warn('')
                    top()
                  }}
                >
                  <Pencil size={15} />
                  {t('Dịch mẫu')}
                </button>
              </div>
            )}
            {desk.entries.map((entry) => (
              <div key={entry.id} className="hub-translation-row">
                <span>
                  <strong>
                    {LANGUAGE_NAMES[entry.language]} · {entry.credit || t('Ẩn danh')}
                  </strong>
                  <small>
                    v{entry.revision} ·{' '}
                    {entry.revision !== row.revision
                      ? t('Cần cập nhật')
                      : entry.published
                        ? t('Đã đăng')
                        : t('Chờ duyệt')}
                  </small>
                </span>
                {remove === entry ? (
                  <div className="wf-actions">
                    <small>{t('Gỡ bản dịch này? Các dự án đã tạo vẫn giữ nguyên.')}</small>
                    <button
                      type="button"
                      className="pt-quiet"
                      disabled={busy}
                      onClick={() => ask(undefined)}
                    >
                      {t('Hủy')}
                    </button>
                    <button
                      type="button"
                      className="pt-quiet"
                      disabled={busy}
                      onClick={() =>
                        void save('withdraw', { edition: entry.id }, t('Đã gỡ bản dịch.'))
                      }
                    >
                      {t('Gỡ bản dịch')}
                    </button>
                  </div>
                ) : (
                  <div className="wf-actions">
                    <button
                      type="button"
                      disabled={busy}
                      className="pt-quiet"
                      onClick={() => open(entry)}
                    >
                      {row.mine && !entry.published ? t('Xem lại bản dịch') : t('Xem trước')}
                    </button>
                    {entry.mine && canWrite && (
                      <button
                        type="button"
                        disabled={busy}
                        className="pt-link"
                        onClick={() => open(entry, true)}
                      >
                        {t('Sửa bản dịch')}
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busy}
                      className="pt-link"
                      onClick={() => ask(entry)}
                    >
                      <X size={14} />
                      {entry.published || entry.mine ? t('Gỡ bản dịch') : t('Từ chối')}
                    </button>
                  </div>
                )}
              </div>
            ))}
            {!desk.entries.length && <p>{t('Chưa có bản dịch.')}</p>}
          </section>
          {row.mine && !!desk.history.length && (
            <section className="hub-locale-form">
              <h2>{t('Lịch sử phiên bản')}</h2>
              <p>
                {t('Chỉ bạn thấy tối đa 12 phiên bản trước. Dự án đã tạo không tự đổi theo mẫu.')}
              </p>
              {desk.history.map((h) => (
                <button
                  key={h.revision}
                  type="button"
                  className="pg-archive-row"
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      const prev = await hubRpc<{ document: Template }>('edition_source', {
                        id: row.id,
                        source: h.revision,
                      })
                      show({ doc: readTemplate(prev.document), version: h.revision })
                      top()
                    })
                  }
                >
                  <b>
                    v{h.revision} · {h.name}
                  </b>
                  <small>{new Date(h.updated).toLocaleDateString(t.language)}</small>
                  <ChevronRight size={15} />
                </button>
              ))}
            </section>
          )}
        </>
      )}
    </section>
  )
}
