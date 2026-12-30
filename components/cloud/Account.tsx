'use client'
import { TemporaryOption } from '../TemporarySession'
import { temporaryTab } from '@/lib/browser-storage'
import {RegistrationTerms} from '@/components/Policy'
import {termsVersion} from '@/lib/policy'
import { useLanguage } from '@/components/Language'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  Fingerprint,
  HardDrive,
  KeyRound,
  Mail,
  X,
} from 'lucide-react'
import {
  database,
  hostedCodes,
  passkeysAvailable,
  recoverPassword,
  sandbox,
} from '@/lib/cloud/client'
import {
  cleanCode,
  confirmCode,
  secondsLeft,
  sendCode,
  type EmailPurpose,
} from '@/lib/cloud/auth-flow'
import type { Message } from '@/lib/i18n'
import BoardDialog from '../board/BoardDialog'
import { BackButton } from '../Navigation'

type Mode = 'email' | 'register' | 'signin' | 'signup' | 'forgot' | EmailPurpose
const initialMode = hostedCodes ? 'email' : 'signin'
const connectionError = 'Không kết nối được máy chủ. Dự án trên máy vẫn dùng được.'
const badCode = 'Mã không đúng hoặc đã hết hạn. Kiểm tra email hoặc yêu cầu mã mới.'
const sendError = 'Chưa gửi được mã. Đợi một phút rồi thử lại.'

function Resend({ until, pending, send }: { until: number; pending: boolean; send: () => void }) {
  const tr = useLanguage()
  const [remaining, setRemaining] = useState(() => secondsLeft(until))
  useEffect(() => {
    if (!remaining) return
    const timer = setTimeout(() => setRemaining(secondsLeft(until)), 1000)
    return () => clearTimeout(timer)
  }, [remaining, until])
  return (
    <button type="button" className="pt-link" disabled={!!remaining || pending} onClick={send}>
      {remaining ? tr('Gửi lại sau {0} giây', remaining) : tr('Gửi lại mã')}
    </button>
  )
}

