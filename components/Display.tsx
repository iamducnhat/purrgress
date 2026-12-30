'use client'

import { createContext, useContext, useState, type ReactNode } from 'react'
import { SlidersHorizontal } from 'lucide-react'
import { defaults, changedFields, type Display } from '@/lib/display'
import type { Scope } from '@/lib/preferences'
import type { PreferenceControls } from './usePreferences'
import { useLanguage } from './Language'
import { DisplayDialog } from './DisplayDialog'
import BoardDialog from './board/BoardDialog'
import { BackButton } from './Navigation'

const DisplayContext = createContext<{
  settings: Display
  open: () => void
  openDefaults: () => void
  theme: (scope: Scope) => void
  prefs?: PreferenceControls
}>({
  settings: defaults,
  open: () => {},
  openDefaults: () => {},
  theme: () => {},
})
export const useDisplay = () => useContext(DisplayContext)

export function DisplayProvider({
  children,
  panel,
  setPanel,
  prefs,
  theme,
}: {
  children: ReactNode
  panel: string | null
  setPanel: (value: string | null) => void
  prefs: PreferenceControls
  theme: (scope: Scope) => void
}) {
  const tr = useLanguage()
  const [personal, selectDefault] = useState(false)
  const [previous, setPrevious] = useState<{ key: string; before: Display; after: Display } | null>(
    null,
  )
  // A shared review link cannot target the last board open in this tab.
  // Project suggestions are pasted in its own settings.
  const scope =
    prefs.project && !personal && !panel?.startsWith('#display=') ? 'project' : 'account'
  const project = scope === 'project' ? prefs.project : undefined
  const identity = [prefs.userId, scope, project?.id].join('/')
  const settings = project ? prefs.current : prefs.base
  const revision = prefs.revision(scope)
  function show(asDefault: boolean) {
    selectDefault(asDefault)
    setPanel('')
  }
  function close() {
    setPanel(null)
    selectDefault(false)
  }
  return (
    <DisplayContext.Provider
      value={{
        settings: prefs.current,
        open: () => show(false),
        openDefaults: () => show(true),
        prefs,
        theme,
      }}
    >
      {children}
      {panel !== null &&
        (prefs.ready ? (
          <DisplayDialog
            key={identity + '/' + panel}
            initial={settings}
            suggestion={panel}
            revision={revision}
            previous={
              previous?.key === identity && !changedFields(previous.after, settings).length
                ? previous.before
                : undefined
            }
            dismiss={close}
            location={project?.name}
            sample={project?.sample}
            synced={project ? project.cloud : !!prefs.userId}
            inherited={project ? prefs.base : undefined}
            hasOverride={!!project && !!prefs.custom.layout}
            save={async (next, expected) => {
              const result = await prefs.save(scope, { kind: 'layout', value: next }, expected)
              if (result === 'ok') {
                setPrevious({ key: identity, before: settings, after: next ?? prefs.base })
                close()
              }
              return result
            }}
          />
        ) : (
          <BoardDialog title={tr('Tùy chỉnh bảng')} onClose={close}>
            <div className="pg-pref-loading">
              <BackButton nested onBack={close} />
              <p role="status">
                {prefs.offline ? tr('Chưa tải được cài đặt từ tài khoản.') : tr('Đang tải…')}
              </p>
              <div className="pt-actions">
                <button type="button" className="pt-quiet" onClick={close}>
                  {tr('Đóng')}
                </button>
                {prefs.offline && (
                  <button type="button" className="primary-action" onClick={prefs.refresh}>
                    {tr('Thử lại')}
                  </button>
                )}
              </div>
            </div>
          </BoardDialog>
        ))}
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
