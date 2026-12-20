'use client'
import { useLanguage } from '@/components/Language'
import { useState, useEffect } from 'react'
import type { ProjectPlan } from '@/lib/types'
import { briefForEditing } from '@/lib/intake'
import Onboarding from './Onboarding'

export default function ProjectEditor({
  plan,
  onCancel,
  onSave,
}: {
  plan: ProjectPlan
  onCancel: () => void
  onSave: (next: ProjectPlan) => Promise<string | null>
}) {
  const tr = useLanguage()
  const [original] = useState(plan)
  const [step, setStep] = useState(0)
  const [brief, setBrief] = useState(() => briefForEditing(plan))
  useEffect(() => {
    window.scrollTo(0, 0)
    const heading = document.querySelector<HTMLElement>('main .setup-panel h1')
    if (heading) {
      heading.tabIndex = -1
      heading.focus({ preventScroll: true })
    }
  }, [step])
  return (
    <Onboarding
      brief={brief}
      setBrief={setBrief}
      step={step}
      setStep={setStep}
      onBack={onCancel}
      settings={{
        before: original,
        save: (next) =>
          original !== plan
            ? Promise.resolve(
                tr('Bảng đã đổi trong lúc bạn sửa. Hãy về bảng để xem bản mới trước khi chỉnh tiếp.'),
              )
            : onSave(next),
      }}
    />
  )
}
