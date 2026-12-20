'use client'
import { useLanguage } from '@/components/Language'
import { useState, type FormEvent } from 'react'
import { ArrowRight, Eye, EyeOff, X } from 'lucide-react'
import { database, sandbox } from '@/lib/cloud/client'
import BoardDialog from '../board/BoardDialog'

export default function Account({ close }: { close: () => void }) {
  const tr = useLanguage()
  const [signup, setSignup] = useState(false)
  const [visible, setVisible] = useState(false)
  const [notice, setNotice] = useState('')
  const [pending, setPending] = useState(false)
  async function authenticate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (pending) return
    const data = new FormData(e.currentTarget)
    const credentials = {
      email: String(data.get('email')).trim(),
      password: String(data.get('password')),
    }
    if (sandbox && !credentials.email.toLowerCase().endsWith('@example.com')) {
      setNotice('Chỉ dùng địa chỉ thử có đuôi @example.com trên máy này.')
      return
    }
    setPending(true)
    setNotice('')
    try {
      const db = await database()
      const response = signup
        ? await db.auth.signUp(credentials)
        : await db.auth.signInWithPassword(credentials)
      if (response.error) {
        setNotice(
          signup
            ? 'Chưa tạo được tài khoản. Hãy kiểm tra email và độ dài mật khẩu.'
            : sandbox
              ? 'Email hoặc mật khẩu thử chưa đúng.'
              : 'Chưa đăng nhập được. Kiểm tra email, mật khẩu và thư xác nhận.',
        )
      } else if (response.data.session) close()
      else setNotice('Kiểm tra email để xác nhận tài khoản, sau đó đăng nhập tại đây.')
    } catch {
      setNotice('Không kết nối được máy chủ. Dự án trên máy vẫn dùng được.')
    } finally {
      setPending(false)
    }
  }
  const heading = signup ? tr('Tạo tài khoản') : tr('Đăng nhập')
  const dismiss = () => {
    if (!pending) close()
  }
  return (
    <BoardDialog title={heading} onClose={dismiss}>
      <div className="pt-account">
        <div className="pt-modal-head">
          <h2>{heading}</h2>
          <button
            type="button"
            className="pt-ghost"
            disabled={pending}
            aria-label={tr('Đóng')}
            onClick={dismiss}
          >
            <X size={18} />
          </button>
        </div>
        <p className="pt-hint">
          {signup
            ? tr('Tạo tài khoản để mời nhóm cùng làm. Các dự án đã lưu trên trình duyệt vẫn ở đây.')
            : tr(
                'Đăng nhập để mở dự án của nhóm và nhận lời mời. Bạn tự chọn dự án nào trên máy cần chép lên tài khoản.',
              )}
        </p>
        {sandbox && (
          <p className="pt-sandbox-note">
            <strong>{tr('Thử trên máy này')}</strong>{' '}
            {tr(
              'Dùng địa chỉ như an@example.com và mật khẩu riêng cho bản thử. Bạn sẽ không nhận email.',
            )}
          </p>
        )}
        <form onSubmit={authenticate} className="form-stack">
          <label className="field">
            {tr('Email')}
            <input
              type="email"
              name="email"
              required
              autoComplete={sandbox ? 'off' : 'email'}
              placeholder={sandbox ? 'an@example.com' : undefined}
              maxLength={254}
            />
          </label>
          <div className="pt-login-password">
            <label className="field">
              {tr('Mật khẩu')}
              <input
                type={visible ? 'text' : 'password'}
                placeholder={signup ? tr('Ít nhất 8 ký tự') : ''}
                name="password"
                required
                minLength={signup ? 8 : 1}
                autoComplete={signup ? 'new-password' : 'current-password'}
              />
            </label>
            <button
              type="button"
              className="pt-ghost"
              onClick={() => setVisible(!visible)}
              aria-label={visible ? tr('Ẩn mật khẩu') : tr('Hiện mật khẩu')}
              aria-pressed={visible}
            >
              {visible ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </div>
          {notice && (
            <p role="status" className="microcopy">
              {tr.message(notice)}
            </p>
          )}
          <div className="pt-actions">
            <button
              type="button"
              disabled={pending}
              className="pt-link"
              onClick={() => {
                setSignup(!signup)
                setVisible(false)
                setNotice('')
              }}
            >
              {signup ? tr('Đã có tài khoản') : tr('Tạo tài khoản')}
            </button>
            <button type="submit" className="primary-action" disabled={pending}>
              {pending ? tr('Đang kết nối…') : heading}
              <ArrowRight size={16} />
            </button>
          </div>
        </form>
      </div>
    </BoardDialog>
  )
}
