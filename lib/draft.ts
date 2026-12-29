import { isLanguage } from './languages.ts'
import type { Brief } from './intake.ts'
import type { Coverage } from './planning/proposal.ts'
import type { ProjectPlan } from './types.ts'
import { validateProjectPlan } from './plan-validation.ts'

export type DraftMode = 'brief' | 'review' | 'import'
export type Origin = 'brief' | 'import' | 'ai' | 'agent' | 'platform'
export type Draft = {
  mode: DraftMode
  brief: Brief | null
  plan: ProjectPlan | null
  origin: Origin
  source: string
  listName?: string
  step: number
  notes: string[]
  coverage: Coverage[]
}
export const DRAFT_KEY = 'progress-tracker:tab-draft:v1'
export function draftMode(v: unknown): v is DraftMode {
  return v === 'brief' || v === 'import' || v === 'review'
}

function strings(v: unknown, count: number): v is string[] {
  return Array.isArray(v) && v.length <= count && v.every((s) => typeof s === 'string')
}
function object(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v)
}

function validBrief(v: unknown): v is Brief {
  if (!object(v)) return false
  const text = (row: Record<string, unknown>, ...keys: string[]) =>
    keys.every((k) => typeof row[k] === 'string')
  const list = (rows: unknown, max: number, valid: (row: Record<string, unknown>) => boolean) =>
    Array.isArray(rows) &&
    rows.length <= max &&
    rows.every((r) => object(r) && !!r.id && text(r, 'id') && valid(r))
  return (
    text(
      v,
      'name',
      'objective',
      'criteria',
      'startDate',
      'endDate',
      'timeZone',
      'cadence',
      'constraints',
    ) &&
    isLanguage(v.language) &&
    ['week', 'month', 'sprint', 'phase', 'custom'].includes(String(v.cadence)) &&
    typeof v.alignMonday === 'boolean' &&
    Number.isFinite(v.count) &&
    Number.isFinite(v.sprintDays) &&
    strings(v.labels, 200) &&
    !('retained' in v) &&
    v.documents === '' &&
    list(v.custom, 200, (r) => text(r, 'label', 'startDate', 'endDate')) &&
    list(
      v.people,
      200,
      (r) =>
        text(r, 'name', 'role') &&
        (r.capacityMinutesPerWeek === null || Number.isFinite(r.capacityMinutesPerWeek)),
    ) &&
    list(v.goals, 100, (r) => text(r, 'name', 'successCriteria')) &&
    list(
      v.milestones,
      500,
      (r) =>
        text(r, 'name', 'periodId', 'criteria') &&
        strings(r.taskIds, 2000) &&
        (r.dueDate === null || text(r, 'dueDate')),
    )
  )
}

// Opt-in per tab. Never persist imported source documents, an agent ticket,
// a generated external prompt, consent flags, tokens or the cloud destination.
export function encodeDraft(value: Draft) {
  const { mode, brief, plan, origin, step, source, notes, coverage } = value
  return JSON.stringify({
    mode,
    origin,
    step,
    plan,
    source: mode === 'import' ? source : '',
    listName: mode === 'import' && source ? value.listName : undefined,
    notes,
    coverage,
    brief: brief ? { ...brief, documents: '' } : null,
  })
}
export function restoreDraft(raw: string | null): Draft | null {
  if (!raw) return null
  if (raw.length > 4 * 1024 * 1024) throw new Error('draft')
  const v: unknown = JSON.parse(raw)
  if (
    !object(v) ||
    !draftMode(v.mode) ||
    !['brief', 'import', 'ai', 'agent', 'platform'].includes(String(v.origin)) ||
    typeof v.origin !== 'string' ||
    typeof v.source !== 'string' ||
    (v.listName !== undefined &&
      (v.mode !== 'import' || typeof v.listName !== 'string' || v.listName.length > 160)) ||
    typeof v.step !== 'number' ||
    ![0, 1, 2, 3].includes(v.step) ||
    !(v.brief === null || validBrief(v.brief)) ||
    (v.mode === 'brief' && !v.brief) ||
    !strings(v.notes, 256) ||
    !Array.isArray(v.coverage) ||
    v.coverage.length > 200 ||
    !v.coverage.every((c) => object(c) && typeof c.criterion === 'string' && strings(c.tasks, 2000))
  )
    throw new Error('draft')
  const plan = v.plan === null ? null : validateProjectPlan(v.plan).plan
  if ((v.mode === 'review' || v.plan !== null) && !plan) throw new Error('draft')
  return {
    mode: v.mode,
    origin: v.origin as Origin,
    step: v.step,
    brief: v.brief,
    plan,
    source: v.source,
    ...(typeof v.listName === 'string' && { listName: v.listName }),
    notes: v.notes,
    coverage: v.coverage,
  }
}
