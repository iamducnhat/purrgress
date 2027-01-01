'use client'

import { useState, useRef, useLayoutEffect, type ReactNode } from 'react'
import { ChevronRight, Plus, Trash2 } from 'lucide-react'
import { PageTurn } from '../board/PageTurn'
import { readingPages, atAnchor } from '@/lib/reading-pages'
import { usePhoneBoard } from '../board/usePhoneBoard'
import { useLanguage } from '../Language'
import { DiscardChanges } from '../board/BoardDialog'
import FocusPanel from '../board/FocusPanel'

// Setup can include hundreds of members, goals, periods or milestones. Each
// row edits one draft in isolation. For deep links from the board, opening
// a blank form must not insert an empty record into the parent draft.
type Session<T> = { item: T; original: T; isNew: boolean }
type Entries<T extends { id: string }> = {
  items: T[]
  label: (i: number) => string
  name: (item: T) => string
  detail?: (item: T, i: number) => ReactNode
  leading?: (item: T, i: number) => ReactNode
  add?: { label: string; create: () => T; limit: number }
  remove: string
  required?: boolean
  initial?: 'new' | { id: string }
  set: (items: T[]) => void
  children: (item: T, update: (fields: Partial<T>) => void) => ReactNode
}

export default function EntryList<T extends { id: string }>({
  items,
  label,
  name,
  detail,
  leading,
  remove,
  add,
  initial,
  required = false,
  set,
  children,
}: Entries<T>) {
  const t = useLanguage()
  const phone = usePhoneBoard()
  const [anchor, move] = useState(0)
  const pages = readingPages(items, phone ? 3 : 5, () => 1)
  const page = atAnchor(pages, Math.min(items.length - 1, anchor))
  const list = useRef<HTMLDivElement>(null)
  const lastLength = useRef(items.length)
  const pending = useRef<string | 'add' | null>(null)
  const [session, edit] = useState<Session<T> | null>(() => {
    if (!initial) return null
    const original =
      initial === 'new'
        ? add && items.length < add.limit
          ? add.create()
          : null
        : items.find((item) => item.id === initial.id)
    return original ? { item: original, original, isNew: initial === 'new' } : null
  })
  const [discard, ask] = useState(false)
  const index = session ? items.findIndex((item) => item.id === session.item.id) : -1
  function finish(next?: T[], key?: string) {
    pending.current = key ?? (session?.isNew ? 'add' : (session?.item.id ?? null))
    const at = (next ?? items).findIndex((item) => item.id === pending.current)
    if (at >= 0) move(at)
    if (next) set(next)
    ask(false)
    edit(null)
  }
  useLayoutEffect(() => {
    if (items.length > lastLength.current && !pending.current) {
      // Splitting the final period also creates a row, outside the editor.
      move(items.length - 1)
      pending.current = items.at(-1)?.id ?? null
    }
    lastLength.current = items.length
    const key = pending.current
    if (!key || session) return
    const button = [...(list.current?.querySelectorAll<HTMLButtonElement>('button') ?? [])].find(
      (b) => b.dataset.editorId === key,
    )
    if (button && !button.disabled) {
      pending.current = null
      button.focus({ preventScroll: true })
      button.scrollIntoView({ block: 'nearest' })
    }
  }, [items, page, session])
  function back() {
    if (session && JSON.stringify(session.item) !== JSON.stringify(session.original)) ask(true)
    else finish()
  }
  const canRemove = session && !session.isNew && index >= 0 && (!required || items.length > 1)
  return (
    <div className="pt-entry-list" ref={list}>
      {pages[page]?.rows.map((item, at) => {
        const i = pages[page].first + at
        const title = name(item)
        return (
          <button
            type="button"
            className="pt-entry-row"
            key={item.id}
            aria-haspopup="dialog"
            data-editor-id={item.id}
            onClick={() => edit({ item, original: item, isNew: false })}
          >
            {leading?.(item, i)}
            <span>
              <strong data-user-content={!!title || undefined}>{title || label(i)}</strong>
              {detail?.(item, i)}
            </span>
            <ChevronRight size={16} />
          </button>
        )
      })}
      <PageTurn pages={pages} index={page} total={items.length} move={move} />
      {add && (
        <button
          className="pt-quiet pt-add-line"
          type="button"
          data-editor-id="add"
          disabled={items.length >= add.limit}
          aria-haspopup="dialog"
          onClick={() => {
            const item = add.create()
            edit({ item, original: item, isNew: true })
          }}
        >
          <Plus size={16} />
          {add.label}
        </button>
      )}
      {session && (
        <FocusPanel
          title={session.isNew && add ? add.label : label(index)}
          back={back}
          close={back}
        >
          <form
            className="pt-setup pt-one-entry"
            onSubmit={(event) => {
              event.preventDefault()
              event.stopPropagation()
              const input = [
                ...event.currentTarget.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
                  'input[required],textarea[required]',
                ),
              ].find((field) => !field.value.trim())
              if (input) {
                input.setCustomValidity(t('Điền nốt thông tin hoặc bỏ dòng để trống.'))
                input.focus()
                input.reportValidity()
                input.setCustomValidity('')
                return
              }
              const { item } = session
              finish(
                session.isNew
                  ? [...items, item]
                  : items.map((old) => (old.id === item.id ? item : old)),
                item.id,
              )
            }}
          >
            {children(session.item, (patch) =>
              edit({ ...session, item: { ...session.item, ...patch } }),
            )}
            <div className="pt-entry-actions">
              {canRemove && (
                <button
                  type="button"
                  className="pt-link pt-remove"
                  onClick={() => {
                    const next = items.filter((row) => row.id !== session.item.id)
                    finish(next, next[Math.min(index, next.length - 1)]?.id ?? 'add')
                  }}
                >
                  <Trash2 size={16} />
                  {remove}
                </button>
              )}
              <button type="submit" className="primary-action">
                {session.isNew ? t('Thêm') : t('Xong')}
              </button>
            </div>
          </form>
          {discard && <DiscardChanges onKeep={() => ask(false)} onDiscard={() => finish()} />}
        </FocusPanel>
      )}
    </div>
  )
}
