import { calculate, expression, formulaGraph } from './formula.ts'
import type { View, Preset } from './display.ts'
import type { ThemeId, Appearance } from './themes.ts'
import schema from '../contracts/template.v1.1.schema.json' with { type: 'json' }
import type { Language } from './languages.ts'
import { conforms, parseData, validDate, validateProjectPlan } from './plan-validation.ts'
import { fromTemplate, offsetDate } from './planner-tools.ts'
import type { Procedure, ProjectPlan, Subtask } from './types.ts'
import { flowIssue, inspectFlow } from './workflow.ts'

export const CATEGORIES = ['work', 'study', 'creative', 'personal', 'engineering'] as const
export type Category = (typeof CATEGORIES)[number]
export type Field = {
  key: string
  label: string
  type: 'text' | 'number' | 'choice' | 'date'
  default?: string
  options?: string[]
  targets?: string[]
  formula?: string
}
export type TemplateKind = 'project' | 'workflow' | 'bundle'
export type TemplateInfo = {
  format: 'purrgress.template/1'
  kind: TemplateKind
  name: string
  description: string
  category: Category
  language: Language
  fields: Field[]
  appearance?: { theme: ThemeId; mode: Appearance; preset: Preset; view: 'auto' | View }
}
export type Template = TemplateInfo &
  (
    | { kind: 'project'; plan: ProjectPlan; procedure?: never }
    | { kind: 'workflow' | 'bundle'; procedure: Procedure; plan?: never }
  )
export type Values = Record<string, string>
export type TemplateBody = ProjectPlan | Procedure
export const templateLimit = 512 * 1024
const token = /\{\{\s*([A-Za-z][\w.-]{0,47})\s*\}\}/g
const computed = ['today', 'start', 'end']
export const validKey = (key: string) =>
  /^[a-zA-Z][\w.-]{0,47}$/.test(key) &&
  !computed.includes(key) &&
  !Object.hasOwn(Object.prototype, key)
const labels = new Set([
  'name',
  'title',
  'description',
  'details',
  'objective',
  'instructions',
  'criteria',
  'label',
  'role',
  'successCriteria',
  'definitionOfDone',
  'input',
  'output',
  'group',
  'options',
  'unit',
])
// Walk only human-written fields. A token in a field can never change a
// reference, inject another field, or cause a second substitution pass.
export function mapWords<T extends TemplateBody>(
  body: T,
  visit: (text: string, path: string) => string,
): T {
  const copy = structuredClone(body)
  function walk(value: unknown, path: string, prop: string): unknown {
    if (typeof value === 'string' && labels.has(prop)) return visit(value, path)
    if (Array.isArray(value)) return value.map((x, i) => walk(x, path + '/' + i, prop))
    if (value && typeof value === 'object')
      for (const [key, item] of Object.entries(value))
        (value as Record<string, unknown>)[key] = walk(item, path + '/' + key, key)
    return value
  }
  return walk(copy, '', '') as T
}

export function textSlots(body: TemplateBody) {
  const slots: { path: string; text: string }[] = []
  mapWords(body, (text, path) => {
    slots.push({ path, text })
    return text
  })
  return slots
}
export function keysIn(body: TemplateBody) {
  const keys = new Set<string>()
  for (const { text } of textSlots(body)) {
    for (const match of text.matchAll(token)) {
      const name = match[1]
      if (!computed.includes(name)) keys.add(name)
    }
  }
  return [...keys]
}
export function templateBody(doc: Template) {
  return doc.kind === 'project' ? doc.plan : doc.procedure
}
export function replaceBody(doc: Template, body: TemplateBody): Template {
  if ('project' in body && doc.kind === 'project') return { ...doc, plan: body }
  if (!('project' in body) && doc.kind !== 'project')
    return {
      ...doc,
      kind: body.workflow.chains.length > 1 ? 'bundle' : 'workflow',
      procedure: body,
    }
  throw Error('wrong_kind')
}
export function inferFields(body: TemplateBody, fields: Field[] = []): Field[] {
  const keys = keysIn(body)
  const existing = new Map(fields.map((f) => [f.key, f]))
  for (const field of fields)
    if (field.targets?.length && !keys.includes(field.key)) keys.push(field.key)
  // Traverse from slots and bound sliders only. Removing the last use
  // drops its private inputs as well. Keep a partially typed formula editable.
  const derived = new Set<string>()
  for (const key of keys) {
    const formula = existing.get(key)?.formula
    if (formula === undefined) continue
    try {
      for (const ref of expression(formula).refs) {
        if (!keys.includes(ref)) keys.push(ref)
        derived.add(ref)
      }
    } catch {
      return [
        ...fields,
        ...keys
          .filter((id) => !existing.has(id))
          .map((id) => ({ key: id, label: id, type: 'number' as const })),
      ]
    }
  }
  return keys.map(
    (key) =>
      existing.get(key) ?? {
        key,
        label: key.replaceAll(/[._-]/g, ' '),
        type: derived.has(key) ? 'number' : 'text',
      },
  )
}

