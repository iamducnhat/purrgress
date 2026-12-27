import type { PeerCheck, Persona, Receipt } from './evidence.ts'
import { examplePlan } from './example-language.ts'
import type { Translator } from './i18n.ts'
import { makeReport, type ReportScope } from './reports.ts'
import { SAMPLE_PLAN } from './sample-plan.ts'
import { advance } from './subtasks.ts'

// A bookmarked lesson can carry just two simulated choices and a viewing mode.
// It cannot supply a board, a link code, a reviewer identity or any free text.
export type TrialReview = { votes: string; view: ReportScope | null }
export function trialReview(query: URLSearchParams): TrialReview {
  const view = query.get('sampleReport')
  const votes = query.get('votes')
  return {
    votes: votes && /^[nyq]{2}$/.test(votes) ? votes : 'nn',
    view: view === 'full' || view === 'masked' ? view : null,
  }
}
export function trialParameters(trial: TrialReview) {
  return (
    (trial.view ? '&sampleReport=' + trial.view : '') +
    (trial.votes === 'nn' ? '' : '&votes=' + trial.votes)
  )
}

const people = ['An', 'Nam'] as const
const at = (day: number, hour = 8) =>
  '2027-03-' + String(day).padStart(2, '0') + 'T' + String(hour).padStart(2, '0') + ':00:00Z'
const person = (key: string): Persona => ({
  key,
  name: key,
  person: key.toLowerCase(),
  label: key,
  role: key === 'An' ? 'owner' : 'contributor',
})

export function reviewChoice(votes: string, name: string, decision: PeerCheck['decision']) {
  return people
    .map((member, i) => {
      if (name !== member) return votes[i]
      const s = decision === 'confirm' ? 'y' : 'q'
      return votes[i] === s ? 'n' : s
    })
    .join('')
}
export function reviewReceipt(t: Translator, votes: string): Receipt {
  const checks: PeerCheck[] = []
  people.forEach((key, i) => {
    if (votes[i] === 'y' || votes[i] === 'q')
      checks.push({
        actor: person(key),
        decision: votes[i] === 'y' ? 'confirm' : 'question',
        reason: votes[i] === 'q' ? t('Bản tiếng Anh đã sửa chưa?') : null,
        at: at(11, 9 + i),
      })
  })
  return {
    revision: 6,
    at: at(11),
    submittedAt: at(11),
    version: 1,
    required: true,
    earlierQuestions: 0,
    actor: person('Linh'),
    checks,
    note: t('Mình đã đối chiếu chú thích ở trang 2 với ảnh gốc và sửa tên phố.'),
    changes: [
      {
        task: 'chuthich',
        kind: 'completed',
        title: t('Soát ảnh và chú thích'),
        assignees: ['linh'],
        from: 'in_progress',
        to: 'done',
        before: 75,
        after: 100,
      },
    ],
  }
}

// Use the same projection as the hosted reader, with a fixed fictional source.
// No account session, draft, payment or report service participates in the demo.
export function reviewExample(t: Translator, votes: string, scope: ReportScope) {
  const base = examplePlan(SAMPLE_PLAN, t.language)
  const item = reviewReceipt(t, votes)
  const tasks = base.tasks.map((task) => {
    switch (task.id) {
      case 'chuthich':
        return { ...advance(task, 'chu-thich', 12), title: item.changes[0].title }
      case 'giay':
        return advance(task, 'den-vang', 2)
      case 'xac-nhan':
      case 'chot-anh':
        return { ...task, status: 'done' as const }
      default:
        return task
    }
  })
  function prior(
    revision: number,
    day: number,
    name: string,
    id: string,
    note: string,
    after: number,
    peers: string[],
  ): Receipt {
    const task = tasks.find((task) => task.id === id)!
    const completed = after === 100
    return {
      revision,
      at: at(day),
      submittedAt: at(day),
      actor: person(name),
      version: 1,
      required: true,
      earlierQuestions: 0,
      note,
      changes: [
        {
          task: id,
          title: task.title,
          kind: completed ? 'completed' : 'progress',
          assignees: task.assigneeIds,
          before: 0,
          after,
          from: id === 'xac-nhan' ? 'in_progress' : 'todo',
          to: completed ? 'done' : 'in_progress',
        },
      ],
      checks: peers.map((key, i) => ({
        actor: person(key),
        decision: 'confirm',
        reason: null,
        at: at(day, 9 + i),
      })),
    }
  }
  const receipts = [
    item,
    prior(5, 10, 'Linh', 'chuthich', t('Đã soát 9 trong 12 chú thích.'), 75, ['Nam']),
    prior(4, 7, 'An', 'chot-anh', t('Nhóm đã chọn 12 ảnh để in.'), 100, ['Linh', 'Nam']),
    prior(3, 5, 'Nam', 'giay', t('Mình đã thử hai mẫu giấy dưới đèn vàng.'), 25, ['An']),
    prior(2, 4, 'Linh', 'xac-nhan', t('Mọi người trong ảnh đều đã đồng ý cho in.'), 100, ['An']),
  ]
  return makeReport(
    {
      plan: { ...base, tasks },
      revision: item.revision,
      evidence: item.revision,
      receipts,
      receiptCount: receipts.length,
    },
    { scope, names: scope === 'full', proof: scope === 'full', visible: [] },
  )
}
