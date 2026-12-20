'use client'

import { useLanguage } from '@/components/Language'
import { useSyncExternalStore } from 'react'
import { Monitor, Moon, Sun } from 'lucide-react'
import { APPEARANCES, type Appearance } from '@/lib/themes'

const choices = {
  light: { name: 'Sáng', Icon: Sun },
  dark: { name: 'Tối', Icon: Moon },
  system: { name: 'Hệ thống', Icon: Monitor },
}

const query = '(prefers-color-scheme: dark)'
function subscribe(onChange: () => void) {
  const media = window.matchMedia(query)
  media.addEventListener('change', onChange)
  return () => media.removeEventListener('change', onChange)
}
const preferred = () => window.matchMedia(query).matches
const server = () => false

export function useSystemDark() {
  return useSyncExternalStore(subscribe, preferred, server)
}

type Props = {
  mode: Appearance
  onChange: (mode: Appearance) => void
}

export default function AppearanceSwitcher({ mode, onChange }: Props) {
  const tr = useLanguage()
  return (
    <div className="pt-appearance" role="radiogroup" aria-label={tr('Chế độ màu')}>
      {APPEARANCES.map((value, index) => {
        const { name: source, Icon } = choices[value]
        const name = tr.message(source)
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-label={name}
            title={value === 'system' ? tr('Theo hệ thống') : name}
            aria-checked={mode === value}
            tabIndex={mode === value ? 0 : -1}
            onClick={() => onChange(value)}
            onKeyDown={(event) => {
              if (event.metaKey || event.altKey || event.ctrlKey) return
              const n = APPEARANCES.length
              const step: Record<string, number> = {
                ArrowLeft: (index + n - 1) % n,
                ArrowUp: (index + n - 1) % n,
                ArrowRight: (index + 1) % n,
                ArrowDown: (index + 1) % n,
                Home: 0,
                End: n - 1,
              }
              if (!Object.hasOwn(step, event.key)) return
              event.preventDefault()
              const next = step[event.key]
              onChange(APPEARANCES[next])
              event.currentTarget.parentElement
                ?.querySelectorAll('button')
                [next]?.focus({ preventScroll: true })
            }}
          >
            <Icon size={16} aria-hidden="true" />
            <span>{name}</span>
          </button>
        )
      })}
    </div>
  )
}
