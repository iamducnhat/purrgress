import { evidenceURL, type Receipt, type Persona } from './evidence.ts'
import type { ProjectPlan, PlanTask, Workflow, Subtask } from './types.ts'

export type ReportScope = 'full' | 'masked'
export type ReportFilters = {
  scope: ReportScope
  names: boolean
  proof: boolean
  visible: number[]
}
export type ReportSource = {
  revision: number
  evidence: number
  receiptCount: number
  plan: ProjectPlan
  receipts: Receipt[]
}
export type Report = ReportSource &
  Omit<ReportFilters, 'visible'> & { format: 'purrgress.report.1' }
export type Publication = { version: number; expires: string; published: string; report: Report }
export type ReportLink = Omit<ReportFilters, 'visible'> & {
  id: string
  revision: number
  version: number
  expires: string
  updated: string
  old: boolean
  paused: boolean
  code?: string
}
export type ReportAccess = {
  capacity: number
  remaining: number
  enabled: boolean
  sandbox: boolean
  pendingOrder?: boolean
  masked: boolean
  ai: boolean
  links: ReportLink[]
  revision: number
  evidence: number
}
export type PublishOptions = ReportFilters & {
  id: string
  revision: number
  days: number
  link: string
  version: number
}
export const validReportCode = (code: string) => /^[a-f0-9]{64}$/.test(code)
export const shortId = (id: string) => '#' + id.slice(1).padStart(2, '0')
const enumeration = <T extends string>(s: T, list: T[]) => {
  if (!list.includes(s)) throw Error('invalid')
  return s
}
function indexFor(prefix: string, items: { id: string }[] = []) {
  const ids = new Map<string, string>()
  function rekey(id: string) {
    let value = ids.get(id)
    if (!value) {
      value = prefix + (ids.size + 1)
      ids.set(id, value)
    }
    return value
  }
  for (const item of items) rekey(item.id)
  return rekey
}

