'use client'

import { errorText } from '@/lib/i18n'

import { useLanguage } from '@/components/Language'
import { useMemo, useRef, useState, useLayoutEffect, type FormEvent } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  Eye,
  Flag,
  ListPlus,
  MessagesSquare,
  NotebookPen,
  Plus,
  X,
} from 'lucide-react'
import {
  basicPlan,
  blankMilestone,
  extractLines,
  promptForPlan,
  revisePlan,
  type Brief,
} from '@/lib/intake'
import { validateProjectPlan } from '@/lib/plan-validation'
import type { PlanIssue, PlanMilestone, ProjectPlan } from '@/lib/types'
import { CopyPrompt, IssueList } from '../Files'
import BoardDialog from '../board/BoardDialog'
import ProjectPreview from './ProjectPreview'
import { zoneName } from '@/lib/zone-name'
import { isLanguage, LANGUAGES, LANGUAGE_NAMES } from '@/lib/languages'
import zones from '@/lib/timezones.v1.json'
import Calendar, { calendar } from './Calendar'
import Generate from './Generate'
import type { ProposedDraft } from '@/lib/planning/proposal'
import Documents from './Documents'
import Groups from './Groups'
import { useBeforeLeave } from '../Navigation'

const steps = ['Tổng quan', 'Lịch', 'Phân công', 'Kế hoạch']
const headings = [
  'Bạn muốn hoàn thành gì?',
  'Dự án kéo dài bao lâu?',
  'Ai làm phần nào?',
  'Chia việc thế nào?',
]

type Props = {
  brief: Brief
  setBrief: (values: Brief) => void
  step: number
  setStep: (step: number) => void
  onBack: () => void
  settings?: { before: ProjectPlan; save: (next: ProjectPlan) => Promise<string | null> }
  onReview?: (plan: ProjectPlan) => void
  onSuggestion?: (value: ProposedDraft) => void
  hasDraft?: boolean
  onImport?: (prompt: string) => void
  template?: string
  accountId?: string
}

