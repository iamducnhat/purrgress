import { shortId, type Report } from '../../lib/reports.ts'
import type { Persona } from '../../lib/evidence.ts'
import type { Translator } from '../../lib/i18n.ts'

// A person on the board and the account that made a particular save are
// different things. Keep the historic role. Link aliases only when the
// report already contains that relation. Never use a global account ID.
export function reportedAccounts(raw: Report) {
  const marked = new Set<string>()
  const roles = new Map<string, string>()
  const users = new Map<string, string>()
  function observe(a: Persona) {
    if (!/^a[1-9]\d*$/.test(a.key)) return
    const role = JSON.stringify([a.person, a.label])
    if (roles.has(a.key) && roles.get(a.key) !== role) marked.add(a.key)
    roles.set(a.key, role)
    if (!a.person) return
    for (const scope of ['p-' + a.person, ...(a.label ? ['n-' + a.label] : [])]) {
      const other = users.get(scope)
      if (other && other !== a.key) {
        marked.add(a.key)
        marked.add(other)
      }
      users.set(scope, a.key)
    }
  }
  for (const r of raw.receipts) {
    observe(r.actor)
    for (const c of r.checks) observe(c.actor)
  }
  return marked
}

// Localize the viewer's copy only. The project, review choices, and the
// signed snapshot keep their exact server-assigned identifiers.
export function readableReport(raw: Report, t: Translator, marked = reportedAccounts(raw)): Report {
  const report = structuredClone(raw)
  const { plan, receipts } = report
  if (!raw.names) {
    for (const m of plan.people) m.name = t('Thành viên #{0}', shortId(m.id).slice(1))
  }
  const members = new Map(plan.people.map((m) => [m.id, m.name]))
  function label(a: Persona) {
    const alias = '@' + a.key.slice(1).padStart(2, '0')
    if (!raw.names && a.person && members.has(a.person)) a.label = members.get(a.person)!
    if (a.label === alias) a.label = t('Tài khoản') + ' ' + alias
    else if (marked.has(a.key)) a.label = (a.label || t('Tài khoản')) + ' · ' + alias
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
