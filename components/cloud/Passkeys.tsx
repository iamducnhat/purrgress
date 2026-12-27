'use client'
import { useEffect, useRef, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { Fingerprint, Pencil, Plus, Trash2 } from 'lucide-react'
import { database, passkeysAvailable } from '@/lib/cloud/client'
import type { Message } from '@/lib/i18n'
import { useLanguage } from '../Language'

type Key = NonNullable<
  Awaited<ReturnType<SupabaseClient['auth']['passkey']['list']>>['data']
>[number]
type Intent = { key: string; mode: 'remove' | 'rename' }
const loadFailed = 'Chưa tải được danh sách passkey.'
const updateFailed = 'Chưa lưu được thay đổi. Hãy thử lại.'
const registerFailed = 'Chưa thêm được passkey. Thử lại hoặc đăng nhập lại bằng email.'
const stale = 'Tài khoản đã thay đổi. Hãy mở lại phần cài đặt.'

export default function Passkeys({
  userId,
  disabled,
  lock,
}: {
  userId: string
  disabled: boolean
  lock: (busy: boolean) => void
}) {
  const tr = useLanguage()
  const [keys, setKeys] = useState<Key[] | null>(null)
  const [revision, setRevision] = useState(0)
  const [error, setError] = useState<Message | ''>('')
  const [intent, setIntent] = useState<Intent | null>(null)
  const [label, setLabel] = useState('')
  const [registering, setRegistering] = useState(false)
  const ceremony = useRef<AbortController | null>(null)
  const supported = passkeysAvailable()
  const date = new Intl.DateTimeFormat(tr.language, { dateStyle: 'medium', timeStyle: 'short' })

  useEffect(() => {
    let ignore = false
    async function load() {
      const db = await database()
      const { data, error } = await db.auth.passkey.list()
      if (!ignore) {
        if (error || !data) setError(loadFailed)
        else setKeys(data)
      }
    }
    load().catch(() => {
      if (!ignore) setError(loadFailed)
    })
    return () => {
      ignore = true
      ceremony.current?.abort()
    }
  }, [revision])
  async function add() {
    if (!supported || disabled || ceremony.current || !keys) return
    const controller = new AbortController()
    ceremony.current = controller
    setRegistering(true)
    setError('')
    try {
      const db = await database()
      const current = await db.auth.getSession()
      if (controller.signal.aborted) return
      if (current.data.session?.user.id !== userId) {
        setError(stale)
        return
      }
      const { data, error } = await db.auth.registerPasskey({
        options: { signal: controller.signal },
      })
      if (!data || error) {
        if (!controller.signal.aborted) setError(registerFailed)
        return
      }
      setKeys([data, ...keys.filter((k) => k.id !== data.id)])
      setLabel(data.friendly_name ?? '')
      setIntent({ mode: 'rename', key: data.id })
    } catch {
      if (!controller.signal.aborted) setError(registerFailed)
    } finally {
      ceremony.current = null
      setRegistering(false)
    }
  }
  async function save() {
    if (!intent || !keys || disabled || registering || (intent.mode === 'rename' && !label.trim()))
      return
    setError('')
    lock(true)
    try {
      const db = await database()
      const current = await db.auth.getSession()
      if (current.data.session?.user.id !== userId) {
        setError(stale)
        return
      }
      const passkeyId = intent.key
      if (intent.mode === 'remove') {
        const { error } = await db.auth.passkey.delete({ passkeyId })
        if (error) throw error
        setKeys(keys.filter((k) => k.id !== passkeyId))
      } else {
        const { data, error } = await db.auth.passkey.update({
          passkeyId,
          friendlyName: label.trim(),
        })
        if (error || !data) throw error
        setKeys(keys.map((k) => (k.id === passkeyId ? data : k)))
      }
      setIntent(null)
    } catch {
      setError(updateFailed)
    } finally {
      lock(false)
    }
  }

  return (
    <section className="pg-passkeys">
      <p className="pt-hint">
        {supported
          ? tr(
              'Dùng vân tay, khuôn mặt hoặc mã mở khóa thiết bị để đăng nhập. Bạn có thể lưu passkey trong Apple Passwords hoặc trình quản lý mật khẩu khác.',
            )
          : tr(
              'Trình duyệt này chưa dùng được passkey. Bạn vẫn có thể đăng nhập bằng mã qua email.',
            )}
      </p>
      {supported &&
        (registering ? (
          <button type="button" className="pt-quiet" onClick={() => ceremony.current?.abort()}>
            {tr('Hủy')}
          </button>
        ) : (
          <button
            type="button"
            className="primary-action"
            disabled={disabled || !keys || !!intent}
            onClick={() => void add()}
          >
            <Plus size={16} />
            {tr('Thêm passkey')}
          </button>
        ))}
      {!keys && !error && (
        <p className="pt-hint" role="status">
          {tr('Đang tải…')}
        </p>
      )}
      {keys?.length === 0 && <p className="pt-hint">{tr('Tài khoản này chưa có passkey.')}</p>}
      {keys?.map((item) => {
        const created = date.format(new Date(item.created_at))
        const name = item.friendly_name || tr('Passkey · {0}', created)
        const edit = intent?.key === item.id ? intent.mode : null
        return (
          <div className="pg-key-entry" key={item.id}>
            <div className="pg-key-row">
              <Fingerprint size={20} />
              <div>
                <strong>{name}</strong>
                <small>
                  {item.last_used_at
                    ? tr('Dùng lần cuối {0}', date.format(new Date(item.last_used_at)))
                    : item.friendly_name
                      ? tr('Đã tạo {0}', created)
                      : tr('Chưa dùng để đăng nhập')}
                </small>
              </div>
              {!edit && (
                <>
                  <button
                    type="button"
                    className="pt-ghost"
                    aria-label={tr('Đổi tên passkey {0}', name)}
                    title={tr('Tên passkey')}
                    disabled={disabled || !!intent || registering}
                    onClick={() => {
                      setError('')
                      setLabel(item.friendly_name ?? '')
                      setIntent({ mode: 'rename', key: item.id })
                    }}
                  >
                    <Pencil size={16} />
                  </button>
                  <button
                    type="button"
                    className="pt-ghost pt-remove"
                    aria-label={tr('Gỡ passkey {0}', name)}
                    title={tr('Gỡ passkey')}
                    disabled={disabled || !!intent || registering}
                    onClick={() => {
                      setError('')
                      setIntent({ mode: 'remove', key: item.id })
                    }}
                  >
                    <Trash2 size={16} />
                  </button>
                </>
              )}
            </div>
            {edit && (
              <form
                className="form-stack"
                onSubmit={(e) => {
                  e.preventDefault()
                  void save()
                }}
              >
                {edit === 'rename' ? (
                  <label className="field">
                    {tr('Tên passkey')}
                    <input
                      type="text"
                      autoFocus
                      required
                      maxLength={120}
                      value={label}
                      disabled={disabled}
                      autoComplete="off"
                      onChange={(e) => setLabel(e.currentTarget.value)}
                    />
                  </label>
                ) : (
                  <p className="pt-hint">
                    {tr(
                      'Passkey này sẽ không đăng nhập được vào Purrgress nữa. Bản trong trình quản lý mật khẩu vẫn còn. Bạn vẫn có thể dùng mã qua email.',
                    )}
                  </p>
                )}
                <div className="pg-confirm">
                  <button
                    type="button"
                    className="pt-quiet"
                    disabled={disabled}
                    onClick={() => {
                      setIntent(null)
                      setError('')
                    }}
                  >
                    {tr('Hủy')}
                  </button>
                  <button
                    type="submit"
                    className={edit === 'remove' ? 'pt-quiet pt-remove' : 'primary-action'}
                    disabled={disabled || (edit === 'rename' && !label.trim())}
                  >
                    {edit === 'remove' ? tr('Gỡ passkey') : tr('Lưu tên')}
                  </button>
                </div>
              </form>
            )}
          </div>
        )
      })}
      {error && (
        <p role="alert" className="form-error">
          {tr(error)}
        </p>
      )}
      {error && !keys && (
        <button
          type="button"
          className="pt-quiet"
          onClick={() => {
            setError('')
            setRevision((n) => n + 1)
          }}
        >
          {tr('Thử lại')}
        </button>
      )}
    </section>
  )
}
