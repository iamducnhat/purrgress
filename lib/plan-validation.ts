import type { PlanIssue, ProjectPlan, ValidationResult } from './types'

import branching from '../contracts/project-plan.v1.4.schema.json' with { type: 'json' }
import { flowErrors, flowIssue, invalidControl } from './workflow.ts'
import scored from '../contracts/project-plan.v1.3.schema.json' with { type: 'json' }
import procedures from '../contracts/project-plan.v1.2.schema.json' with { type: 'json' }
import extended from '../contracts/project-plan.v1.1.schema.json' with { type: 'json' }
import { rollup } from './subtasks.ts'
import schema from '../contracts/project-plan.v1.schema.json' with { type: 'json' }
// IANA 2025b. The portable validator uses this same allowlist on every OS.
import timezones from './timezones.v1.json' with { type: 'json' }

type Rule = {
  type?: 'string' | 'integer' | 'object' | 'array' | 'null'
  const?: unknown
  enum?: unknown[]
  anyOf?: Rule[]
  properties?: Record<string, Rule>
  required?: string[]
  additionalProperties?: boolean
  items?: Rule
  minItems?: number
  maxItems?: number
  uniqueItems?: boolean
  minLength?: number
  maxLength?: number
  pattern?: string
  format?: string
  minimum?: number
  maximum?: number
}

const rules = schema as Rule
const zones = new Set(timezones)
const maxBytes = 2 * 1024 * 1024
const maxDepth = 32
const own = (obj: object, key: string) => Object.prototype.hasOwnProperty.call(obj, key)
const record = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)
const ptr = (path: (string | number)[]) =>
  path.map((p) => '/' + String(p).replaceAll('~', '~0').replaceAll('/', '~1')).join('')
const blank =
  /^[\u0009-\u000d\u001c-\u0020\u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]*$/u

function add(
  issues: PlanIssue[],
  code: string,
  path: (string | number)[],
  message: string,
  severity: PlanIssue['severity'] = 'error',
) {
  issues.push({ code, path: ptr(path), message, severity })
}

class InvalidInput extends Error {
  readonly issue: PlanIssue
  constructor(issue: PlanIssue) {
    super(issue.message)
    this.issue = issue
  }
}

function fail(code: string, path: (string | number)[], message: string): never {
  throw new InvalidInput({ code, path: ptr(path), message, severity: 'error' })
}

function checkText(text: string, path: (string | number)[], key = false) {
  for (const char of text) {
    const cp = char.codePointAt(0)!
    if (cp === 0 || (cp >= 0xd800 && cp <= 0xdfff))
      fail('invalid_unicode', path, 'Văn bản chứa NUL hoặc Unicode không hợp lệ.')
  }
  if (!key && blank.test(text))
    fail('blank_string', path, 'Trường văn bản bắt buộc không được chỉ chứa khoảng trắng.')
}

// Check depth and text before schema validation. Also handles direct calls with
// non-JSON or circular values without recursing indefinitely.
function inspectValue(
  value: unknown,
  path: (string | number)[],
  depth: number,
  ancestors: Set<object>,
) {
  if (typeof value === 'string') {
    checkText(value, path)
    return
  }
  if (
    value === null ||
    typeof value === 'boolean' ||
    (typeof value === 'number' && Number.isFinite(value))
  )
    return
  if (typeof value !== 'object') fail('invalid_json', path, 'Giá trị không thuộc JSON.')
  if (depth >= maxDepth) fail('nesting_limit', [], 'JSON lồng quá 32 cấp.')
  if (ancestors.has(value)) fail('invalid_json', path, 'Dữ liệu có tham chiếu vòng.')
  const proto = Object.getPrototypeOf(value)
  if (!Array.isArray(value) && proto !== Object.prototype && proto !== null)
    fail('invalid_json', path, 'Giá trị không thuộc JSON.')
  ancestors.add(value)
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++)
      inspectValue(value[i], [...path, i], depth + 1, ancestors)
  } else {
    for (const key of Object.keys(value)) {
      checkText(key, path, true)
      inspectValue((value as Record<string, unknown>)[key], [...path, key], depth + 1, ancestors)
    }
  }
  ancestors.delete(value)
}