export function controls(body: TemplateBody) {
  const out = new Map<string, Subtask>()
  if ('project' in body) {
    for (const task of body.tasks)
      for (const part of task.subtasks ?? [])
        if (part.kind === 'slider') out.set(task.id + '.' + part.id, part)
  } else for (const part of body.subtasks) if (part.kind === 'slider') out.set(part.id, part)
  return out
}

function validValue(f: Field, v: string) {
  if (typeof v !== 'string' || v.length > 300 || !v.trim() || v.includes('{{') || v.includes('}}'))
    return false
  if (f.type === 'number') {
    if (!/^-?(?:0|[1-9]\d{0,9})(?:\.\d{1,8})?$/.test(v)) return false
    if (f.targets?.length && (!Number.isInteger(Number(v)) || Number(v) < 2 || Number(v) > 10000))
      return false
  }
  if (f.type === 'choice' && !f.options?.includes(v)) return false
  if (f.type === 'date' && !validDate(v)) return false
  return true
}
export function validProcedure(value: unknown): value is Procedure {
  if (!conforms(value, schema.properties.procedure)) return false
  const { workflow, subtasks } = value as Procedure
  return (
    !flowIssue(workflow, subtasks) &&
    !inspectFlow(workflow, subtasks).independent.length &&
    subtasks.every(
      (p) => p.value === 0 && (p.kind === 'check' ? p.steps === 1 && !p.unit : p.steps >= 2),
    )
  )
}
export function templateIssue(raw: unknown) {
  if (
    !conforms(raw, schema) ||
    new TextEncoder().encode(JSON.stringify(raw)).length > templateLimit
  )
    return 'shape'
  const doc = raw as Template
  if (doc.kind === 'project') {
    if (
      !doc.plan ||
      doc.procedure ||
      !validateProjectPlan(doc.plan).plan ||
      doc.plan.tasks.some((t) => t.status !== 'todo')
    )
      return 'plan'
  } else if (
    doc.plan ||
    !validProcedure(doc.procedure) ||
    (doc.kind === 'workflow') !== (doc.procedure.workflow.chains.length === 1)
  )
    return 'procedure'
  if (doc.appearance && doc.kind !== 'project') return 'shape'
  const body = templateBody(doc)
  if (textSlots(body).some(({ text }) => /\{\{|\}\}/.test(text.replace(token, ''))))
    return 'placeholder'
  const targets = controls(body)
  const used = new Set<string>()
  const keys = new Set(keysIn(body))
  const fields = new Set<string>()
  try {
    const graph = formulaGraph(doc.fields)
    for (const f of doc.fields) if (f.targets?.length) keys.add(f.key)
    for (const key of keys) for (const ref of graph.get(key)?.refs ?? []) keys.add(ref)
  } catch {
    return 'formula'
  }
  for (const f of doc.fields) {
    if (!validKey(f.key) || fields.has(f.key) || (!keys.has(f.key) && !f.targets?.length))
      return 'field'
    fields.add(f.key)
    if (
      f.type === 'choice'
        ? !f.options?.length || f.options.some((v) => v.includes('{{') || v.includes('}}'))
        : !!f.options
    )
      return 'choices'
    if (f.default !== undefined && !validValue(f, f.default)) return 'default'
    for (const target of f.targets ?? []) {
      if (f.type !== 'number' || used.has(target) || !targets.has(target)) return 'target'
      used.add(target)
    }
  }
  return [...keys].every((key) => fields.has(key)) ? null : 'field'
}
export function readTemplate(value: unknown): Template {
  const why = templateIssue(value)
  if (why) throw Error(why)
  return value as Template
}
export function parseTemplate(source: string) {
  return readTemplate(parseData(source, templateLimit))
}
export function projectTemplate(source: ProjectPlan, description: string): Template {
  const plan = fromTemplate(
    {
      ...source,
      schemaVersion: ['1.3', '1.4'].includes(source.schemaVersion) ? source.schemaVersion : '1.2',
    },
    source.project.name,
    source.project.startDate,
  )
  return {
    format: 'purrgress.template/1',
    name: plan.project.name.slice(0, 120),
    description,
    category: 'work',
    language: plan.project.language,
    kind: 'project',
    fields: inferFields(plan),
    plan,
  }
}
export function procedureTemplate(
  source: Procedure,
  language: Language,
  description: string,
): Template {
  const procedure = structuredClone(source)
  for (const p of procedure.subtasks) p.value = 0
  return {
    format: 'purrgress.template/1',
    name: procedure.workflow.title.slice(0, 120),
    description,
    category: 'work',
    language,
    kind: procedure.workflow.chains.length > 1 ? 'bundle' : 'workflow',
    fields: inferFields(procedure),
    procedure,
  }
}

