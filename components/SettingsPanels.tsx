'use client'
import { temporaryTab, tabHref } from '@/lib/browser-storage'
import {useReview} from './evidence/Entry'
import {ClipboardCheck, Share2} from 'lucide-react'
import { useId, useState, type ReactNode } from 'react'
import { BackButton } from './Navigation'
import {
  ArrowRightLeft,
  ArrowUpRight,
  BookOpen,
  CalendarDays,
  Check,
  ChevronRight,
  CircleUserRound,
  CloudCheck,
  Download,
  Fingerprint,
  Flag,
  Globe2,
  Monitor,
  Palette,
  Pencil,
  RotateCcw,
  Settings2,
  SlidersHorizontal,
  SquareLibrary,
  UserRoundPlus,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react'
import { useDisplay } from './Display'
import { useLanguage } from './Language'
import BoardDialog, { DiscardChanges } from './board/BoardDialog'
import { LANGUAGES, LANGUAGE_NAMES, isLanguage, type Language } from '@/lib/languages'
import type { Translator } from '@/lib/i18n'
import type { Result } from '@/lib/preferences'
import { THEMES } from '@/lib/themes'
import { authorPath, personalHubPath } from '@/lib/author-links'
import { matchingPreset, type Display } from '@/lib/display'
import type { PreferenceControls } from './usePreferences'
import type { EditProject } from './setup/ProjectEditor'
import type { ProjectPlan } from '@/lib/types'

export function preferenceError(tr: Translator, result: Result) {
  switch (result) {
    case 'ok':
      return ''
    case 'offline':
      return tr('Chưa lưu được lên tài khoản. Kiểm tra kết nối rồi thử lại.')
    case 'failed':
      return tr('Không lưu được cài đặt. Kiểm tra quyền lưu trữ của trình duyệt.')
    case 'invalid_author':
      return tr('Chọn bút danh khác. Tên Purrgress và ký tự @ không dùng được.')
    case 'stale':
      return tr('Cài đặt vừa thay đổi. Mở lại để xem bản mới.')
    default:
      return tr('Hãy chờ thao tác đang lưu.')
  }
}
function layoutLabel(t: Translator, display: Display) {
  const preset = matchingPreset(display)
  return preset === 'simple'
    ? t('Tối giản')
    : preset === 'balanced'
      ? t('Vừa đủ')
      : preset === 'full'
        ? t('Đầy đủ')
        : t('Tùy chỉnh')
}
const coat = (id: string) => THEMES.find((item) => item.id === id)?.name

function Panel({
  title,
  context,
  close,
  back,
  busy,
  children,
}: {
  title: string
  context?: string
  close: () => void
  back?: () => void
  busy?: boolean
  children: ReactNode
}) {
  const t = useLanguage()
  return (
    <BoardDialog
      settings
      title={title}
      onBack={back ? () => { if (!busy) back() } : undefined}
      onClose={() => {
        if (!busy) close()
      }}
    >
      <div className="pg-prefs">
        <header>
          {back ? (
            <BackButton disabled={busy} onBack={back} />
          ) : (
            <Settings2 size={19} />
          )}
          <div>
            <h2>{title}</h2>
            {context && <p title={context}>{context}</p>}
          </div>
          <button
            type="button"
            className="pt-ghost"
            disabled={busy}
            onClick={close}
            aria-label={t('Đóng')}
          >
            <X size={18} />
          </button>
        </header>
        <div className="pg-prefs-body">{children}</div>
      </div>
    </BoardDialog>
  )
}

function Row({
  icon: Icon,
  label,
  value,
  restore,
  action,
  disabled,
  link,
  children,
}: {
  icon: LucideIcon
  label: string
  value?: string
  restore?: boolean
  action?: () => void
  disabled?: boolean
  link?: string
  children?: ReactNode
}) {
  const id = useId()
  const description = value ? id : undefined
  const inside = (
    <>
      <Icon size={17} />
      <span>{label}</span>
      {value && <small id={id}>{value}</small>}
      {children ?? (link ? <ArrowUpRight size={16} /> : <ChevronRight size={15} />)}
    </>
  )
  if (link)
    return (
      <a
        className="pg-pref-row"
        href={tabHref(link)}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={label}
        aria-describedby={description}
      >
        {inside}
      </a>
    )
  if (children) return <label className="pg-pref-row">{inside}</label>
  return (
    <button
      type="button"
      className="pg-pref-row"
      data-start-focus={restore || undefined}
      disabled={disabled}
      aria-label={label}
      aria-describedby={description}
      onClick={action}
    >
      {inside}
    </button>
  )
}
function Sync({ prefs }: { prefs: PreferenceControls }) {
  const t = useLanguage()
  return prefs.offline ? (
    <div className="pg-pref-retry" role="alert">
      {t('Chưa tải được cài đặt từ tài khoản.')}
      <button type="button" className="pt-link" onClick={prefs.refresh}>
        {t('Thử lại')}
      </button>
    </div>
  ) : !prefs.ready ? (
    <p role="status">{t('Đang tải…')}</p>
  ) : null
}

function AuthorSettings({
  prefs,
  close,
  back,
}: {
  prefs: PreferenceControls
  close: () => void
  back: () => void
}) {
  const t = useLanguage()
  const [original, read] = useState(prefs.author)
  const [name, type] = useState(original.name)
  const [bio, describe] = useState(original.bio)
  const [error, fail] = useState('')
  const changed = name.trim() !== original.name || bio.trim() !== original.bio
  const [leaving, ask] = useState<(() => void) | null>(null)
  const saved = prefs.author
  const dirty = changed && saved.revision !== original.revision
  function leave(callback: () => void) {
    if (changed) ask(() => callback)
    else callback()
  }
  return (
    <Panel
      title={t('Hồ sơ tác giả')}
      close={() => leave(close)}
      back={() => leave(back)}
      busy={prefs.saving}
    >
      {leaving && <DiscardChanges onKeep={() => ask(null)} onDiscard={leaving} />}
      <form
        className="pg-author-editor"
        onSubmit={async (e) => {
          e.preventDefault()
          if (prefs.saving || !changed || dirty) return
          const result = await prefs.saveAuthor(
            { name: name.trim(), bio: bio.trim() },
            original.revision,
          )
          if (result === 'ok') back()
          else fail(preferenceError(t, result))
        }}
      >
        <p>
          {t(
            'Mọi người sẽ thấy tên và phần giới thiệu này trên trang tác giả. Tên trong nhóm vẫn giữ nguyên.',
          )}
        </p>
        <label className="field">
          {t('Tên tác giả')}
          <input
            type="text"
            autoComplete="off"
            maxLength={48}
            placeholder={t('Mực Tím')}
            value={name}
            onChange={(e) => {
              type(e.target.value)
              fail('')
            }}
            disabled={prefs.saving}
          />
        </label>
        <small>{t('Để trống nếu muốn dùng mã tác giả. Tránh ghi email hoặc số điện thoại.')}</small>
        <label className="field">
          {t('Giới thiệu')}
          <textarea
            rows={3}
            maxLength={180}
            placeholder={t('Bạn thường tạo mẫu cho việc gì?')}
            value={bio}
            onChange={(e) => {
              describe(e.target.value.replace(/[\r\n]+/g, ' '))
              fail('')
            }}
            disabled={prefs.saving}
          />
        </label>
        <small className="pg-pref-length">{bio.length} / 180</small>
        <Row icon={SquareLibrary} label={t('Mẫu của tôi')} link={personalHubPath(t.language)} />
        {saved.id && saved.count > 0 ? (
          <Row
            icon={BookOpen}
            label={t('Xem trang công khai')}
            value={t('{0} mẫu', saved.count)}
            link={authorPath(saved.id, t.language)}
          />
        ) : (
          <p className="pg-pref-info">
            {t('Trang tác giả sẽ hiện khi bạn đăng mẫu công khai đầu tiên.')}
          </p>
        )}
        {(error || dirty) && (
          <div className="form-error" role="alert">
            {dirty ? t('Cài đặt vừa thay đổi. Mở lại để xem bản mới.') : error}
            {dirty && (
              <button
                type="button"
                className="pt-link"
                onClick={() => {
                  read(saved)
                  type(saved.name)
                  describe(saved.bio)
                  fail('')
                }}
              >
                {t('Mở bản mới nhất')}
              </button>
            )}
          </div>
        )}
        <footer>
          <button
            className="pt-quiet"
            type="button"
            disabled={prefs.saving}
            onClick={() => leave(back)}
          >
            {t('Hủy')}
          </button>
          <button
            className="primary-action"
            type="submit"
            disabled={prefs.saving || !changed || dirty}
          >
            {prefs.saving ? t('Đang lưu…') : t('Lưu thay đổi')}
          </button>
        </footer>
      </form>
    </Panel>
  )
}
export function AccountSettings({
  back,
  close,
  passkeys,
  onLanguage,
  openAuthor = false,
  name,
  editName,
}: {
  name?: string | null
  editName?: () => void
  back: () => void
  close: () => void
  passkeys?: () => void
  onLanguage: (language: Language) => Promise<Result>
  openAuthor?: boolean
}) {
  const t = useLanguage()
  const { prefs, openDefaults, theme } = useDisplay()
  const [author, edit] = useState<'open' | 'returned' | null>(openAuthor ? 'open' : null)
  const [error, report] = useState('')
  if (!prefs || !prefs.userId) return null
  if (author === 'open' && prefs.ready)
    return <AuthorSettings prefs={prefs} close={close} back={openAuthor ? back : () => edit('returned')} />
  const locked = !prefs.ready || prefs.saving
  return (
    <Panel title={t('Cài đặt tài khoản')} back={back} close={close} busy={prefs.saving}>
      <Sync prefs={prefs} />
      <section>
        <h3>{t('Mặc định của tôi')}</h3>
        <Row
          icon={SlidersHorizontal}
          label={t('Tùy chỉnh bảng')}
          value={layoutLabel(t, prefs.base)}
          disabled={locked}
          action={openDefaults}
        />
        <Row
          icon={Palette}
          label={t('Giao diện')}
          value={coat(prefs.defaultTheme.theme)}
          disabled={locked}
          action={() => theme('account')}
        />
        <Row icon={Globe2} label={t('Ngôn ngữ giao diện')}>
          <select
            value={t.language}
            disabled={locked}
            aria-label={t('Ngôn ngữ giao diện')}
            onChange={async (e) => {
              const v = e.target.value
              if (isLanguage(v)) report(preferenceError(t, await onLanguage(v)))
            }}
          >
            {LANGUAGES.map((lang) => (
              <option lang={lang} key={lang} value={lang}>
                {LANGUAGE_NAMES[lang]}
              </option>
            ))}
          </select>
        </Row>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <p className="pg-pref-info">
          <CloudCheck size={15} />
          {t(
            'Các thiết bị đã đăng nhập dùng chung mặc định này. Dự án nào đã chỉnh riêng vẫn giữ lựa chọn đó.',
          )}
        </p>
      </section>
      <section>
        <h3>{t('Thư viện mẫu')}</h3>
        <Row
          icon={CircleUserRound}
          label={t('Hồ sơ tác giả')}
          value={prefs.author.name || t('Chưa đặt tên')}
          disabled={locked}
          restore={author === 'returned'}
          action={() => edit('open')}
        />
        <Row icon={SquareLibrary} label={t('Mẫu của tôi')} link={personalHubPath(t.language)} />
        {prefs.author.id && prefs.author.count > 0 && (
          <Row
            icon={BookOpen}
            label={t('Xem trang công khai')}
            value={t('{0} mẫu', prefs.author.count)}
            link={authorPath(prefs.author.id, t.language)}
          />
        )}
      </section>
      <section>
        <h3>{t('Tài khoản')}</h3>
        <Row
          icon={Pencil}
          label={t('Tên hiển thị trong nhóm')}
          value={name || t('Chưa đặt tên')}
          action={editName}
          disabled={!editName}
        />
        {passkeys && (
          <Row icon={Fingerprint} label={t('Passkey')} action={passkeys} disabled={locked} />
        )}
      </section>
    </Panel>
  )
}
export type BoardActions = {
  storage?: (next?: import('./cloud/StorageTransfer').NextStep) => void
  share?: () => void
  download: () => void
  blocked?: boolean
  account?: () => void
}
export function ProjectSettings({
  plan,
  restore,
  edit,
  actions,
  close,
  overview,
}: {
  plan: ProjectPlan
  restore?: string
  edit?: EditProject
  actions: BoardActions
  close: () => void
  overview: () => void
}) {
  const t = useLanguage()
  const { prefs, open, theme } = useDisplay()
  const evidence=useReview()
  const [confirm, ask] = useState(false)
  const [error, fail] = useState('')
  const [original, review] = useState('')
  if (!prefs?.project) return null
  const board = prefs.project
  const overrides = !!prefs.custom.theme || !!prefs.custom.layout
  const locked = prefs.saving || !prefs.ready
  // Child dialogs keep this parent mounted so Back returns to the same row.
  // Navigation to a board view leaves settings entirely.
  return (
    <Panel title={t('Cài đặt dự án')} context={plan.project.name} close={close} busy={prefs.saving}>
      <Sync prefs={prefs} />
      <section>
        <h3>{t('Cách tôi xem dự án')}</h3>
        <Row
          icon={SlidersHorizontal}
          label={t('Tùy chỉnh bảng')}
          value={prefs.custom.layout ? layoutLabel(t, prefs.current) : t('Theo mặc định')}
          action={open}
          disabled={locked}
        />
        <Row
          icon={Palette}
          label={t('Giao diện')}
          value={prefs.custom.theme ? coat(prefs.custom.theme) : t('Theo mặc định')}
          action={() => theme('project')}
          disabled={locked}
        />
        {actions.account && (
          <Row
            icon={CircleUserRound}
            label={t('Cài đặt tài khoản')}
            action={actions.account}
          />
        )}
        {overrides && !confirm && (
          <button
            type="button"
            className="pt-link pg-defaults"
            onClick={() => {
              review(prefs.revision('project'))
              ask(true)
            }}
            disabled={locked}
          >
            <RotateCcw size={14} />
            {t('Dùng lại mặc định của tôi')}
          </button>
        )}
        {confirm && overrides && (
          <div className="pg-reset-pref">
            <p>{t('Dùng lại bố cục và giao diện mặc định? Công việc vẫn giữ nguyên.')}</p>
            <footer>
              <button
                type="button"
                disabled={locked}
                className="pt-quiet"
                onClick={() => {
                  ask(false)
                  fail('')
                }}
              >
                {t('Hủy')}
              </button>
              <button
                type="button"
                disabled={locked}
                className="primary-action"
                onClick={async () => {
                  const status = await prefs.save('project', { kind: 'reset' }, original)
                  if (status === 'ok') close()
                  else fail(preferenceError(t, status))
                }}
              >
                <Check size={15} />
                {t('Dùng mặc định')}
              </button>
            </footer>
          </div>
        )}
        {error && (
          <p role="alert" className="form-error">
            {error}
          </p>
        )}
        <p className="pg-pref-info">
          {board.cloud ? <CloudCheck size={15} /> : <Monitor size={15} />}
          {board.sample
            ? t('Cứ sửa thử. Tải lại trang để khôi phục bảng mẫu.')
            : board.cloud
              ? t('Chỉ bạn thấy thay đổi này, kể cả khi mở dự án trên máy khác.')
              : temporaryTab ? t('Tải lại hoặc đóng tab sẽ xóa các bản chỉ lưu ở đây.')
              : t('Dự án và cách bạn xem bảng chỉ lưu trong trình duyệt này.')}
        </p>
      </section>
      <section>
        <h3>{t('Dữ liệu dự án')}</h3>
        {actions.storage && (
          <Row
            icon={ArrowRightLeft}
            label={t('Đổi nơi lưu')}
            value={board.cloud ? t('Tài khoản') : t('Trình duyệt')}
            action={() => actions.storage?.()}
            disabled={actions.blocked}
          />
        )}
        <Row icon={Download} label={t('Tải JSON')} action={actions.download} />
      </section>
      <section>
        <h3>{board.cloud ? t('Cài đặt chung của nhóm') : t('Kế hoạch dự án')}</h3>
        {edit ? (
          <>
            <Row icon={Pencil} label={t('Tên và mô tả')} restore={restore === 'overview'} action={() => edit('overview')} />
            <Row
              icon={CalendarDays}
              label={t('Lịch dự án')}
              value={t('{0} kỳ', plan.periods.length)}
              restore={restore === 'schedule'} action={() => edit('schedule')}
            />
            <Row
              icon={Users}
              label={t('Mục tiêu và thành viên')}
              restore={restore === 'team'} action={() => edit('team')}
            />
            <Row
              icon={Flag}
              label={t('Mốc bàn giao')}
              value={String(plan.milestones.length)}
              restore={restore === 'milestones'} action={() => edit('milestones')}
            />
          </>
        ) : (
          <Row icon={BookOpen} label={t('Tổng quan dự án')} action={() => { close(); overview() }} />
        )}
        {evidence&&<Row icon={ClipboardCheck} label={t('Minh chứng và xác nhận')} action={() => evidence.log()}/>}
        {evidence?.manage&&<Row icon={Share2} label={t('Chia sẻ báo cáo')} action={evidence.share} disabled={actions.blocked}/>}
        {actions.share && (
          <Row
            icon={UserRoundPlus}
            label={t('Chia sẻ và phân quyền')}
            action={actions.share}
            disabled={actions.blocked}
          />
        )}
      </section>
    </Panel>
  )
}
