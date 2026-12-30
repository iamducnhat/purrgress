import type { PlanTask, ProjectPlan } from './types.ts'

type Line = Pick<PlanTask, 'title' | 'status'>
export type LinkHint = {
  before: number
  after: number
  first: string
  then: string
}

// Only suggest an edge for an explicit "after" clause that uniquely names an
// earlier line. Common words, order alone and semantic similarity are not
// evidence of a dependency. No text leaves the browser.
const clean = (s: string) =>
  s
    .normalize('NFC')
    .toLowerCase()
    .trim()
    .replace(/^[“"«「『]|[»”"」』。.!?]+$/gu, '')
    .replace(/\s+/gu, ' ')
    .trim()
const cue = / (?:sau khi|after|después de|despues de|après|apres|depois de|após) /u
const uncertain =
  /(?:^| )(?:chưa|không|khỏi|đừng|trước khi|hoặc|nếu|or|never|before|unless|if|not|without|sin|sans|sem|no|ne|ou|si|não|o)(?: |$)|[?？]/u
function subject(text: string) {
  if (uncertain.test(text)) return ''
  const parts = text.split(cue)
  if (parts.length === 2 && parts[0] && parts[1]) return clean(parts[1])
  if (parts.length > 1) return ''
  const cjk =
    /^(.{2,80}?)(?:した後に|したあとに|の後に|한 후에? |した後、|后[，,]?|後[，,]?)\s*(.{2,})$/u.exec(
      text,
    )
  if (!cjk || /[不未先或別别前]|하지 않|말고/u.test(text)) return ''
  return clean(cjk[1])
}

// A quantity can be present on the source and absent in the reference. Do
// not strip numbers in the reference or compare different numeric targets.
function phrase(s: string) {
  return clean(s)
    .replace(/^(?:đã |khi đã |we |i |you )/u, '')
    .replace(/^(\S+) xong /u, '$1 ')
    .replace(
      /^(reading|sending|reviewing|testing|printing|checking|writing|making|approving|designing|finishing|recording) /u,
      (_, word: string) => word.slice(0, -3) + (/^(writ|mak|approv)ing$/.test(word) ? 'e ' : ' '),
    )
    .replace(/^(\S+) (?:the |a |an |its |our )/u, '$1 ')
}
function withoutQuantity(text: string) {
  return phrase(
    text.replace(/^(\S+) \d{1,5} (?:trang|cuộc|lần|tấm|bản|bài|pages? of|copies of) /u, '$1 '),
  )
}
export function suggestLinks(items: readonly Line[]): LinkHint[] {
  if (items.length < 2 || items.length > 2000) return []
  const titles = items.map((t) => clean(t.title))
  const lookup = new Map<string, number>()
  const unique = new Map<string, number>()
  for (const [i, text] of titles.entries()) {
    unique.set(text, unique.has(text) ? -1 : i)
    for (const key of new Set([phrase(text), withoutQuantity(text)])) {
      if (key.length >= 3) lookup.set(key, lookup.has(key) ? -1 : i)
    }
  }
  const hints: LinkHint[] = []
  for (const [i, text] of titles.entries()) {
    if (items[i].status !== 'todo' || unique.get(text) !== i || /[?？]/u.test(items[i].title))
      continue
    const clause = subject(text)
    if (!clause) continue
    const n = lookup.get(phrase(clause))
    if (n === undefined || n < 0 || n >= i || items[n].status === 'done') continue
    hints.push({ before: n, after: i, first: items[n].title, then: items[i].title })
  }
  return hints
}

// Recheck both endpoints against the actual, freshly created tasks. Imported
// structured projects and existing graphs are never edited by this helper.
export function linkList(plan: ProjectPlan, requested: readonly LinkHint[]) {
  if (!requested.length) return plan
  const tasks = plan.tasks
  if (tasks.some((t) => t.dependsOn.length)) return plan
  const chosen = new Set(requested.map((x) => JSON.stringify([x.before, x.after, x.first, x.then])))
  const links = new Map(
    suggestLinks(tasks)
      .filter((x) => chosen.has(JSON.stringify([x.before, x.after, x.first, x.then])))
      .map((x) => [x.after, tasks[x.before].id]),
  )
  if (!links.size) return plan
  return {
    ...plan,
    tasks: tasks.map((row, i) => (links.has(i) ? { ...row, dependsOn: [links.get(i)!] } : row)),
  }
}

// For an existing board, never recommend an edge that would point forward
// across periods or close a dependency cycle. A user can still pick another
// eligible task in the regular links editor.
export function suggestedPredecessor(plan: ProjectPlan, draft: PlanTask) {
  if (draft.status !== 'todo' || draft.dependsOn.length || !subject(clean(draft.title))) return
  const list = plan.tasks.filter((t) => t.id !== draft.id)
  const hint = suggestLinks([...list, draft]).find((x) => x.after === list.length)
  if (!hint) return
  const t = list[hint.before]
  const i = plan.periods.findIndex((p) => p.id === t.periodId)
  if (i < 0 || i > plan.periods.findIndex((p) => p.id === draft.periodId)) return
  const byId = new Map(list.map((t) => [t.id, t]))
  const pending = [t.id]
  const seen = new Set<string>()
  while (pending.length) {
    const id = pending.pop()!
    if (id === draft.id) return
    if (seen.has(id)) continue
    seen.add(id)
    pending.push(...(byId.get(id)?.dependsOn ?? []))
  }
  return t
}
