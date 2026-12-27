import { shortId, type Report } from '../../lib/reports.ts'
import type { Persona } from '../../lib/evidence.ts'
import type { Translator } from '../../lib/i18n.ts'

// Localize the viewer's copy only. The project, review choices, and the
// signed snapshot keep their exact server-assigned identifiers.
export function readableReport(raw: Report, t: Translator): Report {
  if (raw.names && raw.scope === 'full') return raw
  const report = structuredClone(raw)
  const { plan, receipts } = report
  if (!raw.names) {
    for (const m of plan.people) m.name = t('Thành viên #{0}', shortId(m.id).slice(1))
  }
  const members = new Map(plan.people.map((m) => [m.id, m.name]))
  function label(a: Persona) {
    if (!raw.names && a.person && members.has(a.person)) a.label = members.get(a.person)!
    else if (a.label?.startsWith('@') && a.label === '@' + a.key.slice(1).padStart(2, '0'))
      a.label = t('Tài khoản') + ' ' + a.label
  }
  for (const r of receipts) {
    label(r.actor)
    for (const c of r.checks) label(c.actor)
  }
  if (raw.scope === 'full') return report
  const title = (id: string, current: string) =>
    current === shortId(id) ? t('Công việc') + ' ' + current : current
  for (const g of plan.goals) g.name = t('Mục tiêu {0}', shortId(g.id))
  for (const p of plan.periods) p.label = t('Kỳ {0}', shortId(p.id))
  for (const m of plan.milestones) m.name = t('Mốc {0}', shortId(m.id))
  for (const task of plan.tasks) {
    task.title = title(task.id, task.title)
    for (const step of task.workflow?.nodes ?? []) step.title = t('Bước {0}', step.title)
    for (const chain of task.workflow?.chains ?? []) chain.title = t('Nhóm {0}', chain.title)
    for (const part of task.subtasks ?? []) part.title = t('Bước {0}', part.title)
  }
  for (const r of receipts) for (const c of r.changes) c.title = title(c.task, c.title)
  return report
}
