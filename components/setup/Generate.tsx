'use client'

import { useLanguage } from '@/components/Language'
import { feedback, type Feedback } from '@/lib/i18n'
import type { Language } from '@/lib/languages'
import { ArrowRight, ChevronDown, Cloud, Laptop } from 'lucide-react'
import { plannerLimits } from '@/lib/planning/limits'
import { platformContext } from '@/lib/planning/context'
import { useEffect, useRef, useState } from 'react'
import type { ProjectPlan } from '@/lib/types'
import type { ProposedDraft } from '@/lib/planning/proposal'
import { database } from '@/lib/cloud/client'
import { validateProjectPlan } from '@/lib/plan-validation'

const units = { people: 'người', periods: 'kỳ', goals: 'mục tiêu', milestones: 'mốc' }
function limitHint(limits: ReturnType<typeof plannerLimits>, tr: import('@/lib/i18n').Translator) {
  const { textExcess, textLimit, groups } = limits
  const notes = []
  if (textExcess > 0) {
    notes.push(
      tr(
        'Rút bớt {0} ký tự để vừa giới hạn {1} ký tự cho ghi chú và trích đoạn.',
        textExcess.toLocaleString(tr.language),
        textLimit.toLocaleString(tr.language),
      ),
    )
  }
  if (groups.length) {
    const list = groups.map(({ key, max }) => `${max} ${tr.message(units[key])}`).join(', ')
    notes.push(tr('AI hỗ trợ tối đa {0} mỗi lần lập kế hoạch.', list))
  }
  return notes.join(' ')
}

const messages: Record<string, string> = {
  ai_limit: 'Bạn đã dùng hết lượt AI tháng này. Vẫn có thể tự chia việc hoặc nhờ AI bên ngoài.',
  ai_off: 'AI của ứng dụng đang tắt.',
  ai_paused: 'Tạm hết lượt AI hôm nay. Vẫn có thể tự chia việc hoặc nhờ AI bên ngoài.',
  unauthorized: 'Phiên đăng nhập đã thay đổi. Mở lại tài khoản trước khi dùng AI của ứng dụng.',
  unverified: 'Xác nhận email để dùng AI của ứng dụng.',
  duplicate_request: 'Đã nhận yêu cầu này. Bạn không cần gửi lại.',
  bad_goal:
    'Vẫn còn mục tiêu chưa có việc tương ứng. Bạn kiểm tra xem có mục tiêu nào trùng nhau không nhé.',
  too_long:
    'Mỗi lần AI có thể xử lý tối đa 6 mục tiêu, 6 mốc, 12 người và 24 kỳ. Nếu đã nằm trong giới hạn, bạn thử rút gọn mô tả và tài liệu.',
  wrong_audience:
    'AI nhầm người nhận bàn giao với người sẽ dùng sản phẩm. Mình chưa áp dụng bản nháp. Ghi rõ cần giao gì cho ai ở mốc cuối rồi thử lại.',
  out_of_scope:
    'AI vẫn đề xuất việc bạn muốn bỏ qua. Ghi rõ cần dừng ở bước nào rồi thử lại, hoặc tự chia việc.',
  unexpected_number:
    'Đề xuất có con số không khớp với thông tin bạn nhập. Hãy ghi rõ số lượng và đơn vị trong từng mốc hoặc tự chia việc.',
  busy: 'Máy đang lập một kế hoạch khác. Bạn thử lại sau ít phút nhé.',
  timeout: 'AI mất quá nhiều thời gian. Thử rút gọn tài liệu hoặc tự chia việc bên dưới.',
  declined: 'AI trên máy chưa lập được kế hoạch này. Bạn có thể sửa mô tả hoặc tự thêm việc.',
  private: 'Nội dung vừa dán có vẻ chứa khóa truy cập. Xóa khóa trước khi thử lại.',
  language: 'Máy này chưa hỗ trợ viết kế hoạch bằng ngôn ngữ đã chọn.',
  unavailable: 'AI trên máy hiện chưa sẵn sàng. Bạn vẫn có thể dùng AI riêng hoặc tự chia việc.',
  duplicate: 'AI đặt trùng tên cho vài việc. Bạn thử ghi rõ kết quả cần có ở từng phần.',
  bad_links:
    'Một việc đang chờ chính nó hoặc chờ việc không có trong dự án. Ghi rõ việc nào cần xong trước rồi thử lại.',
}