// Values live in a separate, browser-local environment. Only definitions
// and explicitly chosen example defaults travel in a published file.
export function resolveFields(fields: Field[], env: Values = {}, run: Values = {}) {
  const values: Values = Object.create(null)
  const invalid: string[] = []
  const inputs: Values = Object.create(null)
  for (const f of fields) {
    if (f.formula !== undefined) continue
    const v = Object.hasOwn(run, f.key)
      ? run[f.key]
      : Object.hasOwn(env, f.key)
        ? env[f.key]
        : (f.default ?? '')
    values[f.key] = typeof v === 'string' ? v.trim() : ''
    if (!validValue(f, values[f.key])) invalid.push(f.key)
    else inputs[f.key] = values[f.key]
  }
  try {
    for (const [key, item] of formulaGraph(fields)) {
      const field = fields.find((f) => f.key === key)!
      let output = ''
      try {
        const result = calculate(item.tree, inputs)
        output = String(Number(result.toFixed(8)))
      } catch {
        /* An input is missing or the arithmetic is undefined. */
      }
      if (!validValue(field, output)) {
        invalid.push(key)
        values[key] = ''
      } else {
        values[key] = output
        inputs[key] = output
      }
    }
  } catch {
    for (const f of fields)
      if (f.formula !== undefined) {
        invalid.push(f.key)
        values[f.key] = ''
      }
  }
  return { values, invalid }
}

export type FillOptions = {
  start: string
  today: string
  values?: Values
  environment?: Values
  name?: string
}

// A preset may omit a date or other run-specific field. Refuse malformed
// non-empty values and leave absent keys to the template's own defaults.
export function presetValues(fields: Field[], run: Values): Values | null {
  const { values, invalid } = resolveFields(fields, {}, run)
  if (invalid.some((key) => !!values[key])) return null
  const saved = new Set(fields.filter((f) => f.formula === undefined).map((f) => f.key))
  const assigned = Object.entries(values).filter(([key, value]) => saved.has(key) && value !== '')
  return assigned.length ? Object.fromEntries(assigned) : null
}

function fill(
  doc: Template,
  options: FillOptions,
  partial: boolean,
): { body: TemplateBody; invalid: string[] } {
  readTemplate(doc)
  const { start, today } = options
  if (!validDate(start) || !validDate(today)) throw Error('date')
  const { values, invalid } = resolveFields(doc.fields, options.environment, options.values)
  if (invalid.length && !partial) throw Error('missing')
  const pending = new Set(invalid)
  values.today = today
  values.start = start
  const base = templateBody(doc)
  values.end =
    'project' in base
      ? offsetDate(
          start,
          Math.round(
            (Date.parse(base.project.endDate) - Date.parse(base.project.startDate)) / 86400000,
          ),
        )
      : start
  const body = mapWords(base, (s) =>
    s.replace(token, (match, k: string) => (pending.has(k) ? match : values[k])),
  )
  const active = controls(body)
  for (const f of doc.fields) {
    if (pending.has(f.key)) continue
    for (const id of f.targets ?? []) active.get(id)!.steps = Number(values[f.key])
  }
  if ('project' in body) {
    const plan = fromTemplate(body, options.name?.trim() || body.project.name, start)
    if (new TextEncoder().encode(JSON.stringify(plan)).length > 2 * 1024 * 1024) throw Error('size')
    return { body: plan, invalid }
  }
  if (!validProcedure(body)) throw Error('procedure')
  return { body, invalid }
}
export function instantiate(doc: Template, options: FillOptions): TemplateBody {
  return fill(doc, options, false).body
}
// Missing values stay visible as placeholders in the preview, never in a
// saved instance. Callers can only use result when the full run is valid.
export function previewTemplate(doc: Template, options: FillOptions) {
  try {
    const { body, invalid } = fill(doc, options, true)
    return { body, result: invalid.length ? null : body, issue: invalid.length ? 'missing' : '' }
  } catch (e) {
    return {
      body: templateBody(doc),
      result: null,
      issue: e instanceof Error ? e.message : 'invalid',
    }
  }
}

