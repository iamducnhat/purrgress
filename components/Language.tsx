'use client'

import { browserStorage, temporaryTab } from '@/lib/browser-storage'
import { temporaryLabels } from '@/lib/session-labels'
import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react'
import { Globe2 } from 'lucide-react'
import {
  browserLanguage,
  isLanguage,
  LANGUAGES,
  LANGUAGE_KEY,
  LANGUAGE_NAMES,
  type Language,
} from '@/lib/languages'
import { translator, type Translator } from '@/lib/i18n'

const Context = createContext<{
  tr: Translator
  select: (language: Language) => void
  follow: (value?: Language) => void
} | null>(null)
const subscribe = () => () => {}
const serverLanguage = () => 'en' as const

export function LanguageProvider({ children }: { children: ReactNode }) {
  const initial = useSyncExternalStore(subscribe, browserLanguage, serverLanguage)
  const [selected, setSelected] = useState<Language>()
  const [synced, follow] = useState<Language>()
  const language = synced ?? selected ?? initial
  const tr = useMemo(() => translator(language, temporaryTab ? temporaryLabels : undefined), [language])
  const select = useCallback((next: Language) => {
    setSelected(next)
    try {
      browserStorage().setItem(LANGUAGE_KEY, next)
    } catch {
      // A private tab can still switch languages in memory.
    }
    const url = new URL(location.href)
    if (url.searchParams.has('lang')) {
      url.searchParams.set('lang', next)
      window.history.replaceState(window.history.state, '', url)
    }
  }, [])
  const value = useMemo(() => ({ tr, select, follow }), [tr, select])
  useLayoutEffect(() => {
    document.documentElement.lang = language
    const description = document.querySelector('meta[name="description"]')
    description?.setAttribute(
      'content',
      tr('Lên kế hoạch và theo dõi công việc cho cá nhân và nhóm nhỏ.'),
    )
  }, [language, tr])
  return <Context.Provider value={value}>{children}</Context.Provider>
}

export function useLanguage() {
  const value = useContext(Context)
  if (!value) throw Error('Missing LanguageProvider')
  return value.tr
}

// Restoring a signed-in language must not replace the guest's language on a shared device.
export function useAccountLanguage(language?: Language) {
  const follow = useContext(Context)?.follow
  useLayoutEffect(() => {
    follow?.(language)
  }, [language, follow])
}

export function LanguagePicker({
  onSelect,
  disabled = false,
}: { onSelect?: (language: Language) => void; disabled?: boolean } = {}) {
  const tr = useLanguage()
  const context = useContext(Context)
  const label = tr('Ngôn ngữ giao diện')
  return (
    <label className="pg-language" title={label + ' · ' + LANGUAGE_NAMES[tr.language]}>
      <Globe2 size={16} aria-hidden="true" />
      <span aria-hidden="true">{tr.language.slice(0, 2).toUpperCase()}</span>
      <select
        value={tr.language}
        disabled={disabled}
        aria-label={label}
        onChange={(event) => {
          const next = event.currentTarget.value
          if (isLanguage(next)) {
            if (onSelect) onSelect(next)
            else context?.select(next)
          }
        }}
      >
        {LANGUAGES.map((tag) => (
          <option lang={tag} key={tag} value={tag}>
            {LANGUAGE_NAMES[tag]}
          </option>
        ))}
      </select>
    </label>
  )
}
