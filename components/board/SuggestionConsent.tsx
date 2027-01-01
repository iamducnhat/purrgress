'use client'

import { policyHref } from '@/lib/policy'
import { useLanguage } from '../Language'
import FocusPanel from './FocusPanel'

// The account switch enables future requests too. Keep the pending query
// in the finder until the user has decided whether to send it.
export default function SuggestionConsent({
  cancel,
  allow,
}: {
  cancel: () => void
  allow: () => void
}) {
  const t = useLanguage()
  return (
    <FocusPanel title={t('Gợi ý bằng AI')} close={cancel}>
      <div className="pg-ai-choice">
        <p>
          {t(
            'Khi bật, câu tìm kiếm được gửi cho Nace AI khi bạn ngừng gõ. Thời gian lưu theo chính sách của họ.',
          )}
        </p>
        <a
          className="pt-link"
          href={policyHref('privacy', t.language) + '#section-5'}
          target="_blank"
          rel="noopener noreferrer"
        >
          {t('Quyền riêng tư')}
        </a>
        <div>
          <button type="button" className="pt-ghost" data-start-focus onClick={cancel}>
            {t('Hủy')}
          </button>
          <button type="button" className="pt-ghost" onClick={allow}>
            {t('Cho phép')}
          </button>
        </div>
      </div>
    </FocusPanel>
  )
}