export default function Account({
  close,
  afterSignIn,
  keepOpen = false,
  reason,
}: {
  close: () => void
  afterSignIn?: () => void
  keepOpen?: boolean
  reason?: 'join' | 'connect'
}) {
  const tr = useLanguage()
  const [mode, setMode] = useState<Mode>(initialMode)
  const [email, setEmail] = useState('')
  const [visible, setVisible] = useState(false)
  const [notice, setNotice] = useState<Message | ''>('')
  const [waiting, setWaiting] = useState<'form' | 'device' | null>(null)
  const [until, setUntil] = useState(0)
  const device = useRef<AbortController | null>(null)
  const entry = useRef<HTMLInputElement>(null)
  const first = mode === 'email' || mode === 'register'
  const registering = mode === 'register' || mode === 'signup'
  const signup = mode === 'signup'
  const reset = mode === 'reset'
  const forgot = mode === 'forgot'
  const code = reset || mode === 'verify' || mode === 'otp' || mode === 'enroll'
  const password = mode === 'signin' || signup || reset
  const pending = !!waiting
  const passkeys = mode === 'email' && passkeysAvailable()
  const heading = first
    ? registering
      ? tr('Đăng ký')
      : tr('Đăng nhập')
    : signup
      ? tr('Tạo tài khoản')
      : mode === 'otp' || mode === 'enroll'
        ? tr('Kiểm tra email')
        : mode === 'verify'
          ? tr('Xác nhận email')
          : forgot
            ? tr('Quên mật khẩu?')
            : reset
              ? tr('Đặt lại mật khẩu')
              : tr('Đăng nhập')

  useEffect(() => {
    entry.current?.focus({ preventScroll: true })
  }, [mode])
  useEffect(() => () => device.current?.abort(), [])

  function change(next: Mode, message: Message | '' = '') {
    setMode(next)
    setVisible(false)
    setNotice(message)
  }
  function dismiss() {
    if (waiting === 'form') return
    device.current?.abort()
    close()
  }
  function signedIn() {
    if (!keepOpen) close()
    afterSignIn?.()
  }
  async function signInOnDevice() {
    if (pending || !passkeys || device.current) return
    const controller = new AbortController()
    device.current = controller
    setWaiting('device')
    setNotice('')
    try {
      const db = await database()
      if (controller.signal.aborted) return
      const { data, error } = await db.auth.signInWithPasskey({
        options: { signal: controller.signal },
      })
      if (controller.signal.aborted) return
      if (error || !data?.session)
        setNotice('Chưa đăng nhập bằng passkey. Thử lại hoặc dùng mã qua email.')
      else signedIn()
    } catch {
      if (!controller.signal.aborted) setNotice(connectionError)
    } finally {
      device.current = null
      setWaiting(null)
    }
  }
  async function requestCode(purpose: EmailPurpose, address: string, resend = false) {
    if (pending || (resend && secondsLeft(until))) return
    setNotice('')
    setWaiting('form')
    try {
      const { error } = await sendCode(await database(), purpose, address, tr.language, hostedCodes ? termsVersion : undefined)
      if (error) {
        if (error.status === 429) setUntil(Date.now() + 60000)
        setNotice(
          purpose === 'otp' && error.status !== 429
            ? 'Chưa gửi được mã đăng nhập. Kiểm tra email hoặc chọn Đăng ký nếu bạn dùng lần đầu.'
            : sendError,
        )
        return
      }
      setUntil(Date.now() + 60000)
      if (resend) {
        if (entry.current) entry.current.value = ''
        entry.current?.focus()
        setNotice('Kiểm tra hộp thư và thư rác để lấy mã mới.')
      } else change(purpose)
    } catch {
      setNotice(connectionError)
    } finally {
      setWaiting(null)
    }
  }
  async function authenticate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (pending) return
    const data = new FormData(e.currentTarget)
    if (registering && hostedCodes && !data.has('terms')) return
    const address = String(data.get('email') ?? email).trim()
    const credentials = { email: address, password: String(data.get('password') ?? '') }
    const token = cleanCode(String(data.get('code') ?? ''))
    if (sandbox && !address.toLowerCase().endsWith('@example.com')) {
      setNotice('Chỉ dùng địa chỉ thử có đuôi @example.com trên máy này.')
      return
    }
    setEmail(address)
    if (first || forgot)
      return requestCode(forgot ? 'reset' : registering ? 'enroll' : 'otp', address)
    if (code && !/^\d{6,10}$/.test(token)) {
      setNotice(badCode)
      entry.current?.focus()
      return
    }
    setWaiting('form')
    setNotice('')
    try {
      if (reset) {
        const state = await recoverPassword(address, token, credentials.password)
        if (state === 'invalid') setNotice(badCode)
        else if (state === 'password') setNotice('Hãy yêu cầu mã mới và chọn mật khẩu khác.')
        else change('signin', 'Đã đổi mật khẩu. Bạn có thể đăng nhập lại.')
        return
      }
      const db = await database()
      if (mode === 'otp' || mode === 'enroll' || mode === 'verify') {
        const { error, data: auth } = await confirmCode(db, mode, address, token)
        if (error || !auth.session) {
          setNotice(error?.status === 429 ? sendError : badCode)
          entry.current?.select()
        } else signedIn()
        return
      }
      const response = signup
        ? await db.auth.signUp({ ...credentials, options: { data: { language: tr.language, ...(hostedCodes && {terms_version:termsVersion}) } } })
        : await db.auth.signInWithPassword(credentials)
      if (response.error) {
        if (hostedCodes && response.error.code === 'email_not_confirmed') {
          setUntil(0)
          change('verify')
        } else if (response.error.status === 429) setNotice(sendError)
        else
          setNotice(
            signup
              ? 'Chưa tạo được tài khoản. Hãy kiểm tra email và độ dài mật khẩu.'
              : sandbox
                ? 'Email hoặc mật khẩu thử chưa đúng.'
                : 'Chưa đăng nhập được. Kiểm tra email, mật khẩu và thư xác nhận.',
          )
      } else if (response.data.session) signedIn()
      else if (hostedCodes) {
        setUntil(Date.now() + 60000)
        change('verify')
      } else setNotice('Kiểm tra email để xác nhận tài khoản, sau đó đăng nhập tại đây.')
    } catch {
      setNotice(connectionError)
    } finally {
      setWaiting(null)
    }
  }

  const back: Mode = reset
    ? 'forgot'
    : mode === 'verify'
      ? 'signup'
      : mode === 'enroll'
        ? 'register'
        : forgot
          ? 'signin'
          : initialMode
  const context =
    reason === 'connect'
      ? tr('Đăng nhập để xem mã này của ai rồi chọn có gửi lời mời hay không.')
      : reason === 'join'
        ? tr('Đăng nhập để xem dự án và quyền được mời trước khi tham gia.')
        : ''
  const hint =
    mode === 'otp'
      ? tr('Nhập mã vừa gửi đến {0}.', email)
      : mode === 'verify' || mode === 'enroll'
        ? tr('Nhập mã trong email gửi tới {0} để hoàn tất đăng ký.', email)
        : forgot
          ? tr('Nhập email bạn đã dùng để đăng ký.')
          : reset
            ? tr('Nếu {0} đã có tài khoản, hãy kiểm tra email để lấy mã.', email)
            : mode === 'register'
              ? tr('Tạo tài khoản bằng mã gửi qua email. Bạn có thể thêm passkey sau.')
              : !registering
                ? context
                : ''

  return (
    <BoardDialog title={heading} onClose={dismiss}
      onBack={code || forgot ? () => { if (!pending) change(back) } : undefined}>
      <div className="pt-account pg-login">
        <div className="pt-modal-head">
          <BackButton nested={!code && !forgot} disabled={pending}
            onBack={() => code || forgot ? change(back) : dismiss()} />
          {code || forgot ? (
            <h2>{heading}</h2>
          ) : (
            <div className="pg-entry-modes" role="group" aria-label={tr('Tài khoản')}>
              <button
                type="button"
                aria-pressed={!registering}
                disabled={pending}
                onClick={() => registering && change(first ? 'email' : 'signin')}
              >
                {tr('Đăng nhập')}
              </button>
              <button
                type="button"
                aria-pressed={registering}
                disabled={pending}
                onClick={() => !registering && change(first ? 'register' : 'signup')}
              >
                {tr('Đăng ký')}
              </button>
            </div>
          )}
          <button
            type="button"
            className="pt-ghost"
            disabled={waiting === 'form'}
            aria-label={tr('Đóng')}
            onClick={dismiss}
          >
            <X size={18} />
          </button>
        </div>
        {hint && (
          <p className="pt-hint" id="pg-login-hint">
            {hint}
          </p>
        )}
        {sandbox && (
          <p className="pt-sandbox-note">
            <strong>{tr('Thử trên máy này')}</strong>{' '}
            {tr(
              'Dùng địa chỉ như an@example.com và mật khẩu riêng cho bản thử. Bạn sẽ không nhận email.',
            )}
          </p>
        )}
        <form key={mode} onSubmit={authenticate} className="form-stack" aria-busy={pending}
          autoComplete={sandbox ? 'off' : 'on'} name={registering ? 'sign-up' : code ? 'verify-code' : 'sign-in'}>
          {!code ? (
            <label className="field">
              {tr('Email')}
              <input
                data-start-focus
                ref={entry}
                id={registering ? 'sign-up-email' : 'sign-in-email'}
                type="email"
                name="email"
                inputMode="email"
                autoCorrect="off"
                required
                readOnly={pending}
                autoComplete={sandbox ? 'off' : registering || forgot ? 'email' : 'username'}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="an@example.com"
                autoCapitalize="none"
                spellCheck={false}
                maxLength={254}
                aria-describedby={hint ? 'pg-login-hint' : undefined}
              />
            </label>
          ) : (
            <label className="field">
              {tr('Mã xác nhận')}
              <input
                data-start-focus
                ref={entry}
                id="verification-code"
                name="code"
                enterKeyHint="done"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                placeholder={tr('Nhập mã trong email')}
                autoComplete="one-time-code"
                type="text"
                inputMode="numeric"
                required
                readOnly={pending}
                aria-describedby="pg-login-hint"
                onChange={(event) => {
                  event.currentTarget.value = cleanCode(event.currentTarget.value)
                }}
              />
            </label>
          )}
          {registering && !sandbox && (
            <details className="pg-alias-tip">
              <summary>{tr('Cách dùng Ẩn địa chỉ email của Apple')}</summary>
              <p>{tr('Bạn có thể dùng địa chỉ chuyển tiếp của iCloud+. Nhập mã được gửi đến hộp thư của bạn ở bước sau.')}</p>
              <a className="pt-link" href="https://support.apple.com/guide/safari/hide-your-email-address-ibrw3238d57f/mac" target="_blank" rel="noopener noreferrer">
                Apple · Hide My Email ↗
              </a>
            </details>
          )}
          {password && (
            <div className="pt-login-password">
              <label className="field">
                {reset ? tr('Mật khẩu mới') : tr('Mật khẩu')}
                <input
                  type={visible ? 'text' : 'password'}
                  readOnly={pending}
                  placeholder={signup || reset ? tr('Ít nhất 8 ký tự') : tr('Nhập mật khẩu')}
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
              className="pt-link pg-forgot"
              onClick={() => change('forgot')}
            >
              {tr('Quên mật khẩu?')}
            </button>
          )}
          {registering && hostedCodes && <RegistrationTerms/>}
          {notice && (
            <p role="status" className="pg-login-notice">
              {tr(notice)}
            </p>
          )}
          <button type="submit" className="primary-action" disabled={pending}>
            {first && <Mail size={17} />}
            {waiting === 'form'
              ? tr('Đang kết nối…')
              : first
                ? tr('Gửi mã qua email')
                : forgot
                  ? tr('Gửi mã')
                  : mode === 'otp'
                    ? tr('Đăng nhập')
                    : mode === 'enroll'
                      ? tr('Tạo tài khoản')
                      : heading}
            {!first && <ArrowRight size={16} />}
          </button>
          {first ? (
            <div className="pg-login-options">
              {passkeys && (
                <button
                  type="button"
                  className="pt-quiet"
                  disabled={pending}
                  onClick={() => void signInOnDevice()}
                >
                  <Fingerprint size={17} />
                  {waiting === 'device' ? tr('Chờ xác nhận…') : tr('Dùng passkey')}
                </button>
              )}
              <button
                type="button"
                className="pt-quiet"
                disabled={pending}
                onClick={() => change(registering ? 'signup' : 'signin')}
              >
                <KeyRound size={16} />
                {tr('Dùng mật khẩu')}
              </button>
            </div>
          ) : !code && !forgot ? (
            hostedCodes && (
              <button
                type="button"
                className="pt-quiet pg-email-option"
                disabled={pending}
                onClick={() => change(registering ? 'register' : 'email')}
              >
                <Mail size={16} />
                {tr('Dùng mã qua email')}
              </button>
            )
          ) : code ? (
            <div className="pg-login-links">
              <button
                type="button"
                className="pt-link"
                disabled={pending}
                onClick={() => change(back)}
              >
                <ArrowLeft size={14} />
                {tr('Đổi email')}
              </button>
              <Resend
                key={until}
                until={until}
                pending={pending}
                send={() => void requestCode(mode, email, true)}
              />
            </div>
          ) : null}
        </form>
        {!temporaryTab && !code && !forgot && (
          <p className="pg-login-storage">
            <HardDrive size={16} />
            {tr(
              'Đăng nhập không tự chuyển dự án. Bạn có thể di chuyển hoặc sao chép từng dự án sau đó.',
            )}
          </p>
        )}
        {!code && !forgot && <TemporaryOption intent="account" />}
      </div>
    </BoardDialog>
  )
}
