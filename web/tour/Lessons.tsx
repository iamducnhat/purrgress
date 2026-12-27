import { useState } from 'react'
import { ArrowUpRight, Check, MessageCircleQuestion, RotateCcw } from 'lucide-react'
import { Steps } from '@/components/workflow/Steps'
import { PeerStrength } from '@/components/evidence/Receipt'
import { useLanguage } from '@/components/Language'
import type { PeerCheck, Persona, Receipt } from '@/lib/evidence'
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

function person(key: string): Persona {
  return { key, name: key, person: key, label: key, role: 'contributor' }
}
export function CheckTrial({ reset }: { reset: string }) {
  const t = useLanguage()
  const [checks, update] = useState<PeerCheck[]>([])
  const at = '2027-03-07T12:00:00Z'
  const item: Receipt = {
    revision: 6,
    at,
    actor: person('Linh'),
    required: true,
    version: 1,
    submittedAt: at,
    checks,
    earlierQuestions: 0,
    note: t('Mình đã đối chiếu chú thích ở trang 2 với ảnh gốc và sửa tên phố.'),
    changes: [
      {
        task: 'photo',
        kind: 'completed',
        title: t('Soát ảnh và chú thích'),
        assignees: ['Linh'],
        before: 75,
        after: 100,
      },
    ],
  }
  function toggle(key: string, decision: PeerCheck['decision']) {
    const earlier = checks.filter((c) => c.actor.key !== key)
    const remove = checks.some((c) => c.actor.key === key && c.decision === decision)
    const reason = decision === 'question' ? t('Bản tiếng Anh đã sửa chưa?') : null
    update(remove ? earlier : [...earlier, { actor: person(key), decision, reason, at }])
  }
  return (
    <section className="tour-sample pg-proof-trial" aria-labelledby="tour-check-title">
      <div className="tour-intro">
        <h2 id="tour-check-title">{t('Ai đã kiểm tra?')}</h2>
        <p>
          {t(
            'Linh vừa gửi minh chứng. Thử cho An xác nhận, rồi xem điều gì xảy ra khi Nam thắc mắc.',
          )}
        </p>
        <p>
          {t('Cần một thành viên khác xác nhận. Nếu còn thắc mắc, báo cáo sẽ ghi là cần làm rõ.')}
        </p>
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
                  onClick={() => toggle(name, a)}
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
          <button type="button" onClick={() => update([])}>
            <RotateCcw size={14} />
            {reset}
          </button>
        </div>
      </div>
    </section>
  )
}
