'use client'
import { useId, type ReactNode } from 'react'
import { tabHref } from '@/lib/browser-storage'
import { ArrowUpRight, ChevronRight, type LucideIcon } from 'lucide-react'

// One hit area for the same setting, whether reached from a project or an account.
export default function SettingsRow({
  icon: Icon,
  label,
  value,
  restore,
  personal,
  action,
  disabled,
  link,
  children,
}: {
  icon: LucideIcon
  label: string
  value?: string
  restore?: boolean
  personal?: boolean
  action?: () => void
  disabled?: boolean
  link?: string
  children?: ReactNode
}) {
  const id = useId()
  const description = value ? id : undefined
  const inside = (
    <>
      <Icon size={17} />
      <span>{label}</span>
      {value && (
        <small id={id} data-user-content={personal || undefined}>
          {value}
        </small>
      )}
      {children ?? (link ? <ArrowUpRight size={16} /> : <ChevronRight size={15} />)}
    </>
  )
  if (link)
    return (
      <a
        className="pg-pref-row"
        href={tabHref(link)}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={label}
        aria-describedby={description}
      >
        {inside}
      </a>
    )
  if (children) return <label className="pg-pref-row">{inside}</label>
  return (
    <button
      type="button"
      className="pg-pref-row"
      data-start-focus={restore || undefined}
      disabled={disabled}
      aria-label={label}
      aria-describedby={description}
      onClick={action}
    >
      {inside}
    </button>
  )
}
