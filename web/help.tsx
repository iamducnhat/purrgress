import { useEffect, useState, type FormEvent } from 'react'
import { createRoot } from 'react-dom/client'
import { database, enabled } from '@/lib/cloud/client'
import { policyHref } from '@/lib/policy'
const vi = document.documentElement.lang === 'vi'
const say = (en: string, vn: string) => (vi ? vn : en)
const language = vi ? 'vi' : 'en'
const topics = {
  data: say('My data', 'Dữ liệu của tôi'),
  account: say('Account access', 'Truy cập tài khoản'),
  report: say('Report content or a safety issue', 'Báo nội dung hoặc vấn đề bảo mật'),
  billing: say('Payment or refund', 'Thanh toán hoặc hoàn tiền'),
  other: say('Something else', 'Vấn đề khác'),
}
const initial = new URLSearchParams(location.search).get('topic')
const section = initial && Object.hasOwn(topics, initial) ? initial : 'other'
type Receipt = {
  id: string
  token?: string
  response?: string | null
  expires: number
  topic?: keyof typeof topics
  answered?: number | null
}
function App() {
  const [check, setCheck] = useState(false)
  const [busy, wait] = useState(false)
  const [known, setKnown] = useState<string>()
  const [result, set] = useState<Receipt>()
  const [problem, tell] = useState('')
  const [copied, copy] = useState(false)
  const [note, write] = useState('')
  const [topic, choose] = useState(section)
  useEffect(() => {
    let current = true
    if (enabled)
      void database()
        .then((db) => db.auth.getSession())
        .then((res) => {
          if (current) setKnown(res.data.session?.user.id)
        })
        .catch(() => {})
    return () => {
      current = false
    }
  }, [])
  function switchTo(next: boolean) {
    if (busy || (next === check && !result)) return
    if (
      result?.token &&
      !copied &&
      !window.confirm(
        say(
          'Saved your code? You cannot recover it after leaving this screen.',
          'Bạn đã lưu mã chưa? Rời màn hình này sẽ không lấy lại được mã.',
        ),
      )
    )
      return
    setCheck(next)
    tell('')
    set(undefined)
    copy(false)
  }
  async function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (busy) return
    const form = new FormData(e.currentTarget)
    const token = String(form.get('token') || '').trim()
    if (check ? !/^[\w-]{43}$/.test(token) : note.trim().length < 5) {
      tell(
        check
          ? say('Paste all 43 characters of the lookup code.', 'Dán đủ 43 ký tự của mã tra cứu.')
          : say(
              'Add a few words about what happened.',
              'Hãy mô tả thêm một chút về vấn đề bạn gặp.',
            ),
      )
      return
    }
    wait(true)
    tell('')
    try {
      const account = !check && !!known && form.has('account')
      const headers: Record<string, string> = { 'Content-Type': 'application/json' }
      if (account) {
        const db = await database()
        const { data } = await db.auth.getSession()
        if (!data.session || data.session.user.id !== known) throw 401
        headers.Authorization = 'Bearer ' + data.session.access_token
      }
      const response = await fetch('/api/help', {
        method: 'POST',
        headers,
        redirect: 'error',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        cache: 'no-store',
        signal: AbortSignal.timeout(18000),
        body: JSON.stringify(
          check
            ? { op: 'read', token }
            : { op: 'create', topic, language, note: note.trim(), account },
        ),
      })
      if (!response.ok) throw response.status
      const out: Receipt = await response.json()
      if (!out.expires || !out.id || (!check && !out.token)) throw 503
      set(out)
      if (!check) write('')
    } catch (error) {
      tell(
        error === 404
          ? say(
              'This code expired or does not match a request.',
              'Mã đã hết hạn hoặc không khớp với yêu cầu nào.',
            )
          : error === 401
            ? say(
                'Sign in again or uncheck the account box.',
                'Đăng nhập lại hoặc bỏ chọn ô đính kèm tài khoản.',
              )
            : error === 429
              ? say(
                  'Too many requests. Please try later.',
                  'Có quá nhiều yêu cầu. Vui lòng thử lại sau.',
                )
              : error === 400
                ? say(
                    'Check the text and remove unusual control characters.',
                    'Hãy kiểm tra nội dung và bỏ ký tự điều khiển.',
                  )
                : say(
                    'Could not reach the inbox. Keep your text and try again.',
                    'Chưa kết nối được với hộp thư. Hãy giữ nội dung và thử lại.',
                  ),
      )
    } finally {
      wait(false)
    }
  }
  const time = (n: number) =>
    new Date(n * 1000).toLocaleDateString(vi ? 'vi-VN' : 'en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    })
  const lookup = say('Check a reply', 'Tra cứu phản hồi')
  return (
    <>
      <div className="switch">
        <button type="button" aria-pressed={!check} disabled={busy} onClick={() => switchTo(false)}>
          {say('New request', 'Gửi yêu cầu')}
        </button>
        <button type="button" aria-pressed={check} disabled={busy} onClick={() => switchTo(true)}>
          {lookup}
        </button>
      </div>
      {result ? (
        <div className="ticket" role="status">
          {result.token ? (
            <>
              <h2>{say('Sent. Save this code now.', 'Đã gửi. Hãy lưu mã này ngay.')}</h2>
              <p>
                {say(
                  'Return to this page and choose Check a reply. Anyone with your code can read the reply. We cannot recover a lost code.',
                  'Quay lại đây và chọn Tra cứu phản hồi. Ai giữ mã cũng có thể đọc câu trả lời. Bạn không thể lấy lại mã đã mất.',
                )}
              </p>
              <code>{result.token}</code>
              <div>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(result.token!)
                      copy(true)
                      tell('')
                    } catch {
                      tell(
                        say(
                          'Select the code and copy it manually.',
                          'Chọn mã và sao chép thủ công.',
                        ),
                      )
                    }
                  }}
                >
                  {copied ? say('Copied', 'Đã sao chép') : say('Copy code', 'Sao chép mã')}
                </button>
              </div>
            </>
          ) : (
            <>
              <h2>{result.topic && topics[result.topic]}</h2>
              {result.answered ? (
                <>
                  <small>{time(result.answered)}</small>
                  <p dir="auto">{result.response}</p>
                </>
              ) : (
                <p>
                  {say(
                    'No reply yet. Keep your code and check again later.',
                    'Chưa có phản hồi. Giữ mã để quay lại xem sau.',
                  )}
                </p>
              )}
              <small>
                {say('Reference', 'Mã tham chiếu')} · {result.id}
              </small>
              <div>
                <button type="button" onClick={() => set(undefined)}>
                  {say('Check another code', 'Tra mã khác')}
                </button>
              </div>
            </>
          )}
          <small>
            {say('Expires', 'Hết hạn')} · {time(result.expires)}
          </small>
        </div>
      ) : (
        <form key={check ? 'read' : 'new'} onSubmit={send} aria-busy={busy}>
          {check ? (
            <label>
              {say('Lookup code', 'Mã tra cứu')}
              <input
                name="token"
                type="password"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                placeholder={say('Paste your code here', 'Dán mã vào đây')}
                maxLength={47}
                required
              />
            </label>
          ) : (
            <>
              <label>
                {say('Topic', 'Chủ đề')}
                <select value={topic} onChange={(e) => choose(e.target.value)} disabled={busy}>
                  {Object.entries(topics).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {say('How can we help?', 'Bạn cần giúp gì?')}
                <textarea
                  rows={5}
                  maxLength={1000}
                  minLength={5}
                  required
                  placeholder={say(
                    'What happened? What would you like us to do?',
                    'Bạn gặp chuyện gì và muốn Purrgress xử lý thế nào?',
                  )}
                  value={note}
                  disabled={busy}
                  onChange={(e) => write(e.target.value)}
                />
                <small>
                  {say(
                    'Leave out passwords, private links, student records and card details.',
                    'Đừng gửi mật khẩu, liên kết riêng, hồ sơ học sinh hoặc thông tin thẻ.',
                  )}{' '}
                  · {note.length}/1000
                </small>
              </label>
              {known && (
                <label className="check">
                  <input name="account" type="checkbox" disabled={busy} />
                  <span>
                    {say(
                      'Include my signed-in account ID so the operator can find my account.',
                      'Gửi kèm mã tài khoản đang đăng nhập để người hỗ trợ tìm đúng tài khoản của tôi.',
                    )}
                  </span>
                </label>
              )}
              <small>
                {say(
                  'The operator can read the message. Keep the private code you get after sending. It works for 30 days.',
                  'Người vận hành sẽ đọc tin nhắn. Hãy giữ mã riêng sau khi gửi để xem phản hồi trong 30 ngày.',
                )}{' '}
                <a href={policyHref('privacy', language)} target="_blank" rel="noreferrer">
                  {say('Privacy', 'Quyền riêng tư')}
                </a>
              </small>
            </>
          )}
          <div>
            <button type="submit" disabled={busy}>
              {busy
                ? say('Please wait…', 'Đang xử lý…')
                : check
                  ? lookup
                  : say('Send request', 'Gửi yêu cầu')}
            </button>
          </div>
        </form>
      )}
      {problem && <p role="alert">{problem}</p>}
    </>
  )
}
const root = document.getElementById('help')
if (root) createRoot(root).render(<App />)
