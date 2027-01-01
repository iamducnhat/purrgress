import type { Translator } from './i18n.ts'
import type { ProjectPlan } from './types'
import { quickPlan } from './quick-plan.ts'
import { counter } from './task-presets.ts'
import { advance, replaceTask } from './subtasks.ts'
import { scheduleExample } from './sample-plan.ts'
import { examplePlan } from './example-language.ts'
import { captionExample, sampleDays } from './practice.ts'

// A frame contains only choices in the bundled examples. No ID, uploaded
// file, participant, receipt, customer goal or account enters the player.
export type TrialFrame =
  | { scene: 'write'; count: number; review: boolean }
  | { scene: 'move'; day: (typeof sampleDays)[number] }
  | { scene: 'print'; paid: number }
  | { scene: 'read'; count: number }
export type Scene = TrialFrame['scene']
// Session only. Never serialize playback position or UI choices into a project.
export type FilmMark = {
  seconds: number
  hand?: TrialFrame
  scene?: Scene
  chosen: Map<Scene, { choice: TrialFrame; at: number }>
}
export type TrialBoard = {
  film?: FilmMark
  plan: ProjectPlan
  task?: string
  view?: 'gantt' | 'workload'
  shift?: (typeof sampleDays)[number]
}
export function quoteSize(paid: number) {
  if (!deposits.some((value) => value === paid)) throw Error('invalid_sample')
  return paid > 10 ? 25 : 10
}
export const runTime = 8
export const screening = ['write', 'move', 'print'] as const
// The photo book in the sample plan and the decision about its print run
// must quote the same order size, including after a visitor opens the board.
export const printRun = 50
export const deposits = [0, 9, 24] as const

// Seeking is pure. The screen, the animated preview and the board all use
// this same snapshot. Nothing is committed by the playback clock.
export function trialFrame(scene: Scene, at: number): TrialFrame {
  const t = Math.max(0, Math.min(runTime, at))
  const interpolate = (a: number, b: number, start: number, end: number) => {
    const k = Math.min(1, Math.max(0, (t - start) / (end - start)))
    return Math.round(a + (b - a) * k * k * (3 - 2 * k))
  }
  switch (scene) {
    case 'write':
      return { scene, count: interpolate(3, 7, 1.25, 3.6), review: t >= 4.8 }
    case 'read':
      return { scene, count: interpolate(7, 20, 1.7, 5.6) }
    case 'move':
      return { scene, day: t < 1.9 ? '05' : t < 4.6 ? '08' : '09' }
    case 'print':
      return { scene, paid: t < 2 ? 0 : t < 4.6 ? 9 : 24 }
  }
}

export function classroom(tr: Translator, count: number) {
  const parsed = quickPlan(
    tr.language,
    tr('Báo cáo tài chính'),
    ['[x] ' + tr('Chọn công ty'), tr('Đọc báo cáo'), tr('Làm slide')].join('\n'),
  )
  if (!('plan' in parsed)) throw Error('invalid_sample')
  const { plan } = parsed
  const [choose, read, slides] = plan.tasks
  plan.people = [
    { id: 'reader', name: tr('Bạn'), role: read.title, capacityMinutesPerWeek: null },
    { id: 'an', name: 'An', role: slides.title, capacityMinutesPerWeek: null },
  ]
  choose.assigneeIds = ['reader', 'an']
  read.assigneeIds = ['reader']
  slides.assigneeIds = ['an']
  const measure = counter(read.title, { steps: 20, unit: tr('trang') }, 'pages')
  const updated = replaceTask(
    plan,
    advance({ ...read, subtasks: [measure], dependsOn: [plan.tasks[0].id] }, measure.id, count),
  )
  return replaceTask(updated, { ...slides, dependsOn: [read.id] })
}

// Only an explicit press opens an editable, disposable board. A sample
// does not generate an agent code, a peer review or a commercial receipt.
export function trialBoard(tr: Translator, frame: TrialFrame): TrialBoard {
  switch (frame.scene) {
    case 'write': {
      const { plan, task } = captionExample(tr, frame.count, frame.review)
      return { plan, task: task.id }
    }
    case 'read': {
      const plan = classroom(tr, frame.count)
      return { plan, task: plan.tasks[frame.count === 20 ? 2 : 1].id }
    }
    case 'move':
      return { plan: examplePlan(scheduleExample(), tr.language), view: 'gantt', shift: frame.day }
    case 'print': {
      const shorter = quoteSize(frame.paid)
      const parsed = quickPlan(
        tr.language,
        tr('{0} người đã đặt cọc', frame.paid),
        [
          tr('Hỏi giá in {0} cuốn và {1} cuốn', shorter, printRun),
          tr('In {0} hay {1} cuốn?', shorter, printRun),
        ].join('\n'),
      )
      if (!('plan' in parsed)) throw Error('invalid_sample')
      const { plan } = parsed
      const [quote, order] = plan.tasks
      quote.description = tr('Hỏi nhà in tổng giá từng lô, kể cả phí đóng gáy và giao hàng.')
      quote.definitionOfDone = tr('Hai báo giá và ngày giao sách')
      order.dependsOn = [quote.id]
      return { plan, task: quote.id }
    }
  }
}
