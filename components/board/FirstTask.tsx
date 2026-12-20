import { useLanguage } from '@/components/Language'
import CatSticker from '@/components/CatSticker'
import { Plus } from 'lucide-react'
import { THEMES, type ThemeId } from '@/lib/themes'

type Props = {
  theme: ThemeId
  period: string
  assignment?: string
  reviewing: boolean
  pending: boolean
  create?: () => void
}

export default function FirstTask({ theme, period, assignment, reviewing, pending, create }: Props) {
  const tr = useLanguage()
  const cat = THEMES.find((item) => item.id === theme) ?? THEMES[1]
  return (
    <section className="pt-first">
      <div className="pt-first-sketch" aria-hidden="true">
        <svg
          viewBox="0 0 164 100"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        >
          <ellipse cx="82" cy="91" rx="77" ry="4" fill="currentColor" stroke="none" opacity=".07" />
          <g transform="rotate(-8 55 51)">
            <rect
              x="17"
              y="18"
              width="89"
              height="65"
              rx="7"
              strokeOpacity=".35"
              fill="var(--surface-muted)"
            />
          </g>
          <g transform="rotate(4 58 52)">
            <rect
              x="25"
              y="23"
              width="90"
              height="65"
              rx="7"
              strokeOpacity=".42"
              fill="var(--pt-paper)"
            />
            <path d="M26 38h88" opacity=".23" />
            <path d="M41 19v9m12-9v9m34-9v9m12-9v9" strokeWidth="3" />
            <rect x="37" y="48" width="9" height="9" rx="2" opacity=".6" />
            <path d="m39 52 2 2 6-7" strokeWidth="2" />
            <path d="M55 52h36" strokeWidth="3" opacity=".55" />
            <rect x="37" y="67" width="9" height="9" rx="2" opacity=".4" />
            <path d="M55 71h27" strokeWidth="3" opacity=".25" />
          </g>
        </svg>
        <CatSticker cat={cat} />
      </div>
      <h2>{create ? tr('Bạn bắt đầu từ đâu?') : tr('Chưa có công việc')}</h2>
      <p>
        {create ? (
          assignment ? (
            tr('Giao việc cho {0} ở {1}.', assignment, period)
          ) : (
            <>
              {tr('Thêm việc đầu tiên vào {0}.', period)}
              {reviewing && ' ' + tr('Bạn cũng có thể tạo dự án trước và thêm việc sau.')}
            </>
          )
        ) : (
          tr('Khi nhóm thêm công việc, bạn sẽ thấy ở đây.')
        )}
      </p>
      {create && (
        <button
          type="button"
          className={reviewing ? 'pt-quiet' : 'primary-action'}
          aria-haspopup="dialog"
          onClick={create}
          disabled={pending}
        >
          <Plus size={16} />
          {tr('Thêm công việc')}
        </button>
      )}
    </section>
  )
}