// The worker produces the public document from the locked server revision.
// This allowlist is the privacy boundary. No source objects are spread into
// output, including old task IDs, author keys and text on deleted tasks.
export function makeReport(src: ReportSource, options: ReportFilters): Report {
  const { scope, names, proof, visible } = options
  const full = scope === 'full'
  const { plan: p, revision, evidence, receiptCount } = src
  if (
    ![true, false].includes(names) ||
    ![true, false].includes(proof) ||
    (!full && scope !== 'masked') ||
    (!full && proof) ||
    !Array.isArray(visible) ||
    visible.length > p.tasks.length ||
    visible.some((i) => !Number.isSafeInteger(i) || i < 0 || i >= p.tasks.length) ||
    (full && visible.length) ||
    new Set(visible).size !== visible.length
  )
    throw Error('invalid')
  const exposed = new Set(visible)
  const person = indexFor('m', p.people),
    task = indexFor('t', p.tasks),
    period = indexFor('p', p.periods)
  const goal = indexFor('g', p.goals),
    account = indexFor('a')
  const detail = (text?: string) => (full && text ? text : '')
  const identifier = (id: string) => shortId(task(id))
  function publicTask(t: PlanTask, i: number): PlanTask {
    const part = indexFor('s', t.subtasks)
    const procedure = (w: Workflow): Workflow => {
      const chain = indexFor('c', w.chains),
        node = indexFor('n', w.nodes)
      return {
        title: detail(w.title),
        chains: w.chains.map((c) => ({
          id: chain(c.id),
          title: detail(c.title) || shortId(chain(c.id)),
        })),
        nodes: w.nodes.map((n) => ({
          id: node(n.id),
          chainId: chain(n.chainId),
          title: detail(n.title) || shortId(node(n.id)),
          instructions: detail(n.instructions),
          input: detail(n.input),
          output: detail(n.output),
          criteria: detail(n.criteria),
          dependsOn: n.dependsOn.map(node),
          partIds: n.partIds.map(part),
          ...(n.when && { when: { step: node(n.when.step), answer: n.when.answer } }),
        })),
      }
    }
    const step = (s: Subtask): Subtask => ({
      id: part(s.id),
      kind: enumeration(s.kind, ['slider', 'choice', 'check']),
      title: detail(s.title) || shortId(part(s.id)),
      value: s.value,
      steps: s.steps,
      weight: s.weight,
      minutes: s.minutes,
      ...(s.options && { options: full ? [s.options[0], s.options[1]] : ['1', '2'] }),
      ...(full && { unit: s.unit, group: s.group }),
    })
    return {
      id: task(t.id),
      title: full || exposed.has(i) ? t.title : identifier(t.id),
      description: detail(t.description),
      periodId: period(t.periodId),
      goalId: goal(t.goalId),
      priority: t.priority,
      urgency: t.urgency,
      status: t.status,
      assigneeIds: t.assigneeIds.map(person),
      dependsOn: t.dependsOn.map(task),
      startDate: t.startDate,
      dueDate: t.dueDate,
      repeat: t.repeat,
      definitionOfDone: detail(t.definitionOfDone),
      effortMinutes: t.effortMinutes,
      inputs: full ? t.inputs.map(({ title, details }) => ({ title, details })) : [],
      outputs: full ? t.outputs.map(({ title, details }) => ({ title, details })) : [],
      ...(t.subtasks && { subtasks: t.subtasks.map(step) }),
      ...(t.workflow && { workflow: procedure(t.workflow) }),
    }
  }
  const plan: ProjectPlan = {
    schemaVersion: '1.4',
    project: {
      name: detail(p.project.name),
      objective: detail(p.project.objective),
      startDate: p.project.startDate,
      endDate: p.project.endDate,
      cadence: p.project.cadence,
      language: p.project.language,
      timeZone: full ? p.project.timeZone : 'UTC',
      successCriteria: full ? p.project.successCriteria.map((x) => x) : [],
    },
    periods: p.periods.map((s) => ({
      id: period(s.id),
      label: detail(s.label) || shortId(period(s.id)),
      startDate: s.startDate,
      endDate: s.endDate,
    })),
    goals: p.goals.map((g) => ({
      id: goal(g.id),
      name: detail(g.name) || shortId(goal(g.id)),
      successCriteria: detail(g.successCriteria),
    })),
    people: p.people.map((s) => ({
      id: person(s.id),
      name: names ? s.name : shortId(person(s.id)),
      role: detail(s.role),
      capacityMinutesPerWeek: s.capacityMinutesPerWeek,
    })),
    milestones: p.milestones.map((m, i) => ({
      id: 'l' + (i + 1),
      name: detail(m.name) || '#' + (i + 1),
      criteria: detail(m.criteria),
      dueDate: m.dueDate,
      taskIds: m.taskIds.map(task),
      periodId: period(m.periodId),
    })),
    tasks: p.tasks.map(publicTask),
  }
  const roster = new Map(plan.people.map((m) => [m.id, m.name]))
  const titles = new Map(plan.tasks.map((t) => [t.id, t.title]))
  function persona(a: Persona): Persona {
    const key = account(a.key)
    const position = a.person ? person(a.person) : null
    // Account display names, emails and global profile keys are never shared.
    return {
      key,
      person: position,
      name: null,
      role: enumeration(a.role, ['owner', 'editor', 'viewer', 'contributor']),
      label:
        (position && (!names || a.label === roster.get(position)) && roster.get(position)) ||
        '@' + key.slice(1).padStart(2, '0'),
    }
  }
  const receipts: Receipt[] = src.receipts.map((r) => ({
    revision: r.revision,
    at: r.at,
    actor: persona(r.actor),
    required: r.required,
    submittedAt: r.submittedAt,
    version: r.version,
    earlierQuestions: r.earlierQuestions,
    changes: r.changes.map((c) => ({
      task: task(c.task),
      title: titles.get(task(c.task)) ?? (full ? c.title : identifier(c.task)),
      assignees: c.assignees.map(person),
      kind: c.kind,
      before: c.before,
      after: c.after,
      from: c.from,
      to: c.to,
    })),
    ...(proof && { note: r.note, url: evidenceURL(r.url) }),
    checks: r.checks.map((v) => ({
      at: v.at,
      decision: v.decision,
      actor: persona(v.actor),
      ...(proof && { reason: v.reason }),
    })),
  }))
  return {
    format: 'purrgress.report.1',
    scope,
    names,
    proof,
    revision,
    evidence,
    plan,
    receipts,
    receiptCount,
  }
}