export function validDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false
  const [y, m, d] = s.split('-').map(Number)
  if (y < 1 || m < 1 || m > 12 || d < 1) return false
  const leap = y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0)
  return d <= [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1]
}

function ordinal(s: string): number {
  const [y, m, d] = s.split('-').map(Number)
  const previous = y - 1
  const leap = y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0)
  return (
    365 * previous +
    Math.floor(previous / 4) -
    Math.floor(previous / 100) +
    Math.floor(previous / 400) +
    [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334][m - 1] +
    (leap && m > 2 ? 1 : 0) +
    d
  )
}

function checkRule(value: unknown, rule: Rule, path: (string | number)[], issues: PlanIssue[]) {
  if (rule.anyOf) {
    if (
      !rule.anyOf.some((branch) => {
        const branchIssues: PlanIssue[] = []
        checkRule(value, branch, path, branchIssues)
        return branchIssues.length === 0
      })
    )
      add(issues, 'schema_anyOf', path, 'Giá trị không đúng kiểu hoặc định dạng cho phép.')
    return
  }
  if (rule.const !== undefined && value !== rule.const)
    add(issues, 'schema_const', path, 'Phiên bản không được hỗ trợ.')
  if (rule.enum && !rule.enum.includes(value))
    add(issues, 'schema_enum', path, 'Giá trị không thuộc danh sách cho phép.')
  const matches =
    !rule.type ||
    (rule.type === 'null'
      ? value === null
      : rule.type === 'array'
        ? Array.isArray(value)
        : rule.type === 'object'
          ? record(value)
          : rule.type === 'integer'
            ? typeof value === 'number' && Number.isInteger(value)
            : typeof value === rule.type)
  if (!matches) {
    add(issues, 'schema_type', path, 'Giá trị không đúng kiểu.')
    return
  }
  if (typeof value === 'string') {
    const length = Array.from(value).length
    if (rule.minLength !== undefined && length < rule.minLength)
      add(issues, 'schema_minLength', path, 'Văn bản quá ngắn.')
    if (rule.maxLength !== undefined && length > rule.maxLength)
      add(issues, 'schema_maxLength', path, 'Văn bản quá dài.')
    if (rule.pattern && !new RegExp(rule.pattern, 'u').test(value))
      add(issues, 'schema_pattern', path, 'Văn bản không đúng định dạng.')
    if (rule.format === 'date' && !validDate(value))
      add(issues, 'schema_format', path, 'Ngày không hợp lệ. Dùng YYYY-MM-DD.')
  }
  if (typeof value === 'number') {
    if (rule.minimum !== undefined && value < rule.minimum)
      add(issues, 'schema_minimum', path, 'Giá trị quá nhỏ.')
    if (rule.maximum !== undefined && value > rule.maximum)
      add(issues, 'schema_maximum', path, 'Giá trị quá lớn.')
  }
  if (Array.isArray(value)) {
    if (rule.minItems !== undefined && value.length < rule.minItems)
      add(issues, 'schema_minItems', path, 'Danh sách có quá ít phần tử.')
    if (rule.maxItems !== undefined && value.length > rule.maxItems) {
      add(issues, 'schema_maxItems', path, 'Danh sách vượt giới hạn.')
      return
    }
    // V1 uniqueItems applies only to arrays of ID strings.
    if (rule.uniqueItems && new Set(value).size !== value.length)
      add(issues, 'schema_uniqueItems', path, 'Danh sách có phần tử trùng.')
    if (rule.items) value.forEach((item, i) => checkRule(item, rule.items!, [...path, i], issues))
  }
  if (record(value) && rule.properties) {
    for (const key of rule.required ?? [])
      if (!own(value, key)) add(issues, 'schema_required', [...path, key], 'Thiếu trường bắt buộc.')
    for (const key of Object.keys(value)) {
      if (!own(rule.properties, key)) {
        if (rule.additionalProperties === false)
          add(issues, 'schema_extra', [...path, key], 'Trường không thuộc phiên bản này.')
      } else checkRule(value[key], rule.properties[key], [...path, key], issues)
    }
  }
}

