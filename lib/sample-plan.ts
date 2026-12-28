import photoPlan from '../contracts/examples/tracking.json' with { type: 'json' }
import launchPlan from '../contracts/examples/product-hunt.json' with { type: 'json' }
import { advance, replaceTask } from './subtasks.ts'
import type { ProjectPlan } from './types.ts'

export const SAMPLE_PLAN = photoPlan as ProjectPlan
export const LAUNCH_PLAN = launchPlan as ProjectPlan

// Only the built-in permission task can change through the tour URL.
export function permissionExample(plan: ProjectPlan, approved: boolean): ProjectPlan {
  const task = plan.tasks.find((t) => t.id === 'xac-nhan')
  if (!task || !approved) return plan
  return replaceTask(plan, { ...task, status: 'done' })
}

// Only the steps of the built-in paper test can travel from the tour to the
// sample. Ignore an invalid set as a whole, and never accept project text.
export function progressExample(paper: string | null = null) {
  const target = SAMPLE_PLAN.tasks.find(
    (t) =>
      !t.dependsOn.length &&
      t.subtasks?.some((p) => p.kind === 'slider') &&
      t.subtasks.some((p) => p.kind === 'check'),
  )
  const scale = target?.subtasks?.find((p) => p.kind === 'slider')
  const checkbox = target?.subtasks?.find((p) => p.kind === 'check')
  if (!target?.subtasks || !scale || !checkbox) return null
  if (paper !== null) {
    const items = target.subtasks
    if (paper.length > items.length * 7 - 1) return null
    const values = paper.split(',', items.length + 1)
    if (
      values.length !== items.length ||
      values.some((n, i) => !/^(0|[1-9]\d{0,5})$/.test(n) || Number(n) > items[i].steps)
    )
      return null
    const task = items.reduce(
      (current, part, i) => advance(current, part.id, Number(values[i])),
      target,
    )
    return { plan: replaceTask(SAMPLE_PLAN, task), taskId: target.id }
  }
  const partial = advance(target, scale.id, Math.floor(scale.steps / 2))
  return { plan: replaceTask(SAMPLE_PLAN, advance(partial, checkbox.id, 1)), taskId: target.id }
}

// The matrix demo uses the photo-book's March 4 clock. Both versions
// share the original people, deadlines, dependencies and completion states.
export function matrixExample(): ProjectPlan {
  const scores: Record<string, number> = {
    'xac-nhan': 95, giay: 42, 'chot-anh': 92, chuthich: 41, 'mau-trang': 80,
    pdf: 89, 'in-thu': 78, duyet: 73, nhan: 32, tang: 25,
  }
  return {
    ...SAMPLE_PLAN,
    schemaVersion: '1.3',
    tasks: SAMPLE_PLAN.tasks.map((t) => ({
      ...t,
      priority: scores[t.id] ?? t.priority,
      ...(t.id === 'mau-trang' ? { urgency: 'urgent' as const } : {}),
    })),
  }
}

// The Gantt tour uses a scheduled copy of the same photo-book example.
export function scheduleExample(): ProjectPlan {
  const starts: Record<string, string> = {
    'tuyen-anh': '01',
    'xac-nhan': '03',
    giay: '02',
    'chot-anh': '06',
    chuthich: '08',
    'mau-trang': '08',
    pdf: '12',
    'in-thu': '15',
    duyet: '18',
    nhan: '22',
    tang: '27',
  }
  return {
    ...SAMPLE_PLAN,
    schemaVersion: '1.2',
    tasks: SAMPLE_PLAN.tasks.map((t) =>
      starts[t.id] && t.dueDate ? { ...t, startDate: t.dueDate.slice(0, 8) + starts[t.id] } : t,
    ),
  }
}

// The disposable photo-book demo has its own clock so its dates, deadlines
// and example activity line up in every locale. Never seed a user's import.
export function photoActivity(plan: ProjectPlan, captions = false) {
  const tasks = new Map(plan.tasks.map((task) => [task.id, task]))
  if (!tasks.has('tuyen-anh') || !tasks.has('xac-nhan') || !tasks.has('giay')) return null
  const at = (stamp: string) => Date.parse('2027-' + stamp + ':00+07:00')
  const start = Date.now()
  const events: import('./task-history.ts').TaskEvent[] = []
  function entry(
    stamp: string,
    id: string,
    kind: import('./task-history.ts').TaskEvent['kind'],
    people?: string[],
    from?: string[],
  ) {
    const task = tasks.get(id)
    if (task)
      events.unshift({
        at: at(stamp),
        id,
        kind,
        people: people ?? task.assigneeIds,
        ...(from && { from }),
      })
  }
  entry('02-25T15:40', 'tuyen-anh', 'added')
  entry('02-25T15:55', 'xac-nhan', 'added', ['an'])
  entry('02-26T09:30', 'giay', 'added')
  entry('02-26T10:25', 'chot-anh', 'added')
  entry('02-27T14:15', 'mau-trang', 'added')
  entry('02-28T16:03', 'tuyen-anh', 'started')
  entry('03-01T09:15', 'xac-nhan', 'moved', ['linh'], ['an'])
  entry('03-01T16:40', 'giay', 'dates')
  entry('03-02T09:45', 'xac-nhan', 'started')
  entry('03-02T17:20', 'tuyen-anh', 'done')
  entry('03-03T10:25', 'chot-anh', 'dates')
  entry('03-03T16:50', 'xac-nhan', 'edited')
  if (tasks.get('giay')?.status === 'in_progress') entry('03-04T08:10', 'giay', 'progress')
  const writing = captions ? tasks.get('chuthich') : undefined
  for (const [id, task] of tasks)
    if (task.status === 'done' && id !== 'tuyen-anh' && task !== writing)
      entry('03-04T08:25', id, 'done')

  // The captions lesson takes place in week two. Split the selected amount
  // across three sample mornings so a visitor can try a forecast immediately.
  const part = writing?.subtasks?.[0]
  if (writing && part?.kind === 'slider' && part.id === 'chu-thich') {
    let before = 0
    for (const [i, stamp] of ['03-08', '03-09', '03-10'].entries()) {
      const after = Math.floor((part.value * (i + 1)) / 3)
      if (after === before) continue
      events.unshift({
        at: at(stamp + 'T09:30'),
        id: writing.id,
        kind: after === part.steps && writing.status === 'done' ? 'done' : before ? 'progress' : 'started',
        people: writing.assigneeIds,
        range: { partId: part.id, before, after, steps: part.steps },
      })
      before = after
    }
  }
  const now = at(writing ? '03-10T10:00' : '03-04T10:00')
  return { events, now: () => now + (Date.now() - start) }
}
