import { useState, useLayoutEffect, useRef, useMemo, type Ref } from 'react'
import { ArrowUpRight, Check, MessageCircleQuestion, RotateCcw, Eye } from 'lucide-react'
import { Steps } from '@/components/workflow/Steps'
import { PeerStrength } from '@/components/evidence/Receipt'
import { useLanguage } from '@/components/Language'
import { reviewReceipt, reviewChoice, reviewExample, type TrialReview } from '@/lib/report-trial'
import ReportView, { type ReportReturn } from '@/components/evidence/ReportView'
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
        <h2 className="visually-hidden" id="tour-print-title">{template.name}</h2>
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

        </div>

        <a
          className="tour-link"
          href={href + '&samplePrint=' + run.pages + 'x' + run.languages + '#template=print-run'}
        >
          {t('Dùng quy trình này')} <ArrowUpRight size={16} />
        </a>
      </div>
      <div className="tour-test">
        <output className="pg-trial-progress" aria-label={t('Tiến độ')}>{percent}%</output>
        <div className="pt-rollup" aria-hidden>
          <i style={{ width: percent + '%' }} />
        </div>
        <Steps
          rehearsal
          key={run.version}
          workflow={task.workflow!}
          subtasks={parts}
          parentTitle={task.title}
          onProgress={(id, value) => setTask((last) => advance(last, id, value))}
        />
        <div className="tour-hint">
          <span>{run.pages} × {run.languages} = {parts[0].steps} {parts[0].unit}</span>
          <button type="button" aria-label={reset} title={reset} onClick={() => configure(run.pages, run.languages)}>
            <RotateCcw size={16} />
          </button>
        </div>
      </div>
    </section>
  )
}

function SampleReport({
  trial,
  onChange,
  route,
}: {
  trial: TrialReview & { view: ReportScope }
  onChange: (next: TrialReview) => void
  route?: Ref<ReportReturn>
}) {
  const t = useLanguage()
  const report = useMemo(
    () => reviewExample(t, trial.votes, trial.view),
    [t, trial.votes, trial.view],
  )
  return (
    <section className="pg-tour-report" aria-label={t('Xem như giảng viên')}>
      <ReportView route={route} key={trial.view} report={report} switcher={
          <select className="pg-read-scope" aria-label={t('Nội dung báo cáo')} value={trial.view} onChange={e=>onChange({...trial, view:e.target.value==='full'?'full':'masked'})}>
            <option value="full">{t('Đầy đủ')}</option>
            <option value="masked">{t('Đã ẩn chi tiết')}</option>
          </select>
      }/>
    </section>
  )
}

export function CheckTrial({
  route,
  reset,
  trial,
  onChange,
}: {
  reset: string
  trial: TrialReview
  route?: Ref<ReportReturn>
  onChange: (next: TrialReview) => void
}) {
  const t = useLanguage()
  const item = reviewReceipt(t, trial.votes)
  const checks = item.checks
  const previous = useRef(trial.view)
  const panel = useRef<HTMLDivElement>(null)
  function changeView(view: TrialReview['view']) {
    onChange({ ...trial, view })
  }
  useLayoutEffect(() => {
    if (previous.current===trial.view) return
    previous.current = trial.view
    panel.current
      ?.querySelector<HTMLElement>('.pg-read-scope, .pg-open-sample')
      ?.focus({ preventScroll: true })
    panel.current?.closest('#practice')?.scrollIntoView({ block: 'start' })
  }, [trial.view])
  return (
    <div ref={panel}>
      {trial.view ? (
        <SampleReport
          trial={{ ...trial, view: trial.view }}
          onChange={onChange}
          route={route}
        />
      ) : (
        <section className="tour-sample pg-proof-trial" aria-labelledby="tour-check-title">
          <div className="tour-intro">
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
            <blockquote>
              <strong id="tour-check-title">Linh · {t('Chú thích')}</strong>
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
                      {a === 'confirm' ? t('Xác nhận') : t('Hỏi thêm')}
                    </button>
                  ))}
                </div>

              </div>
            ))}
            {checks.some(c=>c.reason)&&<p>{t('Bản tiếng Anh đã sửa chưa?')}</p>}
            <div className="tour-hint">
              <span role="status">
                <PeerStrength item={item} />
              </span>
              <button type="button" aria-label={reset} title={reset} onClick={() => onChange({ ...trial, votes: 'nn' })}>
                <RotateCcw size={16} />
              </button>
            </div>
          </div>
        </section>
      )}
    </div>
  )
}
