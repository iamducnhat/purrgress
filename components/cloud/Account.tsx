'use client'
import { useLanguage } from '@/components/Language'
import { useState, type FormEvent } from 'react'
import { ArrowRight, Eye, EyeOff, X } from 'lucide-react'
import { database, hostedCodes, recoverPassword, sandbox } from '@/lib/cloud/client'
import BoardDialog from '../board/BoardDialog'

type Mode = 'signin' | 'signup' | 'verify' | 'forgot' | 'reset'
export default function Account({
  close,
  keepOpen = false,
  reason,
}: {
  close: () => void
  keepOpen?: boolean
  reason?: 'join' | 'connect'
}) {
  const tr = useLanguage()
  const [mode, setMode] = useState<Mode>('signin')
  const [email, setEmail] = useState('')
  const [visible, setVisible] = useState(false)
  const [notice, setNotice] = useState('')
  const [pending, setPending] = useState(false)
  const signup = mode === 'signup',
    verify = mode === 'verify',
    reset = mode === 'reset',
    forgot = mode === 'forgot'
  const heading = signup
    ? tr('Tạo tài khoản')
    : verify
      ? tr('Xác nhận email')
      : forgot
        ? tr('Quên mật khẩu?')
        : reset
          ? tr('Đặt lại mật khẩu')
          : tr('Đăng nhập')
  const connectionError = 'Không kết nối được máy chủ. Dự án trên máy vẫn dùng được.'
  const badCode = 'Mã không đúng hoặc đã hết hạn. Kiểm tra email hoặc yêu cầu mã mới.'
  const change = (next: Mode, message = '') => {
    setMode(next)
    setVisible(false)
    setNotice(message)
  }
  const sendAgain = async () => {
    if (pending) return
    setPending(true)
    try {
      const db = await database()
      const { error } = verify
        ? await db.auth.resend({ type: 'signup', email: email.trim() })
        : await db.auth.resetPasswordForEmail(email.trim())
      setNotice(
        error
          ? 'Chưa gửi được mã. Đợi một phút rồi thử lại.'
          : 'Kiểm tra hộp thư và thư rác để lấy mã mới.',
      )
    } catch {
      setNotice(connectionError)
    } finally {
      setPending(false)
    }
  }
  async function authenticate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (pending) return
    const data = new FormData(e.currentTarget)
    const address = String(data.get('email') ?? email).trim()
    const credentials = { email: address, password: String(data.get('password') ?? '') }
    const token = String(data.get('code') ?? '').trim()
    if (sandbox && !credentials.email.toLowerCase().endsWith('@example.com')) {
      setNotice('Chỉ dùng địa chỉ thử có đuôi @example.com trên máy này.')
      return
    }
    setEmail(address)
    setPending(true)
    setNotice('')
    try {
      const db = await database()
      if (forgot) {
        const { error } = await db.auth.resetPasswordForEmail(address)
        if (error) setNotice('Chưa gửi được mã. Đợi một phút rồi thử lại.')
        else change('reset')
        return
      }
      if (reset) {
        const state = await recoverPassword(address, token, credentials.password)
        if (state === 'invalid') setNotice(badCode)
        else if (state === 'password') setNotice('Hãy yêu cầu mã mới và chọn mật khẩu khác.')
        else change('signin', 'Đã đổi mật khẩu. Bạn có thể đăng nhập lại.')
        return
      }
      if (verify) {
        const { error, data: auth } = await db.auth.verifyOtp({
          email: address,
          token,
          type: 'signup',
        })
        if (error || !auth.session) setNotice(badCode)
        else if (!keepOpen) close()
        return
      }
      const response = signup
        ? await db.auth.signUp({ ...credentials, options: { data: { language: tr.language } } })
        : await db.auth.signInWithPassword(credentials)
      if (response.error) {
        if (hostedCodes && response.error.code === 'email_not_confirmed') change('verify')
        else if (response.error.status === 429)
          setNotice('Chưa gửi được mã. Đợi một phút rồi thử lại.')
        else
          setNotice(
            signup
              ? 'Chưa tạo được tài khoản. Hãy kiểm tra email và độ dài mật khẩu.'
              : sandbox
                ? 'Email hoặc mật khẩu thử chưa đúng.'
                : 'Chưa đăng nhập được. Kiểm tra email, mật khẩu và thư xác nhận.',
          )
      } else if (response.data.session) {
        if (!keepOpen) close()
      } else if (hostedCodes) change('verify')
      else setNotice('Kiểm tra email để xác nhận tài khoản, sau đó đăng nhập tại đây.')
    } catch {
      setNotice(connectionError)
    } finally {
      setPending(false)
    }
  }
  function dismiss() {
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
        <p className="pt-hint" style={{ overflowWrap: 'anywhere' }}>
          {mode === 'signin' && reason
            ? reason === 'connect'
              ? tr('Đăng nhập để xem mã này của ai rồi chọn có gửi lời mời hay không.')
              : tr('Đăng nhập để xem dự án và quyền được mời trước khi tham gia.')
            : signup
              ? tr(
                  'Tạo tài khoản để mời nhóm cùng làm. Các dự án đã lưu trên trình duyệt vẫn ở đây.',
                )
              : verify
                ? tr('Nhập mã trong email gửi tới {0} để hoàn tất đăng ký.', email)
                : forgot
                  ? tr('Nhập email bạn đã dùng để đăng ký.')
                  : reset
                    ? tr('Nếu {0} đã có tài khoản, hãy kiểm tra email để lấy mã.', email)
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
        <form key={mode} onSubmit={authenticate} className="form-stack">
          {!verify && !reset ? (
            <label className="field">
              {tr('Email')}
              <input
                type="email"
                name="email"
                required
                autoComplete={sandbox ? 'off' : 'username'}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={sandbox ? 'an@example.com' : undefined}
                maxLength={254}
              />
            </label>
          ) : (
            <label className="field">
              {tr('Mã xác nhận')}
              <input
                name="code"
                autoComplete="one-time-code"
                type="text"
                inputMode="numeric"
                required
                pattern="[0-9]{6,10}"
                maxLength={10}
              />
            </label>
          )}
          {!verify && !forgot && (
            <div className="pt-login-password">
              <label className="field">
                {reset ? tr('Mật khẩu mới') : tr('Mật khẩu')}
                <input
                  type={visible ? 'text' : 'password'}
                  placeholder={signup || reset ? tr('Ít nhất 8 ký tự') : ''}
                  name="password"
                  required
                  minLength={signup || reset ? 8 : 1}
                  autoComplete={signup || reset ? 'new-password' : 'current-password'}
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
          )}
          {hostedCodes && mode === 'signin' && (
            <button
              type="button"
              disabled={pending}
              className="pt-link"
              onClick={() => change('forgot')}
            >
              {tr('Quên mật khẩu?')}
            </button>
          )}
          {(verify || reset) && (
            <button
              type="button"
              disabled={pending}
              className="pt-link"
              onClick={() => void sendAgain()}
            >
              {tr('Gửi lại mã')}
            </button>
          )}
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
              onClick={() => change(mode === 'signin' ? 'signup' : 'signin')}
            >
              {signup
                ? tr('Đã có tài khoản')
                : mode === 'signin'
                  ? tr('Tạo tài khoản')
                  : tr('Đăng nhập')}
            </button>
            <button type="submit" className="primary-action" disabled={pending}>
              {pending ? tr('Đang kết nối…') : forgot ? tr('Gửi mã') : heading}
              <ArrowRight size={16} />
            </button>
          </div>
        </form>
      </div>
    </BoardDialog>
  )
}
