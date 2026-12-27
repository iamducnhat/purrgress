'use client'

import { useEffect, useRef, useState } from 'react'
import { AtSign, MessageCircle, RefreshCw, Send, Trash2, X } from 'lucide-react'
import { useLanguage } from '../Language'
import { cloudMessage, rpc } from '@/lib/cloud/client'

type Person = { id: string; name: string; me: boolean; person: string | null }
type Comment = {
  id: string
  author: string | null
  mentions: string[]
  at: string
  message: string
  deletable: boolean
}
type Thread = { members: Person[]; items: Comment[]; more: boolean; canWrite: boolean }

export default function Discussion({ project, task }: { project: string; task: string }) {
  const tr = useLanguage()
  const [data, setData] = useState<Thread>()
  const [busy, setBusy] = useState(true)
  const [problem, setProblem] = useState('')
  const [text, setText] = useState('')
  const [mentions, setMentions] = useState<string[]>([])
  const [confirm, setConfirm] = useState('')
  const sending = useRef(false)
  const request = useRef<{ content: string; nonce: string } | null>(null)
  const id = { id: project, taskId: task }
  useEffect(() => {
    let active = true
    void rpc<Thread>('discussion', { id: project, taskId: task })
      .then(
        (r) => {
          if (active) setData(r)
        },
        (error) => {
          if (active) setProblem(cloudMessage(error))
        },
      )
      .finally(() => {
        if (active) setBusy(false)
      })
    return () => {
      active = false
    }
  }, [project, task])
  async function refresh(
    action: 'discussion' | 'delete_comment' | 'comment' = 'discussion',
    older = false,
  ) {
    if (busy || sending.current) return
    sending.current = true
    setBusy(true)
    setProblem('')
    try {
      const entry = older ? data?.items.at(-1) : null
      let params: object = entry ? { beforeAt: entry.at, beforeId: entry.id } : {}
      if (action === 'comment') {
        const content = JSON.stringify([task, text, mentions])
        if (request.current?.content !== content)
          request.current = { content, nonce: crypto.randomUUID() }
        params = { message: text.trim(), mentions, requestId: request.current.nonce }
      }
      if (action === 'delete_comment') params = { commentId: confirm }
      const updated = await rpc<Thread>(action, { ...id, ...params })
      if (older && data) updated.items = [...data.items, ...updated.items]
      setData(updated)
      setConfirm('')
      if (action === 'comment') {
        setText('')
        setMentions([])
        request.current = null
      }
    } catch (error) {
      if (error instanceof Error && ['forbidden', 'unauthorized', 'stale'].includes(error.message))
        setData(undefined)
      setProblem(cloudMessage(error))
    } finally {
      setBusy(false)
      sending.current = false
    }
  }
  const memberLabel = (u: Person) =>
    u.me ? tr('Bạn') : u.person && u.name !== u.person ? u.person + ' · ' + u.name : u.name
  const name = (user: string | null) => {
    const person = data?.members.find((u) => u.id === user)
    return person ? memberLabel(person) : tr('Thành viên cũ')
  }
  const others = data?.members.filter((u) => !u.me) ?? []
  return (
    <section className="pt-thread" aria-busy={busy}>
      <div className="pt-thread-title">
        <h3>
          <MessageCircle size={16} />
          {tr('Thảo luận')}
        </h3>
        <button
          type="button"
          className="pt-ghost"
          disabled={busy}
          aria-label={tr('Làm mới')}
          onClick={() => void refresh()}
        >
          <RefreshCw size={14} />
        </button>
      </div>
      {data?.canWrite && (
        <form
          className="pt-reply"
          onSubmit={(e) => {
            e.preventDefault()
            if (!busy && text.trim()) void refresh('comment')
          }}
        >
          <textarea
            rows={2}
            maxLength={1500}
            required
            aria-label={tr('Viết bình luận')}
            placeholder={tr('Viết bình luận')}
            value={text}
            disabled={busy}
            onChange={(e) => setText(e.currentTarget.value)}
          />
          {mentions.length > 0 && (
            <div className="pt-mentioned">
              {mentions.map((u) => (
                <button
                  type="button"
                  key={u}
                  disabled={busy}
                  onClick={() => setMentions(mentions.filter((id) => id !== u))}
                >
                  @{name(u)} <X size={12} />
                </button>
              ))}
            </div>
          )}
          <div className="pt-reply-actions">
            {others.length > 0 && (
              <label>
                <AtSign size={15} />
                <select
                  disabled={busy || mentions.length >= 5}
                  value=""
                  aria-label={tr('Nhắc đến')}
                  onChange={(event) => {
                    if (event.target.value) setMentions([...mentions, event.target.value])
                  }}
                >
                  <option value="">{tr('Nhắc đến')}</option>
                  {others.map((u, i) => (
                    <option key={u.id} disabled={mentions.includes(u.id)} value={u.id}>
                      {memberLabel(u)}
                      {others.filter((other) => memberLabel(other) === memberLabel(u)).length > 1
                        ? ' · ' + (i + 1)
                        : ''}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <button className="pt-quiet" disabled={busy || !text.trim()}>
              <Send size={14} />
              {tr('Gửi')}
            </button>
          </div>
        </form>
      )}
      {problem && (
        <p role="alert" className="form-error">
          {tr.message(problem)}
        </p>
      )}
      {!data && busy && (
        <p role="status" className="pt-hint">
          {tr('Đang tải bình luận…')}
        </p>
      )}
      {data && data.items.length === 0 && !data.canWrite && (
        <p className="pt-hint">{tr('Chưa có bình luận.')}</p>
      )}
      {data?.items.map((item) => (
        <article key={item.id}>
          <div className="pt-comment-by">
            <strong>{name(item.author)}</strong>
            <time dateTime={item.at}>
              {new Date(item.at).toLocaleString(tr.language, {
                day: 'numeric',
                month: 'short',
                hour: '2-digit',
                minute: '2-digit',
              })}
            </time>
            {item.deletable && (
              <button
                type="button"
                className="pt-ghost"
                aria-label={tr('Xóa bình luận')}
                disabled={busy}
                onClick={() => setConfirm(item.id)}
              >
                <Trash2 size={14} />
              </button>
            )}
          </div>
          <p dir="auto">
            {item.mentions.map((id) => (
              <bdi key={id}>@{name(id)} </bdi>
            ))}
            {item.message}
          </p>
          {confirm === item.id && (
            <div className="pt-actions">
              <button
                className="pt-quiet"
                type="button"
                disabled={busy}
                onClick={() => setConfirm('')}
              >
                {tr('Hủy')}
              </button>
              <button
                className="pt-quiet pt-remove"
                type="button"
                disabled={busy}
                onClick={() => void refresh('delete_comment')}
              >
                {tr('Xác nhận xóa')}
              </button>
            </div>
          )}
        </article>
      ))}
      {data?.more && (
        <button
          type="button"
          className="pt-quiet"
          disabled={busy}
          onClick={() => void refresh('discussion', true)}
        >
          {tr('Xem bình luận cũ hơn')}
        </button>
      )}
    </section>
  )
}