function semantics(plan: ProjectPlan, issues: PlanIssue[]) {
  for (const collection of ['periods', 'people', 'goals', 'milestones', 'tasks'] as const) {
    const ids = new Set<string>()
    plan[collection].forEach((item, i) => {
      if (!/^[a-z][a-z0-9_-]{0,63}$/.test(item.id) || /[^a-z0-9_-]/.test(item.id))
        add(issues, 'invalid_id', [collection, i, 'id'], 'ID không hợp lệ.')
      if (ids.has(item.id))
        add(issues, 'duplicate_id', [collection, i, 'id'], 'ID bị lặp trong danh sách.')
      ids.add(item.id)
    })
  }
  if (issues.length) return
  const project = plan.project
  if (!zones.has(project.timeZone))
    add(issues, 'invalid_timezone', ['project', 'timeZone'], 'Cần múi giờ IANA hợp lệ.')
  if (project.startDate > project.endDate)
    add(issues, 'date_order', ['project', 'endDate'], 'Ngày kết thúc phải từ ngày bắt đầu trở đi.')
  const periods = new Map(plan.periods.map((p, i) => [p.id, i]))
  const people = new Set(plan.people.map((p) => p.id))
  const goals = new Set(plan.goals.map((g) => g.id))
  const tasks = new Map(plan.tasks.map((t, i) => [t.id, i]))
  let previousEnd: string | undefined
  plan.periods.forEach((p, i) => {
    if (p.startDate > p.endDate)
      add(
        issues,
        'date_order',
        ['periods', i, 'endDate'],
        'Ngày kết thúc phải từ ngày bắt đầu trở đi.',
      )
    if (p.startDate < project.startDate || p.endDate > project.endDate)
      add(issues, 'outside_project', ['periods', i], 'Khoảng thời gian phải nằm trong dự án.')
    if (previousEnd) {
      if (p.startDate <= previousEnd)
        add(
          issues,
          'period_overlap',
          ['periods', i, 'startDate'],
          'Các kỳ phải được sắp theo ngày và không chồng lấn.',
        )
      else if (ordinal(p.startDate) - ordinal(previousEnd) > 1)
        add(
          issues,
          'period_gap',
          ['periods', i, 'startDate'],
          'Có khoảng trống giữa hai kỳ. Hãy kiểm tra khi xem trước.',
          'warning',
        )
    }
    previousEnd = p.endDate
  })
  if (plan.tasks.reduce((n, t) => n + t.dependsOn.length, 0) > 10000)
    add(issues, 'edge_limit', ['tasks'], 'Tổng số quan hệ phụ thuộc vượt quá 10.000.')
  const graph = new Map<string, { id: string; path: (string | number)[] }[]>()
  plan.tasks.forEach((t, i) => {
    const path: (string | number)[] = ['tasks', i]
    if (t.subtasks) {
      const ids = new Set<string>()
      t.subtasks.forEach((part, n) => {
        const p = [...path, 'subtasks', n]
        if (ids.has(part.id)) add(issues, 'duplicate_id', [...p, 'id'], 'ID việc con bị trùng.')
        ids.add(part.id)
        if (invalidControl(part))
          add(issues,'workflow_choice',p,flowErrors.workflow_choice)
        if ((part.kind === 'check') !== (part.steps === 1))
          add(
            issues,
            'invalid_steps',
            [...p, 'steps'],
            'Ô tích có một bước. Thanh trượt cần ít nhất hai nấc.',
          )
        if (part.kind === 'check' && part.unit)
          add(issues, 'invalid_unit', [...p, 'unit'], 'Chỉ thanh trượt mới có đơn vị.')
        if (part.value > part.steps)
          add(issues, 'invalid_value', [...p, 'value'], 'Tiến độ vượt quá số nấc.')
      })
      if (t.status !== rollup(t.subtasks, t.workflow))
        add(
          issues,
          'subtask_status',
          [...path, 'status'],
          'Trạng thái phải là ' + rollup(t.subtasks, t.workflow) + ' theo tiến độ việc con.',
        )
    }
    if (t.workflow) {
      const reason = flowIssue(t.workflow, t.subtasks ?? [])
      if (reason) add(issues, reason, [...path, 'workflow'], flowErrors[reason])
    }
    if (
      t.startDate &&
      (t.startDate < project.startDate ||
        t.startDate > (t.dueDate ?? project.endDate) ||
        t.startDate > project.endDate)
    )
      add(
        issues,
        'invalid_task_start',
        [...path, 'startDate'],
        'Ngày bắt đầu phải nằm trong dự án và không muộn hơn hạn giao.',
      )
    if (!periods.has(t.periodId))
      add(issues, 'unknown_period', [...path, 'periodId'], 'Không tìm thấy kỳ.')
    if (!goals.has(t.goalId))
      add(issues, 'unknown_goal', [...path, 'goalId'], 'Không tìm thấy mục tiêu.')
    t.assigneeIds.forEach((id, n) => {
      if (!people.has(id))
        add(
          issues,
          'unknown_person',
          [...path, 'assigneeIds', n],
          'Không tìm thấy người phụ trách.',
        )
    })
    if (t.repeat && !t.dueDate)
      add(issues, 'repeat_date', [...path, 'dueDate'], 'Đặt hạn cho việc lặp lại.')
    if (t.dueDate !== null && (t.dueDate < project.startDate || t.dueDate > project.endDate))
      add(issues, 'outside_project', [...path, 'dueDate'], 'Hạn phải nằm trong dự án.')
    const edges: { id: string; path: (string | number)[] }[] = []
    graph.set(t.id, edges)
    t.dependsOn.forEach((id, n) => {
      const dp = [...path, 'dependsOn', n]
      if (id === t.id) {
        add(issues, 'self_dependency', dp, 'Công việc không thể phụ thuộc chính nó.')
        return
      }
      const index = tasks.get(id)
      if (index === undefined) {
        add(issues, 'unknown_task', dp, 'Không tìm thấy công việc phụ thuộc.')
        return
      }
      const other = plan.tasks[index]
      edges.push({ id, path: dp })
      const currentPeriod = periods.get(t.periodId),
        otherPeriod = periods.get(other.periodId)
      if (currentPeriod !== undefined && otherPeriod !== undefined && otherPeriod > currentPeriod)
        add(issues, 'future_dependency', dp, 'Công việc không thể phụ thuộc vào kỳ sau.')
      if (t.status !== 'todo' && other.status !== 'done')
        add(
          issues,
          'dependency_incomplete',
          dp,
          'Công việc phụ thuộc phải hoàn thành trước khi bắt đầu hoặc hoàn thành.',
        )
    })
  })
  // Iterative traversal supports long dependency chains without stack overflow.
  const color = new Map<string, number>()
  for (const node of graph.keys()) {
    if (color.has(node)) continue
    color.set(node, 1)
    const stack = [{ id: node, next: 0 }]
    while (stack.length) {
      const top = stack[stack.length - 1],
        edges = graph.get(top.id)!
      if (top.next >= edges.length) {
        color.set(top.id, 2)
        stack.pop()
        continue
      }
      const edge = edges[top.next++]
      if (color.get(edge.id) === 1)
        add(issues, 'dependency_cycle', edge.path, 'Quan hệ phụ thuộc tạo thành chu trình.')
      else if (!color.has(edge.id)) {
        color.set(edge.id, 1)
        stack.push({ id: edge.id, next: 0 })
      }
    }
  }
  plan.milestones.forEach((m, i) => {
    const path: (string | number)[] = ['milestones', i]
    if (!periods.has(m.periodId))
      add(issues, 'unknown_period', [...path, 'periodId'], 'Không tìm thấy kỳ.')
    if (m.dueDate !== null && (m.dueDate < project.startDate || m.dueDate > project.endDate))
      add(issues, 'outside_project', [...path, 'dueDate'], 'Hạn phải nằm trong dự án.')
    m.taskIds.forEach((id, n) => {
      const index = tasks.get(id),
        currentPeriod = periods.get(m.periodId)
      if (index === undefined)
        add(issues, 'unknown_task', [...path, 'taskIds', n], 'Không tìm thấy công việc của mốc.')
      else {
        const taskPeriod = periods.get(plan.tasks[index].periodId)
        if (currentPeriod !== undefined && taskPeriod !== undefined && taskPeriod > currentPeriod)
          add(
            issues,
            'future_milestone_task',
            [...path, 'taskIds', n],
            'Mốc không thể dựa vào công việc của kỳ sau.',
          )
      }
    })
  })
}

