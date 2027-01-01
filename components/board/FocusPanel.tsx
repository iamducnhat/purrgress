'use client'
import type { ReactNode } from 'react'
import { flushSync } from 'react-dom'
import BoardDialog from './BoardDialog'
import { SheetHeader } from './SheetHeader'

// Navigation and short examples can hand off to a real page. Pop the current
// dialog (and only its own leave guard) before asking the router to navigate.
// Do not use this hand-off for an editor with changes to discard.
export function leavePanel(close: () => void, open: () => void) {
  flushSync(close)
  open()
}

export default function FocusPanel({
  title,
  children,
  back,
  close,
  pending,
}: {
  title: string
  children: ReactNode
  pending?: boolean
  back?: () => void
  close: () => void
}) {
  return (
    <BoardDialog title={title} onClose={close} onBack={back}>
      <div className="pc-focus">
        <SheetHeader name={title} pending={pending} back={back} close={close} />
        <div className="pc-focus-body">{children}</div>
      </div>
    </BoardDialog>
  )
}
