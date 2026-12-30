'use client'
import { useLanguage } from '@/components/Language'
import { useState, useEffect, useRef } from 'react'
import type { ProjectPlan } from '@/lib/types'
import { briefForEditing, blankMember, blankMilestone } from '@/lib/intake'
import Onboarding from './Onboarding'

const section = {
  overview: 0,
  criteria: 0,
  schedule: 1,
  team: 2,
  newMember: 2,
  goals: 2,
  milestones: 3,
  newMilestone: 3,
} as const
export type ProjectTarget = { area: keyof typeof section; id?: string }
export type EditProject = (area: ProjectTarget['area'], id?: string) => void

export default function ProjectEditor({
  target,
  fromSettings,
  plan,
  onCancel,
  onSave,
}: {
  plan: ProjectPlan
  target: ProjectTarget
  fromSettings: boolean
  onCancel: () => void
  onSave: (next: ProjectPlan) => Promise<string | null>
}) {
  const tr = useLanguage()
  const [original] = useState(plan)
  const [step, setStep] = useState<number>(section[target.area])
  const firstVisit = useRef(true)
  const [initial] = useState(() => {
    const draft = briefForEditing(plan)
    if (target.area === 'newMember' && draft.people.length < 200) {
      const person = blankMember()
      return { draft: { ...draft, people: [...draft.people, person] }, focusId: person.id }
    }
    if (target.area === 'newMilestone' && draft.milestones.length < 500) {
      const period = plan.periods.find((p) => p.id === target.id) ?? plan.periods.at(-1)
      const milestone = blankMilestone(period?.id ?? '')
      return {
        draft: { ...draft, milestones: [...draft.milestones, milestone] },
        focusId: milestone.id,
      }
    }
    return { draft, focusId: target.id }
  })
  const [brief, setBrief] = useState(initial.draft)
  useEffect(() => {
    window.scrollTo(0, 0)
    const first = firstVisit.current
    firstVisit.current = false
    if (first) {
      const panel = document.querySelector<HTMLElement>('main .setup-panel')
      const anchor = initial.focusId
        ? [...(panel?.querySelectorAll<HTMLElement>('[data-editor-id]') ?? [])].find(
            (node) => node.dataset.editorId === initial.focusId,
          )
        : panel?.querySelector<HTMLElement>('[data-editor-area="' + target.area + '"]')
      const focus = anchor?.querySelector<HTMLElement>('input, textarea') ?? anchor
      if (focus) {
        focus.focus({ preventScroll: true })
        focus.scrollIntoView({ block: 'center' })
        return
      }
    }
    const heading = document.querySelector<HTMLElement>('main .setup-panel h1')
    if (heading) {
      heading.tabIndex = -1
      heading.focus({ preventScroll: true })
    }
  }, [step, target, initial])
  return (
    <Onboarding
      brief={brief}
      setBrief={setBrief}
      step={step}
      setStep={setStep}
      onBack={onCancel}
      settings={{
        fromSettings,
        before: original,
        save: (next) =>
          original !== plan
            ? Promise.resolve(
                tr(
                  'Bảng đã đổi trong lúc bạn sửa. Hãy về bảng để xem bản mới trước khi chỉnh tiếp.',
                ),
              )
            : onSave(next),
      }}
    />
  )
}