// Unfilled tokens are useful when authoring. The person using a template
// only needs to know which field is missing. Never alter the saved document.
export function previewForUse(doc: Template, options: FillOptions) {
  const preview = previewTemplate(doc, options)
  if (preview.result) return preview
  const labels = new Map(doc.fields.map(field => [field.key, field.label]))
  return {
    ...preview,
    body: mapWords(preview.body, text => text.replace(token, (_, key: string) => labels.get(key) || '…')),
  }
}

function nameFilter(rename: Map<string, string>) {
  const words = [...rename.keys()].sort((a, b) => b.length - a.length)
  const word = /[\p{L}\p{M}\p{N}_]/u
  const clean = (s: string) =>
    words.reduce(
      (line, w) =>
        line
          .split(/(\{\{[^{}]*\}\})/g)
          .map((part) =>
            part.startsWith('{{')
              ? part
              : part.replaceAll(w, (value, at: number) => {
                  // Don't replace “An” inside “Analysis” or the middle of another name.
                  if (word.test(part[at - 1] ?? '') || word.test(part[at + w.length] ?? ''))
                    return value
                  return rename.get(w)!
                }),
          )
          .join(''),
      s,
    )
  return clean
}

// A shared project starts with neutral person slots. Role links, conversations,
// activity and account IDs belong to the workspace, never to a template.
export function shareDraft(source: ProjectPlan, person: (index: number) => string) {
  const draft = projectTemplate(source, source.project.objective.slice(0, 640))
  if (draft.kind !== 'project') throw Error('plan')
  const people = new Map(source.people.map((p, i) => [p.id, 'person-' + (i + 1)]))
  const used = new Set(keysIn(source))
  const fields: Field[] = []
  const rename = new Map<string, string>()
  const plan = {
    ...draft.plan,
    people: source.people.map((p, i) => {
      let key = 'person' + (i + 1)
      while (used.has(key)) key += 'x'
      used.add(key)
      fields.push({ key, type: 'text', label: person(i + 1) })
      const token = '{{' + key + '}}'
      if (p.name.trim().length >= 2) rename.set(p.name.trim(), token)
      return { ...p, id: people.get(p.id)!, name: token }
    }),
    tasks: draft.plan.tasks.map((task) => ({
      ...task,
      assigneeIds: task.assigneeIds.map((id) => people.get(id)!),
    })),
  }
  const clean = nameFilter(rename)
  const neutral = mapWords(plan, clean)
  return {
    ...draft,
    name: clean(draft.name).slice(0, 120),
    description: clean(draft.description).slice(0, 640),
    plan: neutral,
    fields: inferFields(neutral, fields),
  } as Template
}

// Reset assignments to neutral slots when copying to another project.
// Only the user can opt in to keeping real member names in a local copy.
// The visible default must match the copy. Replace names in a single pass
// through role tokens so a nickname inside a placeholder never changes it.
export function copyTitle(source:ProjectPlan,member:(i:number)=>string,keepNames=false){
  if (keepNames || !source.people.length) return source.project.name
  const roles=new Map<string,string>()
  const labels=new Map<string,string>()
  source.people.forEach((p,i)=>{
    if(!p.name.trim())return
    let key='copyRole'+i
    while(source.project.name.includes(key)) key+='x'
    roles.set(p.name.trim(),'{{'+key+'}}')
    labels.set(key,member(i+1))
  })
  return nameFilter(roles)(source.project.name).replace(token,(match,k)=>labels.get(k)??match)
}

export function localCopy(source: ProjectPlan,name:string,start:string,member:(i:number)=>string,keepNames=false){
  if (keepNames||!source.people.length) return fromTemplate(source,name,start)
  const draft=shareDraft(source,member)
  if(draft.kind!=='project') throw Error('invalid_template')
  const roles=new Map(draft.plan.people.map((person,i)=>[person.name,member(i+1)]))
  const neutral=mapWords(draft.plan,s=>s.replace(token,(match)=>roles.get(match)??match))
  // A deliberately edited name wins. Otherwise don't reinsert names into the new title.
  return fromTemplate(neutral, name.trim()===source.project.name.trim()?neutral.project.name:name,start)
}