function failure(error: unknown): ValidationResult {
  const issue: PlanIssue =
    error instanceof InvalidInput
      ? error.issue
      : { code: 'invalid_json', path: '', message: 'Dữ liệu JSON không hợp lệ.', severity: 'error' }
  return { plan: null, issues: [issue] }
}

export function validateProjectPlan(value: unknown): ValidationResult {
  try {
    inspectValue(value, [], 0, new Set())
    const issues: PlanIssue[] = []
    checkRule(
      value,
      record(value) && value.schemaVersion === '1.4' ? (branching as Rule) :
      record(value) && value.schemaVersion === '1.3'
        ? (scored as Rule)
        : record(value) && value.schemaVersion === '1.2'
          ? (procedures as Rule)
          : record(value) && value.schemaVersion === '1.1'
            ? (extended as Rule)
            : rules,
      [],
      issues,
    )
    if (issues.length) return { plan: null, issues }
    const plan = value as ProjectPlan
    semantics(plan, issues)
    return { plan: issues.some((i) => i.severity === 'error') ? null : plan, issues }
  } catch (error) {
    return failure(error)
  }
}

// JSON.parse validates the grammar. This reader then walks the same valid
// source to detect duplicate keys, including keys written with escape sequences.
type Mark = (path: string, start: number, end: number, key: boolean) => void
function inspectSource(source: string, mark?: Mark) {
  let i = 0,
    depth = 0,
    quoted = false,
    escaped = false
  for (const char of source) {
    if (quoted) {
      if (escaped) escaped = false
      else if (char === '\\') escaped = true
      else if (char === '"') quoted = false
    } else if (char === '"') quoted = true
    else if (char === '[' || char === '{') {
      if (++depth > maxDepth) fail('nesting_limit', [], 'JSON lồng quá 32 cấp.')
    } else if (char === ']' || char === '}') depth--
  }
  JSON.parse(source)
  const whitespace = () => {
    while (i < source.length && /[ \t\r\n]/.test(source[i])) i++
  }
  const string = (): string => {
    const start = i++
    while (i < source.length) {
      if (source[i] === '\\') i += 2
      else if (source[i++] === '"') return JSON.parse(source.slice(start, i)) as string
    }
    return fail('invalid_json', [], 'JSON không hợp lệ.')
  }
  const walk = (path: (string | number)[]) => {
    whitespace()
    const from = i
    if (source[i] === '{') {
      i++
      whitespace()
      const keys = new Set<string>()
      while (source[i] !== '}') {
        const keyStart = i
        const key = string()
        mark?.(ptr([...path, key]), keyStart, i, true)
        checkText(key, path, true)
        if (keys.has(key)) fail('duplicate_key', [...path, key], 'Khóa JSON bị lặp.')
        keys.add(key)
        whitespace()
        i++
        walk([...path, key])
        whitespace()
        if (source[i] === ',') {
          i++
          whitespace()
        } else break
      }
      i++
    } else if (source[i] === '[') {
      i++
      whitespace()
      let n = 0
      while (source[i] !== ']') {
        walk([...path, n++])
        whitespace()
        if (source[i] === ',') {
          i++
          whitespace()
        } else break
      }
      i++
    } else if (source[i] === '"') {
      const content = string()
      mark?.(ptr(path), from, i, false)
      checkText(content, path)
      return
    } else while (i < source.length && !/[\s,}\]]/.test(source[i])) i++
    mark?.(ptr(path), from, i, false)
  }
  walk([])
}

