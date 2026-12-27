'use client'

import {
  createContext,
  useContext,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react'
import { SlidersHorizontal } from 'lucide-react'
import { defaults, displayKey, displayText, savedDisplay, type Display } from '@/lib/display'
import { useLanguage } from './Language'
import { DisplayDialog } from './DisplayDialog'

const DisplayContext = createContext<{ settings: Display; open: () => void }>({
  settings: defaults,
  open: () => {},
})
export const useDisplay = () => useContext(DisplayContext)
const updateEvent = 'purrgress:display-change'
function subscribe(refresh: () => void) {
  const storage = (event: StorageEvent) => {
    if (!event.key || event.key === displayKey) refresh()
  }
  window.addEventListener('storage', storage)
  window.addEventListener(updateEvent, refresh)
  return () => {
    window.removeEventListener('storage', storage)
    window.removeEventListener(updateEvent, refresh)
  }
}
function snapshot() {
  try {
    return localStorage.getItem(displayKey)
  } catch {
    return null
  }
}
const server = () => null
export function DisplayProvider({
  children,
  panel,
  setPanel,
}: {
  children: ReactNode
  panel: string | null
  setPanel: (panel: string | null) => void
}) {
  const raw = useSyncExternalStore(subscribe, snapshot, server)
  const settings = useMemo(() => savedDisplay(raw), [raw])
  const [previous, setPrevious] = useState<{ saved: string; value: Display } | null>(null)
  const context = useMemo(() => ({ settings, open: () => setPanel('') }), [settings, setPanel])
  return (
    <DisplayContext.Provider value={context}>
      {children}
      {panel !== null && (
        <DisplayDialog
          key={panel}
          initial={settings}
          suggestion={panel}
          revision={raw}
          previous={previous?.saved === raw ? previous.value : undefined}
          dismiss={() => setPanel(null)}
          save={(next, revision) => {
            if (snapshot() !== revision) return 'stale'
            try {
              const text = displayText(next)
              localStorage.setItem(displayKey, text)
              if (snapshot() !== text) return 'failed'
              setPrevious({ saved: text, value: settings })
              window.dispatchEvent(new Event(updateEvent))
              setPanel(null)
              return 'ok'
            } catch {
              return 'failed'
            }
          }}
        />
      )}
    </DisplayContext.Provider>
  )
}
export function DisplayButton() {
  const tr = useLanguage()
  const { open } = useDisplay()
  return (
    <button
      type="button"
      className="pg-display-button pt-ghost"
      aria-label={tr('Tùy chỉnh bảng')}
      title={tr('Tùy chỉnh bảng')}
      aria-haspopup="dialog"
      onClick={open}
    >
      <SlidersHorizontal size={18} />
    </button>
  )
}
