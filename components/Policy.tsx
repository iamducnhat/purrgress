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
  if (mode === 'terms') return a('terms', t('Điều khoản sử dụng'))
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
export function RegistrationTerms() {
  const t = useLanguage()
  return (
    <div className="pg-register-notice">
      <span className="pg-register-age">{t('Nếu chưa đủ 16 tuổi, hãy cùng bố mẹ hoặc người giám hộ đọc điều khoản và xin phép trước khi đăng ký.')}</span>
      <label>
        <input required name="terms" type="checkbox" />
        <span>{t('Tôi đồng ý với điều khoản sử dụng và đã đọc thông báo về quyền riêng tư.')}</span>
      </label>
      <PolicyLinks mode="register" />
    </div>
  )
}