type Props = {
  accountId?: string
  base: ProjectPlan | null
  language: Language
  validate: () => ProjectPlan | null
  constraints: string
  excerpts: string
  onDraft: (draft: ProposedDraft) => void
  busy: boolean
  setBusy: (value: boolean) => void
  disabled: boolean
  replace: boolean
}

type Balance = { remaining: number; paused: boolean; busy: boolean }

async function platform(accountId: string, data: object, signal: AbortSignal) {
  const db = await database()
  const {
    data: { session },
  } = await db.auth.getSession()
  if (session?.user.id !== accountId) throw new Error('unauthorized')
  return fetch('/api/platform-plan', {
    method: 'POST',
    cache: 'no-store',
    signal: AbortSignal.any([signal, AbortSignal.timeout('status' in data ? 12000 : 115000)]),
    headers: {
      'Content-Type': 'application/json',
      'X-Tracker-Action': 'draft',
      Authorization: 'Bearer ' + session.access_token,
    },
    body: JSON.stringify(data),
  })
}

export default function Generate({
  accountId,
  base,
  language,
  validate,
  constraints,
  excerpts,
  onDraft,
  busy,
  setBusy,
  disabled,
  replace,
}: Props) {
  const tr = useLanguage()
  const [languages, setLanguages] = useState<string[] | null>(null)
  const [checking, setChecking] = useState(!!accountId)
  const [accountBalance, setBalance] = useState<Balance | null>(null)
  const [useProvider, setUseProvider] = useState(false)
  const [problem, setProblem] = useState<Feedback>('')
  const controller = useRef<AbortController | null>(null)

  useEffect(() => {
    const check = new AbortController()
    if (accountId) {
      platform(accountId, { status: true }, check.signal)
        .then(async (response) => (response.ok ? response.json() : null))
        .then((b) => {
          if (!check.signal.aborted && Number.isSafeInteger(b?.remaining)) setBalance(b)
        })
        .catch(() => {})
        .finally(() => {
          if (!check.signal.aborted) setChecking(false)
        })
    }
    fetch('/api/plan', {
      signal: AbortSignal.any([check.signal, AbortSignal.timeout(9500)]),
      cache: 'no-store',
    })
      .then((r) => r.json())
      .then((result) => {
        if (!check.signal.aborted) setLanguages(Array.isArray(result.languages) ? result.languages : [])
      })
      .catch(() => {
        if (!check.signal.aborted) setLanguages([])
      })
    return () => {
      check.abort()
      controller.current?.abort()
    }
  }, [accountId])
  const local = languages?.includes(language)
  const hosted = !!accountId && !!accountBalance && (!local || useProvider)
  function cancel() {
    controller.current?.abort()
    controller.current = null
    setBusy(false)
  }
  async function draft() {
    if (controller.current || !validate() || !base) return
    const control = new AbortController()
    controller.current = control
    setBusy(true)
    setProblem('')
    try {
      const brief = { base, constraints: constraints.trim(), excerpts: excerpts.trim() }
      const response =
        hosted && accountId
          ? await platform(accountId, { brief, requestId: crypto.randomUUID() }, control.signal)
          : await fetch('/api/plan', {
              method: 'POST',
              signal: AbortSignal.any([control.signal, AbortSignal.timeout(98000)]),
              headers: { 'Content-Type': 'application/json', 'X-Tracker-Action': 'draft' },
              body: JSON.stringify(brief),
            })
      const result = await response.json()
      if (result.error === 'clarify' && typeof result.question === 'string' && !control.signal.aborted) {
        setProblem(feedback('AI cần bạn làm rõ trong phần ghi chú. {0}', result.question))
        return
      }
      if (control.signal.aborted) return
      if (!response.ok) throw new Error(result.error)
      const { plan } = validateProjectPlan(result.plan)
      if (!plan) throw new Error('invalid_output')
      onDraft({
        plan,
        source: hosted ? 'platform' : 'local',
        coverage: Array.isArray(result.coverage) ? result.coverage : [],
        notes: Array.isArray(result.notes)
          ? result.notes.filter((s: unknown) => typeof s === 'string')
          : [],
      })
    } catch (err) {
      if (control.signal.aborted) return
      const code = err instanceof Error ? (err.name === 'TimeoutError' ? 'timeout' : err.message) : ''
      const hostMessage =
        hosted && ['unavailable', 'busy', 'declined'].includes(code)
          ? 'AI của ứng dụng hiện chưa sẵn sàng. Bạn vẫn có thể dùng AI riêng hoặc tự chia việc.'
          : ''
      setProblem(
        hostMessage ||
          (Object.hasOwn(messages, code) && messages[code]) ||
          feedback(
            'Bản AI đề xuất còn lỗi. Thông tin bạn nhập vẫn còn nguyên. Bạn có thể thử lại hoặc tự thêm việc.',
          ),
      )
    } finally {
      if (!control.signal.aborted) {
        controller.current = null
        setBusy(false)
      }
    }
  }

  if (!languages || checking)
    return (
      <p className="microcopy" role="status">
        {tr('Đang kiểm tra AI…')}
      </p>
    )
  if (!local && !hosted)
    return (
      <p className="microcopy">
        {languages.length ? tr.message(messages.language) : tr.message(messages.unavailable)}
      </p>
    )
  const limits = plannerLimits(base, constraints.trim(), excerpts.trim())
  const blocked =
    hosted && accountBalance
      ? accountBalance.paused
        ? tr.message(messages.ai_paused)
        : accountBalance.busy
          ? tr('Đang tạo một kế hoạch khác.')
          : accountBalance.remaining <= 0
            ? tr.message(messages.ai_limit)
            : ''
      : ''
  return (
    <div className="generate-line">
      {!busy && (
        <div className="pt-ai-heading">
          {hosted ? (
            <>
              <Cloud size={17} />
              {tr('AI của ứng dụng')}
            </>
          ) : (
            <>
              <Laptop size={17} />
              {tr('AI trên máy')}
            </>
          )}
        </div>
      )}
      {!busy && local && accountBalance && (
        <div className="engine-choice" role="group" aria-label={tr('Chọn AI')}>
          <button
            type="button"
            aria-pressed={!hosted}
            onClick={() => {
              setUseProvider(false)
              setProblem('')
            }}
          >
            {tr('Trên máy')}
          </button>
          <button
            type="button"
            aria-pressed={hosted}
            onClick={() => {
              setUseProvider(true)
              setProblem('')
            }}
          >
            {tr('Của ứng dụng')}
          </button>
        </div>
      )}
      {busy ? (
        <>
          <div className="draft-working" role="status">
            <span className="working-bars" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
            <span>{tr('Đang chia việc và xếp lịch…')}</span>
          </div>
          <button type="button" className="text-action" onClick={cancel}>
            {tr('Dừng')}
          </button>
        </>
      ) : (
        <>
          <p className="microcopy" role={limits.exceeds ? 'status' : undefined}>
            {blocked ||
              limitHint(limits, tr) ||
              (hosted
                ? (excerpts
                    ? tr(
                        'OpenAI sẽ nhận mô tả, lịch, vai trò, tiêu chí, mốc, ghi chú và trích đoạn đã chọn.',
                      )
                    : tr('OpenAI sẽ nhận mô tả, lịch, vai trò, tiêu chí, mốc và ghi chú.')) +
                  ' ' + tr('Thời gian lưu do dịch vụ nhận dữ liệu quy định.') +
                  ' ' +
                  tr(
                    'Bản nháp hợp lệ dùng 1 lượt. Bạn còn {0} lượt tháng này.',
                    accountBalance?.remaining,
                  )
                : excerpts
                  ? tr(
                      'AI sẽ dùng trích đoạn đã chọn để gợi ý cách giao việc và thứ tự thực hiện. Bạn duyệt trước khi lưu.',
                    )
                  : tr('AI gợi ý ai làm việc gì và theo thứ tự nào. Bạn duyệt trước khi lưu.'))}
            {replace &&
              !blocked &&
              !limits.exceeds &&
              ' ' + tr('Bản mới sẽ thay danh sách việc trong bản nháp này.')}
          </p>
          {hosted && base && !blocked && !limits.exceeds && (
            <details className="pt-ai-data">
              <summary>
                {tr('Dữ liệu gửi đến OpenAI')}
                <ChevronDown size={15} />
              </summary>
              <pre tabIndex={0}>
                {JSON.stringify(
                  platformContext({ base, constraints: constraints.trim(), excerpts: excerpts.trim() }),
                  null,
                  2,
                )}
              </pre>
            </details>
          )}
          {!blocked && (
            <button
              type="button"
              className="primary-action"
              onClick={draft}
              disabled={disabled || limits.exceeds}
            >
              {hosted
                ? tr('Tạo với AI · 1 lượt')
                : replace
                  ? tr('Chia lại với AI')
                  : tr('Nhờ AI chia việc')}{' '}
              <ArrowRight size={16} />
            </button>
          )}
        </>
      )}
      {problem && (
        <p role="alert" className="form-error">
          {tr.message(problem)}
        </p>
      )}
    </div>
  )
}
