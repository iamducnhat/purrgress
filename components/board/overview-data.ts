import type { ProjectPlan, PlanTask } from '../../lib/types.ts'
import type { BoardIndex } from './board-logic.ts'
import { byAction, isLate, taskState, waitingFor } from './view.ts'

export type Charge = {
  tasks: PlanTask[]
  minutes: number
  missing: number
  finished: number
  done: number
}
export type Branch = Charge & {
  id: string
  name: string
  tint: number
  byGoal: boolean
  blocked: number
  late: number
}

export const tintFor = (index?: number) => (index === undefined ? 0 : 1 + (index % 8))
export const share = (task: PlanTask) =>
  task.effortMinutes === null ? null : task.effortMinutes / Math.max(1, task.assigneeIds.length)

// Keep the same order as the sidebar. A task belongs to each assignee, but
// its effort is counted only once. A missing estimate is never a zero.
export function branches(plan: ProjectPlan, tasks: PlanTask[], index: BoardIndex, today: string) {
  const byGoal = !plan.people.length
  const map = new Map<string, Branch>()
  function add(id: string, name: string, tint: number) {
    map.set(id, {
      id,
      name,
      tint,
      byGoal,
      tasks: [],
      done: 0,
      blocked: 0,
      late: 0,
      missing: 0,
      minutes: 0,
      finished: 0,
    })
  }
  const roots = byGoal ? plan.goals : plan.people
  roots.forEach((item, i) => add(item.id, item.name, tintFor(i)))
  for (const task of byAction(tasks, index)) {
    const ids = byGoal ? [task.goalId] : task.assigneeIds.length ? task.assigneeIds : ['']
    if (!ids[0] && !map.has('')) add('', '', 0)
    const value = share(task)
    const state = taskState(task, index)
    for (const id of ids) {
      const branch = map.get(id)!
      branch.tasks.push(task)
      if (state === 'blocked') branch.blocked++
      if (isLate(task, today)) branch.late++
      if (value === null) branch.missing++
      else branch.minutes += value
      if (state === 'done') {
        branch.done++
        if (value !== null) branch.finished += value
      }
    }
  }
  return [...map.values()]
}

// A blocker can be outside the chosen period. Follow it back to an actionable
// task, without treating the blocked job itself as the next thing to do.
export function nextActions(
  tasks: PlanTask[],
  index: BoardIndex,
  today: string,
  person: string | null,
) {
  const pending = byAction(tasks, index).filter((t) => t.status !== 'done')
  const ready = pending.filter((t) => !waitingFor(t, index).length)
  const mine = person ? ready.filter((t) => t.assigneeIds.includes(person)) : []
  const list = mine.length ? mine : ready
  if (list.length) return list.find((t) => isLate(t, today)) ?? list[0]
  let dependency = pending[0]
  for (let i = 0; dependency && i < index.byId.size; i++) {
    const first = waitingFor(dependency, index)[0]
    if (!first) return dependency
    dependency = index.byId.get(first)!
  }
  return undefined
}
