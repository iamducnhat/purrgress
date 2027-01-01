'use client'
import { useLanguage } from './Language'
import { policyHref } from '@/lib/policy'

export function PolicyLinks({
  mode = 'compact',
}: {
  mode?: 'compact' | 'account' | 'report' | 'billing' | 'privacy' | 'register' | 'terms'
}) {
  const t = useLanguage()
  if (process.env.NEXT_PUBLIC_PURRGRESS_HOSTED !== '1') return null
  const a = (key: Parameters<typeof policyHref>[0], label: string, extra = '') => (
    <a
      className="pt-link"
      target="_blank"
      rel="noopener noreferrer"
      href={policyHref(key, t.language) + extra}
    >
      {label}
    </a>
  )
  if (mode === 'compact') return a('privacy', t('Điều khoản và quyền riêng tư'))
  if (mode === 'terms') return a('terms', t('Điều khoản'))
  return (
    <span className="pg-policy-links">
      {mode === 'billing'
        ? a('refunds', t('Hủy gói và hoàn tiền'))
        : mode === 'report'
          ? a('help', t('Báo vấn đề'), '?topic=report')
          : mode === 'privacy'
            ? a('help', t('Yêu cầu về dữ liệu'), '?topic=data')
            : a('terms', t('Điều khoản sử dụng'))}
      {mode !== 'billing' && a('privacy', t('Quyền riêng tư'))}
      {mode === 'billing' && a('terms', t('Điều khoản sử dụng'))}
      {mode === 'account' && (
        <>
          {a('security', t('Bảo mật'))}
          {a('help', t('Hỗ trợ'))}
        </>
      )}
    </span>
  )
}
export function RegistrationTerms({
  accepted,
  error = false,
  change,
}: {
  accepted?: boolean
  error?: boolean
  change?: (checked: boolean) => void
}) {
  const t = useLanguage()
  // Each locale controls the grammar of the consent sentence. The two links
  // are real destinations and can't change the unchecked consent themselves.
  const consent = t('Tôi đồng ý với {0} và đã đọc {1}.')
    .split(/(\{[01]\})/g)
    .map((part) => {
      if (part !== '{0}' && part !== '{1}') return part
      const terms = part === '{0}'
      return (
        <a
          key={part}
          target="_blank"
          rel="noopener noreferrer"
          href={policyHref(terms ? 'terms' : 'privacy', t.language)}
        >
          {terms ? t('điều khoản') : t('chính sách riêng tư')}
        </a>
      )
    })
  return (
    <div className="pg-register-notice">
      <label>
        <input
          required
          name="terms"
          type="checkbox"
          checked={accepted}
          onChange={(e) => change?.(e.currentTarget.checked)}
        />
        <span>{consent}</span>
      </label>
      {!(accepted && error) && (
        <span className="pg-register-age">
          {t('Dưới 16 tuổi? Hãy đọc cùng cha mẹ hoặc người giám hộ và xin phép.')}
        </span>
      )}
    </div>
  )
}