// Shared by the project, template and change-set readers. A proposal must
// pass the same depth, character, UTF-8 and duplicate-key checks as an import.
export function parseData(source: string, limit = maxBytes): unknown {
  if (
    typeof source !== 'string' ||
    source.length > limit ||
    new TextEncoder().encode(source).length > limit
  )
    throw Error('size_limit')
  inspectSource(source)
  const data: unknown = JSON.parse(source)
  inspectValue(data, [], 0, new Set())
  return data
}
export function conforms(value: unknown, contract: unknown) {
  try {
    inspectValue(value, [], 0, new Set())
    const issues: PlanIssue[] = []
    checkRule(value, contract as Rule, [], issues)
    return issues.length === 0
  } catch {
    return false
  }
}

export function parseProjectPlanJson(source: string): ValidationResult {
  try {
    if (typeof source !== 'string') fail('invalid_json', [], 'Nội dung không phải JSON hợp lệ.')
    if (new TextEncoder().encode(source).length > maxBytes)
      fail('size_limit', [], 'Tệp vượt quá 2 MiB.')
    inspectSource(source)
    return validateProjectPlan(JSON.parse(source) as unknown)
  } catch (error) {
    return failure(error)
  }
}

// Called only when a person clicks a reported error. Use the same structural
// walk as duplicate detection, so escaped keys and nested arrays stay exact.
export function sourceRange(source: string, issue: PlanIssue) {
  if (!source || source.length > maxBytes || issue.code === 'file' || issue.code === 'size_limit')
    return null
  let from = -1,
    to = -1,
    closest = -1
  const target = issue.path
  try {
    inspectSource(source, (path, start, end, key) => {
      if (path === target && (issue.code === 'duplicate_key') === key) {
        from = start
        to = end
        closest = path.length
      } else if (!key && target.startsWith(path + '/') && path.length > closest) {
        closest = path.length
        from = start
        to = start + 1
      }
    })
  } catch (error) {
    if (error instanceof SyntaxError) {
      const where = /position (\d+)/iu.exec(error.message)
      const line = /line (\d+) column (\d+)/iu.exec(error.message)
      if (where) from = Number(where[1])
      else if (line)
        from =
          source
            .split('\n', Number(line[1]))
            .slice(0, -1)
            .reduce((at, s) => at + s.length + 1, 0) +
          Number(line[2]) -
          1
      else if (/end of|eof/iu.test(error.message)) from = source.length
      else {
        const token = /unexpected token '(.)'/iu.exec(error.message)?.[1]
        if (token && source.indexOf(token) === source.lastIndexOf(token))
          from = source.indexOf(token)
      }
      to = from + 1
    }
  }
  if (from < 0 || from > source.length) return null
  return { from, to: Math.min(source.length, to), line: source.slice(0, from).split('\n').length }
}

// Explicit recovery option for copied chat answers. Never combine blocks or
// change the validator to accept surrounding prose.
export function fromAnswer(source: string) {
  if (source.length > maxBytes) return null
  const fences = Array.from(source.matchAll(/^[ \t]*\x60\x60\x60([^\r\n]*)\r?$/gm))
  if (fences.length !== 2 || !/^(?:json)?$/i.test(fences[0][1].trim()) || fences[1][1].trim())
    return null
  const json = source.slice(fences[0].index + fences[0][0].length, fences[1].index).trim()
  return json.startsWith('{') && json.endsWith('}') ? json : null
}
