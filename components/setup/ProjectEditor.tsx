'use client'
import { useLanguage } from '@/components/Language'
import { useState, useEffect, useRef } from 'react'
import type { ProjectPlan } from '@/lib/types'
import { briefForEditing } from '@/lib/intake'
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
  const [brief, setBrief] = useState(() => briefForEditing(plan))
  useEffect(() => {
    window.scrollTo(0, 0)
    const first = firstVisit.current
    firstVisit.current = false
    if (first) {
      const panel = document.querySelector<HTMLElement>('main .setup-panel')
      // An entry opened directly from a row already owns keyboard focus.
      if (document.querySelector('.pt-one-entry')) return
      const anchor = panel?.querySelector<HTMLElement>('[data-editor-area="' + target.area + '"]')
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
  }, [step, target])
  return (
    <Onboarding
      brief={brief}
      setBrief={setBrief}
      step={step}
      setStep={setStep}
      onBack={onCancel}
      settings={{
        fromSettings,
        target,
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