export default function Onboarding({
  brief,
  setBrief,
  step,
  setStep,
  onBack,
  onReview,
  onImport,
  template = '',
  accountId,
  onSuggestion,
  hasDraft = false,
  settings,
}: Props) {
  const tr = useLanguage()
  const [furthest, setFurthest] = useState(step)
  const [leave, setLeave] = useState(false)
  const [before] = useState(brief)
  const form = useRef<HTMLFormElement>(null)
  const [issues, setIssues] = useState<PlanIssue[]>([])
  const [includeDocs, setIncludeDocs] = useState(false)
  const [docBusy, setDocBusy] = useState(false)
  const [busy, setBusy] = useState(false)
  const [peek, setPeek] = useState(false)
  const [showPrompt, setShowPrompt] = useState(false)
  const zoneOptions = useMemo(
    () =>
      [...zones].sort((a, b) =>
        zoneName(a, tr.language).localeCompare(zoneName(b, tr.language), tr.language),
      ),
    [tr.language],
  )
  const { items: periods, error } = calendar(brief, tr)
  const { milestones } = brief
  const newRow = useRef<number | null>(null)
  useLayoutEffect(() => {
    if (newRow.current === null) return
    const row = form.current?.querySelectorAll<HTMLElement>('.setup-fields .repeat-item')[
      newRow.current
    ]
    newRow.current = null
    row?.querySelector<HTMLInputElement>('input')?.focus()
  }, [brief])
  function patch(fields: Partial<Brief>) {
    setIssues([])
    const added = (['people', 'goals', 'milestones', 'custom'] as const).find(
      (name) => fields[name] && fields[name]!.length > brief[name].length,
    )
    if (added && (added !== 'custom' || brief.cadence === 'custom'))
      newRow.current =
        added === 'goals' ? brief.people.length + brief.goals.length : brief[added].length
    setBrief({ ...brief, ...fields })
    if ('documents' in fields) setIncludeDocs(false)
  }
  function move(target: number) {
    setIssues([])
    setFurthest((max) => Math.max(max, target))
    setStep(target)
  }
  function back() {
    if (!settings && step) {
      move(step - 1)
      return
    }
    if (settings && JSON.stringify(before) !== JSON.stringify(brief)) {
      setLeave(true)
      return
    }
    onBack()
  }
  useBeforeLeave(() => {
    if (busy || docBusy) return false
    if (settings && JSON.stringify(before) !== JSON.stringify(brief)) {
      setLeave(true)
      return false
    }
    return true
  }, !peek && !leave)
  function editMilestone(i: number, value: Partial<PlanMilestone>) {
    patch({ milestones: milestones.map((m, j) => (i === j ? { ...m, ...value } : m)) })
  }
  function validPlan() {
    try {
      const result = validateProjectPlan(basicPlan(brief))
      setIssues(result.issues)
      return result.plan
    } catch (err) {
      setIssues([
        {
          severity: 'error',
          code: 'dates',
          path: '',
          message: errorText(err, tr, 'Kiểm tra lại ngày.'),
        },
      ])
      return null
    }
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || docBusy) return
    if (settings) {
      try {
        const updated = revisePlan(settings.before, brief)
        const checked = validateProjectPlan(updated)
        if (!checked.plan) {
          setIssues(checked.issues)
          return
        }
        setBusy(true)
        const warning = await settings.save(updated)
        if (warning) throw new Error(warning)
      } catch (error) {
        setIssues([
          {
            severity: 'error',
            path: '',
            code: 'change',
            message: errorText(error, tr, 'Chưa lưu được dự án.'),
          },
        ])
      } finally {
        setBusy(false)
      }
      return
    }
    if (step === 0) {
      if (!brief.name.trim() || !brief.objective.trim() || !extractLines(brief.criteria).length) {
        setIssues([
          {
            path: '',
            code: 'required',
            message: tr('Điền tên dự án, mô tả và tiêu chí hoàn thành.'),
            severity: 'error',
          },
        ])
        return
      }
      const partial = basicPlan({
        ...brief,
        cadence: 'phase',
        count: 1,
        startDate: '2027-01-01',
        endDate: '2027-01-01',
        goals: [],
        milestones: [],
        people: [],
      })
      const projectIssues = validateProjectPlan(partial).issues.filter((t) =>
        t.path.startsWith('/project'),
      )
      if (projectIssues.length) {
        setIssues(projectIssues)
        return
      }
    }
    if (step === 1 && error) return
    if (
      step === 2 &&
      [
        ...brief.people.map((p) => [p.name, p.role]),
        ...brief.goals.map((g) => [g.name, g.successCriteria]),
      ].some((row) => row.some((t) => !t.trim()))
    ) {
      setIssues([
        {
          path: '',
          code: 'name',
          message: tr('Điền nốt thông tin hoặc bỏ dòng để trống.'),
          severity: 'error',
        },
      ])
      return
    }
    if (step < 3) {
      move(step + 1)
      return
    }
    const plan = validPlan()
    if (plan) onReview?.(plan)
  }
  const planForPrompt =
    !settings && step === 3 && !error ? validateProjectPlan(basicPlan(brief)).plan : null
  const prompt = planForPrompt ? promptForPlan(template, planForPrompt, brief, includeDocs) : ''
  const stepsTitle = tr('Bước {0} / 4', step + 1)
  const preview = (
    <ProjectPreview
      brief={brief}
      periods={periods}
      step={step}
      error={error}
      editing={!!settings}
    />
  )
  return (
    <div className="pt-intake">
      <div className="pt-intake-top">
        <nav
          className="pt-steps"
          aria-label={settings ? tr('Thông tin cần sửa') : tr('Các bước tạo dự án')}
        >
          {steps.map((label, i) => (
            <button
              type="button"
              key={label}
              disabled={busy || docBusy || (!settings && i > furthest)}
              aria-current={step === i ? 'step' : undefined}
              data-complete={!settings && i < step}
              onClick={() => {
                if (!settings && i > step) {
                  if (!form.current?.reportValidity()) return
                  if (i === step + 1) {
                    form.current.requestSubmit()
                    return
                  }
                  if (error || !validPlan()) return
                }
                move(i)
              }}
            >
              <span aria-hidden="true">{!settings && i < step ? <Check size={14} /> : i + 1}</span>
              {settings && i === 3 ? tr('Cột mốc') : tr.message(label)}
            </button>
          ))}
        </nav>
      </div>
      <form ref={form} className="pt-setup setup-panel" onSubmit={submit}>
        <div className="pt-setup-heading">
          <div>
            <span className="pt-steps-mobile">{settings ? tr('Sửa dự án') : stepsTitle}</span>
            <h1>
              {settings
                ? [
                    tr('Thông tin dự án'),
                    tr('Lịch dự án'),
                    tr('Mục tiêu và thành viên'),
                    tr('Mốc bàn giao'),
                  ][step]
                : tr.message(headings[step])}
            </h1>
          </div>
          <button
            className="pt-quiet pt-preview-action"
            type="button"
            aria-haspopup="dialog"
            aria-label={tr('Xem trước')}
            onClick={() => setPeek(true)}
          >
            <Eye size={17} />
            <span>{tr('Xem trước')}</span>
          </button>
        </div>
        <fieldset key={step} className="form-stack setup-fields" disabled={busy || docBusy}>
          {step === 0 && (
            <>
              <label className="field" data-editor-area="overview">
                {tr('Tên dự án')}
                <input
                  required
                  maxLength={160}
                  value={brief.name}
                  placeholder={tr('Bản tin thứ Sáu')}
                  onChange={(e) => {
                    const name = e.target.value
                    const linked =
                      settings &&
                      brief.objective === brief.name &&
                      settings.before.project.objective === settings.before.project.name &&
                      settings.before.goals.length === 1 &&
                      settings.before.goals[0].name === settings.before.project.name &&
                      brief.goals.length === 1 &&
                      brief.goals[0].id === 'goal-1' &&
                      brief.goals[0].name === brief.name
                    patch({
                      name,
                      ...(linked && { objective: name }),
                      ...(linked && { goals: [{ ...brief.goals[0], name }] }),
                    })
                  }}
                />
              </label>
              <label className="field">
                {tr('Bạn làm gì và dành cho ai?')}
                <textarea
                  required
                  maxLength={4000}
                  rows={3}
                  value={brief.objective}
                  placeholder={tr('Viết bản tin hằng tuần về các câu lạc bộ cho tân sinh viên.')}
                  onChange={(e) => patch({ objective: e.target.value })}
                />
              </label>
              <label className="field" data-editor-area="criteria">
                {tr('Khi nào bạn coi là đã xong?')}{' '}
                <span className="pt-field-note" aria-hidden="true">
                  {tr('Mỗi dòng một tiêu chí')}
                </span>
                <textarea
                  required
                  rows={3}
                  value={brief.criteria}
                  placeholder={tr('Đã gửi thử số đầu tiên cho ban cán sự.')}
                  onChange={(e) => patch({ criteria: e.target.value })}
                />
              </label>
              <div className="form-pair">
                <label className="field">
                  {tr('Ngôn ngữ dự án')}
                  <select
                    value={brief.language}
                    onChange={(e) => {
                      const language = e.target.value
                      if (isLanguage(language)) patch({ language })
                    }}
                  >
                    {LANGUAGES.map((language) => (
                      <option key={language} value={language} lang={language}>
                        {LANGUAGE_NAMES[language]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  {tr('Múi giờ')}
                  <select
                    name="timezone"
                    title={brief.timeZone}
                    value={brief.timeZone}
                    required
                    onChange={(e) => patch({ timeZone: e.target.value })}
                  >
                    {!zones.includes(brief.timeZone) && (
                      <option value={brief.timeZone}>
                        {zoneName(brief.timeZone, tr.language)}
                      </option>
                    )}
                    {zoneOptions.map((zone) => (
                      <option key={zone} value={zone}>
                        {zoneName(zone, tr.language)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </>
          )}
          {step === 1 && (
            <>
              <Calendar brief={brief} patch={patch} periods={periods} />
              {error && (
                <p role="alert" className="form-error">
                  {error}
                </p>
              )}
            </>
          )}
          {step === 2 && <Groups brief={brief} patch={patch} />}
          {step === 3 && (
            <>
              <div className="pt-group-title">
                <h2>
                  <Flag size={17} />
                  {tr('Mốc bàn giao')}
                </h2>
                <p>{tr('Thêm mốc nếu bạn cần duyệt hoặc bàn giao vào một ngày cụ thể.')}</p>
              </div>
              {milestones.map((m, i) => (
                <div className="repeat-item" key={m.id} data-editor-id={m.id}>
                  <div className="item-heading">
                    <h3>{tr('Mốc {0}', i + 1)}</h3>
                    <button
                      type="button"
                      className="text-action"
                      onClick={() => patch({ milestones: milestones.filter((_, j) => i !== j) })}
                    >
                      {tr('Bỏ mốc')}
                    </button>
                  </div>
                  <label className="field">
                    {tr('Tên mốc')}
                    <input
                      required
                      maxLength={160}
                      placeholder={tr('Duyệt số đầu tiên')}
                      value={m.name}
                      onChange={(e) => editMilestone(i, { name: e.target.value })}
                    />
                  </label>
                  <label className="field">
                    {tr('Đến lúc ấy cần có gì?')}
                    <input
                      required
                      maxLength={2000}
                      placeholder={tr('Có bản gửi thử và đã kiểm tra các đường dẫn.')}
                      value={m.criteria}
                      onChange={(e) => editMilestone(i, { criteria: e.target.value })}
                    />
                  </label>
                  <div className="form-pair">
                    <label className="field">
                      {tr('Kỳ bàn giao')}
                      <select
                        required
                        value={periods.some((p) => p.id === m.periodId) ? m.periodId : ''}
                        onChange={(e) => editMilestone(i, { periodId: e.target.value })}
                      >
                        <option value="">{tr('Chọn lại kỳ')}</option>
                        {periods.map((p) => (
                          <option value={p.id} key={p.id}>
                            {p.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="field">
                      {tr('Ngày bàn giao (nếu có)')}
                      <input
                        type="date"
                        min={periods.find((p) => p.id === m.periodId)?.startDate ?? brief.startDate}
                        max={periods.find((p) => p.id === m.periodId)?.endDate ?? brief.endDate}
                        value={m.dueDate ?? ''}
                        onChange={(e) => editMilestone(i, { dueDate: e.target.value || null })}
                      />
                    </label>
                  </div>
                </div>
              ))}
              <button
                type="button"
                className="pt-quiet pt-add-line"
                disabled={milestones.length >= 500}
                onClick={() =>
                  patch({
                    milestones: [...milestones, blankMilestone(periods.at(-1)?.id ?? '')],
                  })
                }
              >
                <Plus size={16} />
                {tr('Thêm mốc')}
              </button>
              {!settings && (
                <>
                  <div className="pt-group-title pt-separated">
                    <h2>
                      <NotebookPen size={17} />
                      {tr('Ghi chú cho AI')}
                    </h2>
                  </div>
                  <label className="field">
                    {tr('Bạn đã có gì? Còn điều gì cần lưu ý?')}
                    <textarea
                      rows={3}
                      value={brief.constraints}
                      maxLength={12000}
                      placeholder={tr(
                        'Đã có danh sách câu lạc bộ.\nGửi thử cho ban cán sự, chưa gửi cho cả lớp.',
                      )}
                      onChange={(e) => patch({ constraints: e.target.value })}
                    />
                  </label>
                  <Documents
                    value={brief.documents}
                    onChange={(documents) => patch({ documents })}
                    busy={docBusy}
                    setBusy={setDocBusy}
                    shared={includeDocs}
                    setShared={setIncludeDocs}
                  />
                </>
              )}
            </>
          )}
        </fieldset>
        <IssueList issues={issues} />
        {settings ? (
          <div className="pt-step-end">
            <button type="button" disabled={busy} className="pt-quiet" onClick={back}>
              {tr('Hủy')}
            </button>
            <button type="submit" disabled={busy} className="primary-action">
              {busy ? tr('Đang lưu…') : tr('Lưu thay đổi')}
            </button>
          </div>
        ) : step === 3 && onSuggestion && onImport ? (
          <div className="pt-plan-options">
            {!busy && (
              <>
                <div className="pt-alt-methods">
                  <button type="submit" className="pt-quiet" disabled={docBusy}>
                    <ListPlus size={17} />
                    {hasDraft ? tr('Giữ danh sách việc') : tr('Tự thêm việc')}
                  </button>
                  <button
                    type="button"
                    className="pt-quiet"
                    aria-expanded={showPrompt}
                    onClick={() => setShowPrompt(!showPrompt)}
                  >
                    <MessagesSquare size={16} />
                    {tr('Nhờ AI lập kế hoạch')} <ChevronDown size={15} />
                  </button>
                </div>
                {showPrompt &&
                  (prompt ? (
                    <div className="inline-prompt external-copy">
                      <p className="microcopy">
                        {tr('Chép hướng dẫn rồi dán vào ứng dụng AI bạn dùng.')}{' '}
                        {tr('Xem lại lịch, tên thành viên và ghi chú trước khi gửi.')}
                        {includeDocs ? ' ' + tr('Kiểm tra cả tài liệu bạn đã chọn.') : ''}
                      </p>
                      <CopyPrompt text={prompt} title={tr('Chép hướng dẫn')} />
                      <button type="button" className="pt-quiet" onClick={() => onImport(prompt)}>
                        {tr('Dán JSON từ AI')} <ArrowRight size={15} />
                      </button>
                    </div>
                  ) : (
                    <p className="microcopy">
                      {tr('Điền nốt thông tin còn thiếu để chép hướng dẫn.')}
                    </p>
                  ))}
              </>
            )}
            {/* Loading AI availability below the fixed choices keeps them under the pointer. */}
            {process.env.NEXT_PUBLIC_PURRGRESS_STATIC !== '1' && (
              <Generate
                key={accountId ?? 'local'}
                accountId={accountId}
                base={planForPrompt}
                language={brief.language}
                constraints={brief.constraints}
                excerpts={includeDocs ? brief.documents : ''}
                validate={validPlan}
                onDraft={onSuggestion}
                busy={busy}
                setBusy={setBusy}
                disabled={docBusy}
                replace={hasDraft}
              />
            )}
          </div>
        ) : (
          <div className="pt-step-end">
            <button type="button" className="pt-link" onClick={back}>
              <ArrowLeft size={16} />
              {tr('Quay lại')}
            </button>
            <button type="submit" className="primary-action" disabled={step === 1 && !!error}>
              {tr('Tiếp tục')} <ArrowRight size={16} />
            </button>
          </div>
        )}
        {!settings && step === 3 && !busy && (
          <button type="button" className="pt-link pt-step-back" disabled={docBusy} onClick={back}>
            <ArrowLeft size={16} />
            {tr('Quay lại')}
          </button>
        )}
      </form>
      <aside className="pt-live">{preview}</aside>
      {leave && (
        <BoardDialog title={tr('Bỏ thay đổi?')} onClose={() => setLeave(false)}>
          <div className="pt-modal-head">
            <h2>{tr('Bỏ thay đổi?')}</h2>
          </div>
          <p className="pt-hint">{tr('Thông tin dự án sẽ trở về lần lưu gần nhất.')}</p>
          <div className="pt-actions">
            <button type="button" className="pt-quiet" onClick={onBack}>
              {tr('Bỏ thay đổi')}
            </button>
            <button type="button" className="primary-action" onClick={() => setLeave(false)}>
              {tr('Tiếp tục sửa')}
            </button>
          </div>
        </BoardDialog>
      )}
      {peek && (
        <BoardDialog title={tr('Xem trước dự án')} onClose={() => setPeek(false)}>
          <div className="task-editor-head">
            <h3>{settings ? tr('Sửa dự án') : stepsTitle}</h3>
            <button
              type="button"
              className="pt-ghost"
              aria-label={tr('Đóng')}
              onClick={() => setPeek(false)}
            >
              <X size={19} />
            </button>
          </div>
          <div className="pt-preview-mobile mobile-peek">{preview}</div>
        </BoardDialog>
      )}
    </div>
  )
}
