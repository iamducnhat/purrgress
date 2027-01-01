'use client'

import { createContext, useContext, useState, type ReactNode } from 'react'
import { captionCount, shiftDay, type sampleDays } from '@/lib/practice'
import { trialReview } from '@/lib/report-trial'

const lessons = ['captions', 'paper', 'print', 'dates', 'history', 'proof', 'workload'] as const

// The book, the exercises and the sample links share only fictional choices.
// A draft or a real project never supplies these values.
function useTrial() {
  const [query] = useState(
    () => new URLSearchParams(typeof location === 'undefined' ? '' : location.search),
  )
  const [lesson, pickLesson] = useState<string>(
    () =>
      (query.get('book')==='workload' && typeof location!=='undefined' && location.hash==='#book'?'workload':undefined) ??
      lessons.find((key) => key === query.get('lesson')) ??
      (query.has('paper') ? 'paper' : 'captions'),
  )
  const [bookTab, pickBookTab] = useState<'captions' | 'dates' | 'proof' | 'workload'>(() =>
    query.get('book') === 'workload'
      ? 'workload'
      : lesson === 'dates' || lesson === 'proof'
        ? lesson
        : 'captions',
  )
  const [captions, setCaptions] = useState(() => captionCount(query.get('captions')))
  const [reviewCaptions, addReview] = useState(() => query.get('withReview') === '1')
  const [day, pickDay] = useState<(typeof sampleDays)[number]>(
    () => shiftDay(query.get('shift')) ?? '05',
  )
  const [review, setReview] = useState(() => trialReview(query))
  return {
    query,
    lesson,
    pickLesson,
    bookTab,
    pickBookTab,
    captions,
    setCaptions,
    reviewCaptions,
    addReview,
    day,
    pickDay,
    review,
    setReview,
  }
}

// Present only inside the matching, unsaved demo board. The public
// brochure and real, imported or copied projects never seed an answer.

const PracticeContext = createContext<ReturnType<typeof useTrial> | null>(null)

export function PracticeProvider({ children }: { children: ReactNode }) {
  const trial = useTrial()
  return <PracticeContext.Provider value={trial}>{children}</PracticeContext.Provider>
}

export function usePractice() {
  const value = useContext(PracticeContext)
  if (!value) throw new Error('Missing PracticeProvider')
  return value
}
