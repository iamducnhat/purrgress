'use client'

import { errorText } from '@/lib/i18n'

import { useLanguage } from '@/components/Language'
import { useMemo, useRef, useState, type FormEvent } from 'react'
import {
  ArrowRight,
  Check,
  ChevronRight,
  Eye,
  Flag,
  ListPlus,
  MessagesSquare,
  NotebookPen,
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
import type { PlanIssue, ProjectPlan } from '@/lib/types'
import { CopyPrompt, IssueList } from '../Files'
import { DiscardChanges } from '../board/BoardDialog'
import FocusPanel, { leavePanel } from '../board/FocusPanel'
import EntryList from './EntryList'
import type { ProjectTarget } from './ProjectEditor'
import ProjectPreview from './ProjectPreview'
import { zoneName } from '@/lib/zone-name'
import { isLanguage, LANGUAGES, LANGUAGE_NAMES } from '@/lib/languages'
import zones from '@/lib/timezones.v1.json'
import Calendar, { calendar } from './Calendar'
import Generate from './Generate'
import type { ProposedDraft } from '@/lib/planning/proposal'
import Documents from './Documents'
import Groups from './Groups'
import { BackButton, useBeforeLeave } from '../Navigation'

const steps = ['Tổng quan', 'Lịch', 'Phân công', 'Kế hoạch']
const headings = ['Chi tiết', 'Thời hạn', 'Ai làm phần nào?', 'Chia việc thế nào?']

type Props = {
  brief: Brief
  setBrief: (values: Brief) => void
  step: number
  setStep: (step: number) => void
  onBack: () => void
  settings?: {
    target?: ProjectTarget
    fromSettings: boolean
    before: ProjectPlan
    save: (next: ProjectPlan) => Promise<string | null>
  }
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
  const [target, resetTarget] = useState(settings?.target)
  const [pane, open] = useState<'notes' | 'copy' | 'language'>()
  const close = () => {
    if (!docBusy) open(undefined)
  }

  const zoneOptions = useMemo(
    () =>
      [...zones].sort((a, b) =>
        zoneName(a, tr.language).localeCompare(zoneName(b, tr.language), tr.language),
      ),
    [tr.language],
  )
  const { items: periods, error } = calendar(brief, tr)
  const { milestones } = brief
  function patch(fields: Partial<Brief>) {
    setIssues([])
    setBrief({ ...brief, ...fields })
    if ('documents' in fields) setIncludeDocs(false)
  }
  function move(target: number) {
    resetTarget(undefined)
    open(undefined)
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
    if (event.target !== event.currentTarget || pane || busy || docBusy) return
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
      <div className="pt-intake-top" data-editing={!!settings || undefined}>
        <BackButton
          onBack={back}
          disabled={busy || docBusy}
          label={
            settings
              ? settings.fromSettings
                ? tr('Quay lại cài đặt')
                : tr('Quay lại dự án')
              : tr('Quay lại')
          }
        />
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
                  placeholder={tr('Bản tin sinh viên')}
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
                {tr('Mô tả')}
                <textarea
                  required
                  maxLength={4000}
                  rows={3}
                  value={brief.objective}
                  placeholder={tr('Một bản tin mỗi tuần')}
                  onChange={(e) => patch({ objective: e.target.value })}
                />
              </label>
              <label className="field" data-editor-area="criteria">
                {tr('Kết quả cần có')}{' '}
                <span className="visually-hidden">{tr('Mỗi dòng một tiêu chí')}</span>
                <textarea
                  required
                  rows={3}
                  value={brief.criteria}
                  placeholder={tr('Gửi số đầu tiên')}
                  title={tr('Mỗi dòng một tiêu chí')}
                  onChange={(e) => patch({ criteria: e.target.value })}
                />
              </label>
              <button
                type="button"
                className="pt-link pt-setup-zone"
                aria-haspopup="dialog"
                onClick={() => open('language')}
              >
                {LANGUAGE_NAMES[brief.language]} · {zoneName(brief.timeZone, tr.language)}{' '}
                <ChevronRight size={16} />
              </button>
              {pane === 'language' && (
                <FocusPanel title={tr('Ngôn ngữ')} back={close} close={close}>
                  <div className="pt-one-entry pt-setup">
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

                    <button type="button" className="primary-action" onClick={close}>
                      {tr('Xong')}
                    </button>
                  </div>
                </FocusPanel>
              )}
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
          {step === 2 && <Groups brief={brief} patch={patch} target={target} />}
          {step === 3 && (
            <>
              {!settings && (
                <div className="pt-group-title">
                  <h2>
                    <Flag size={17} />
                    {tr('Mốc bàn giao')}
                  </h2>
                </div>
              )}
              <EntryList
                items={milestones}
                set={(milestones) => patch({ milestones })}
                initial={
                  target?.area === 'newMilestone'
                    ? 'new'
                    : target?.area === 'milestones' && target.id
                      ? { id: target.id }
                      : undefined
                }
                add={{
                  label: tr('Thêm mốc'),
                  limit: 500,
                  create: () =>
                    blankMilestone(
                      (target?.area === 'newMilestone' &&
                        periods.find((p) => p.id === target.id)?.id) ||
                        periods.at(-1)?.id ||
                        '',
                    ),
                }}
                remove={tr('Bỏ mốc')}
                label={(i) => tr('Mốc {0}', i + 1)}
                name={(m) => m.name}
                detail={(m) => {
                  const period = periods.find((p) => p.id === m.periodId)
                  return (
                    <small>
                      {period ? <span data-user-content>{period.label}</span> : tr('Chọn lại kỳ')}
                      {m.dueDate && (
                        <>
                          {' '}
                          · <time dateTime={m.dueDate}>{m.dueDate}</time>
                        </>
                      )}
                    </small>
                  )
                }}
              >
                {(m, update) => (
                  <>
                    <label className="field">
                      {tr('Tên mốc')}
                      <input
                        data-start-focus
                        required
                        maxLength={160}
                        placeholder={tr('Duyệt số đầu tiên')}
                        value={m.name}
                        onChange={(e) => update({ name: e.target.value })}
                      />
                    </label>
                    <label className="field">
                      {tr('Điều kiện đạt')}
                      <textarea
                        rows={3}
                        required
                        maxLength={2000}
                        placeholder={tr('Bài đã qua biên tập và được duyệt.')}
                        value={m.criteria}
                        onChange={(e) => update({ criteria: e.target.value })}
                      />
                    </label>
                    <div className="form-pair">
                      <label className="field">
                        {tr('Kỳ bàn giao')}
                        <select
                          required
                          value={periods.some((p) => p.id === m.periodId) ? m.periodId : ''}
                          onChange={(e) => update({ periodId: e.target.value })}
                        >
                          <option value="">{tr('Chọn lại kỳ')}</option>
                          {periods.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="field">
                        {tr('Ngày bàn giao (nếu có)')}
                        <input
                          type="date"
                          min={
                            periods.find((p) => p.id === m.periodId)?.startDate ?? brief.startDate
                          }
                          max={periods.find((p) => p.id === m.periodId)?.endDate ?? brief.endDate}
                          value={m.dueDate ?? ''}
                          onChange={(e) => update({ dueDate: e.target.value || null })}
                        />
                      </label>
                    </div>
                  </>
                )}
              </EntryList>
              {!settings && (
                <button
                  type="button"
                  className="pt-link pt-setup-zone"
                  aria-haspopup="dialog"
                  onClick={() => open('notes')}
                >
                  <NotebookPen size={17} />
                  {tr('Thông tin cho AI')}
                  <ChevronRight size={16} />
                </button>
              )}
              {pane === 'notes' && (
                <FocusPanel title={tr('Thông tin cho AI')} back={close} close={close}>
                  <div className="pt-setup pt-one-entry">
                    <label className="field">
                      {tr('Ghi chú cho AI')}
                      <textarea
                        rows={3}
                        value={brief.constraints}
                        maxLength={12000}
                        placeholder={tr('Chưa có ảnh bìa')}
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
                    <button
                      type="button"
                      className="primary-action"
                      onClick={close}
                      disabled={docBusy}
                    >
                      {tr('Xong')}
                    </button>
                  </div>
                </FocusPanel>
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
                  <button type="submit" className="primary-action" disabled={docBusy}>
                    <ListPlus size={17} />
                    {hasDraft ? tr('Giữ danh sách việc') : tr('Tự thêm việc')}
                  </button>
                  <button
                    type="button"
                    className="pt-quiet"
                    aria-haspopup="dialog"
                    disabled={docBusy}
                    onClick={() => open('copy')}
                  >
                    <MessagesSquare size={16} />
                    {tr('Nhờ AI lập kế hoạch')} <ChevronRight size={15} />
                  </button>
                </div>
                {pane === 'copy' && (
                  <FocusPanel title={tr('Nhờ AI lập kế hoạch')} back={close} close={close}>
                    {prompt ? (
                      <div className="pg-plan-body">
                        <p className="microcopy">
                          {tr('Xem lại tên, lịch và ghi chú. Thời gian lưu tùy ứng dụng AI.')}
                        </p>
                        <CopyPrompt text={prompt} title={tr('Chép hướng dẫn')} />
                        <button
                          type="button"
                          className="pt-quiet"
                          onClick={() => leavePanel(close, () => onImport(prompt))}
                        >
                          {tr('Dán kết quả')}
                          <ArrowRight size={15} />
                        </button>
                      </div>
                    ) : (
                      <p className="pg-plan-body">
                        {tr('Điền nốt thông tin còn thiếu để chép hướng dẫn.')}
                      </p>
                    )}
                  </FocusPanel>
                )}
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
            <button type="submit" className="primary-action" disabled={step === 1 && !!error}>
              {tr('Tiếp tục')} <ArrowRight size={16} />
            </button>
          </div>
        )}
      </form>
      <aside className="pt-live">{preview}</aside>
      {leave && (
        <DiscardChanges
          onKeep={() => setLeave(false)}
          onDiscard={onBack}
          detail={tr('Thông tin dự án sẽ trở về lần lưu gần nhất.')}
        />
      )}
      {peek && (
        <FocusPanel
          title={tr('Xem trước dự án')}
          back={() => setPeek(false)}
          close={() => setPeek(false)}
        >
          <div className="pt-preview-mobile mobile-peek">{preview}</div>
        </FocusPanel>
      )}
    </div>
  )
}
