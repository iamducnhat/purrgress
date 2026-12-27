import { useState, useLayoutEffect, useRef, useMemo } from 'react'
import { ArrowUpRight, Check, MessageCircleQuestion, RotateCcw, Eye, ArrowLeft } from 'lucide-react'
import { Steps } from '@/components/workflow/Steps'
import { PeerStrength } from '@/components/evidence/Receipt'
import { useLanguage } from '@/components/Language'
import { reviewReceipt, reviewChoice, reviewExample, type TrialReview } from '@/lib/report-trial'
import ReportView from '@/components/evidence/ReportView'
import type { ReportScope } from '@/lib/reports'
import { SAMPLE_PLAN } from '@/lib/sample-plan'
import { printChoices, printSizes } from '@/lib/print-trial'
import { libraryOriginals } from '@/lib/originals'
import { instantiate } from '@/lib/templates'
import { advance, metrics } from '@/lib/subtasks'

export function PrintTrial({
  href,
  reset,
  size,
  onSize,
}: {
  href: string
  reset: string
  size: string
  onSize: (value: string) => void
}) {
  const t = useLanguage()
  const template = libraryOriginals(t.language)['print-run']
  function proof(pages: string, languages: string) {
    const doc = instantiate(template, {
      today: '2027-03-01',
      start: '2027-03-01',
      values: { pages, languages },
    })
    if ('project' in doc) throw Error('print_procedure')
    return { ...SAMPLE_PLAN.tasks[0], ...doc, title: doc.workflow.title, status: 'todo' as const }
  }
  const [run, setRun] = useState(() => ({
    ...(printSizes(size) ?? { pages: '2', languages: '2' }),
    version: 0,
  }))
  const [task, setTask] = useState<ReturnType<typeof advance>>(() =>
    proof(run.pages, run.languages),
  )
  const parts = task.subtasks!
  const { percent } = metrics(parts, task.workflow)
  const changed = parts.some((p) => p.value !== 0)
  function configure(pages: string, languages: string) {
    onSize(pages + 'x' + languages)
    setRun({ pages, languages, version: run.version + 1 })
    setTask(proof(pages, languages))
  }
  return (
    <section className="tour-sample pg-print-trial" aria-labelledby="tour-print-title">
      <div className="tour-intro">
        <h2 id="tour-print-title">{template.name}</h2>
        <p>
          {t(
            'Thử đổi số trang, rồi kéo thanh đến cuối. Bước soát ảnh chiếm phần lớn công việc. Chọn “Cần sửa” để xem bước nào xuất hiện.',
          )}
        </p>
        <div className="pg-print-size">
          {(['pages', 'languages'] as const).map((k) => (
            <label key={k}>
              {template.fields.find((f) => f.key === k)?.label}
              <select
                value={run[k]}
                disabled={changed}
                onChange={(e) =>
                  configure(
                    k === 'pages' ? e.target.value : run.pages,
                    k === 'languages' ? e.target.value : run.languages,
                  )
                }
              >
                {printChoices[k].map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </label>
          ))}
          <output aria-label={t('Tổng số trang cần soát')}>
            {run.pages} × {run.languages} = {parts[0].steps} {parts[0].unit}
          </output>
        </div>
        {changed && <small>{t('Đặt lại để đổi số trang hoặc số ngôn ngữ.')}</small>}
        <a
          className="tour-link"
          href={href + '&samplePrint=' + run.pages + 'x' + run.languages + '#template=print-run'}
        >
          {t('Dùng quy trình này')} <ArrowUpRight size={16} />
        </a>
      </div>
      <div className="tour-test">
        <div className="tour-task">
          <h2>{t('Tiến độ')}</h2>
          <output>{percent}%</output>
        </div>
        <div className="pt-rollup" aria-hidden>
          <i style={{ width: percent + '%' }} />
        </div>
        <Steps
          key={run.version}
          workflow={task.workflow!}
          subtasks={parts}
          parentTitle={task.title}
          onProgress={(id, value) => setTask((last) => advance(last, id, value))}
        />
        <div className="tour-hint">
          <span>{t('Bảng mẫu')}</span>
          <button type="button" onClick={() => configure(run.pages, run.languages)}>
            <RotateCcw size={14} />
            {reset}
          </button>
        </div>
      </div>
    </section>
  )
}

function SampleReport({
  trial,
  onChange,
  back,
}: {
  trial: TrialReview & { view: ReportScope }
  onChange: (next: TrialReview) => void
  back: () => void
}) {
  const t = useLanguage()
  const report = useMemo(
    () => reviewExample(t, trial.votes, trial.view),
    [t, trial.votes, trial.view],
  )
  return (
    <section className="pg-tour-report" aria-label={t('Xem như giảng viên')}>
      <div className="pg-report-controls">
        <button className="pt-quiet" type="button" onClick={back}>
          <ArrowLeft size={16} />
          {t('Quay lại minh chứng')}
        </button>
        <div className="pt-choices" role="group" aria-label={t('Nội dung báo cáo')}>
          <button
            type="button"
            aria-pressed={trial.view === 'full'}
            onClick={() => onChange({ ...trial, view: 'full' })}
          >
            {t('Bản đầy đủ')}
          </button>
          <button
            type="button"
            aria-pressed={trial.view === 'masked'}
            onClick={() => onChange({ ...trial, view: 'masked' })}
          >
            {t('Ẩn nội dung')}
          </button>
        </div>
      </div>
      <p className="pg-demo-only">
        {t('Đây là dự án mẫu. Bạn có thể thử cả hai bản mà không tạo liên kết chia sẻ.')}
      </p>
      <ReportView key={trial.view} report={report} />
    </section>
  )
}

export function CheckTrial({
  reset,
  trial,
  onChange,
}: {
  reset: string
  trial: TrialReview
  onChange: (next: TrialReview) => void
}) {
  const t = useLanguage()
  const item = reviewReceipt(t, trial.votes)
  const checks = item.checks
  const moved = useRef(false)
  const panel = useRef<HTMLDivElement>(null)
  function changeView(view: TrialReview['view']) {
    moved.current = true
    onChange({ ...trial, view })
  }
  useLayoutEffect(() => {
    if (!moved.current) return
    moved.current = false
    panel.current
      ?.querySelector<HTMLButtonElement>('.pg-report-controls > button, .pg-open-sample')
      ?.focus({ preventScroll: true })
    panel.current?.closest('#practice')?.scrollIntoView({ block: 'start' })
  }, [trial.view])
  return (
    <div ref={panel}>
      {trial.view ? (
        <SampleReport
          trial={{ ...trial, view: trial.view }}
          onChange={onChange}
          back={() => changeView(null)}
        />
      ) : (
        <section className="tour-sample pg-proof-trial" aria-labelledby="tour-check-title">
          <div className="tour-intro">
            <h2 id="tour-check-title">{t('Ai đã kiểm tra?')}</h2>
            <p>
              {t(
                'Linh vừa gửi minh chứng. Thử cho An xác nhận, rồi xem điều gì xảy ra khi Nam thắc mắc.',
              )}
            </p>
            <p>
              {t(
                'Cần một thành viên khác xác nhận. Nếu còn thắc mắc, báo cáo sẽ ghi là cần làm rõ.',
              )}
            </p>
            <button
              type="button"
              className="tour-link pg-open-sample"
              onClick={() => changeView('full')}
            >
              <Eye size={16} />
              {t('Xem như giảng viên')}
            </button>
          </div>
          <div className="tour-test">
            <div className="tour-task">
              <h2>{item.changes[0].title}</h2>
              <output>{t('Đã xong')}</output>
            </div>
            <blockquote>
              <strong>Linh</strong>
              <p>{item.note}</p>
            </blockquote>
            {['An', 'Nam'].map((name) => (
              <div key={name} className="pg-tour-peer" role="group" aria-label={name}>
                <strong>{name}</strong>
                <div>
                  {(['confirm', 'question'] as const).map((a) => (
                    <button
                      key={a}
                      type="button"
                      aria-pressed={checks.some((c) => c.actor.key === name && c.decision === a)}
                      onClick={() =>
                        onChange({ ...trial, votes: reviewChoice(trial.votes, name, a) })
                      }
                    >
                      {a === 'confirm' ? <Check size={15} /> : <MessageCircleQuestion size={15} />}
                      {a === 'confirm' ? t('Xác nhận') : t('Cần làm rõ')}
                    </button>
                  ))}
                </div>
                {checks.find((c) => c.actor.key === name)?.reason && (
                  <p>{t('Bản tiếng Anh đã sửa chưa?')}</p>
                )}
              </div>
            ))}
            <div className="tour-hint">
              <span role="status">
                <PeerStrength item={item} />
              </span>
              <button type="button" onClick={() => onChange({ ...trial, votes: 'nn' })}>
                <RotateCcw size={14} />
                {reset}
              </button>
            </div>
          </div>
        </section>
      )}
    </div>
  )
}
