import { DEFAULT_THEME, THEMES, DARK_SWATCHES, dualCoat, APPEARANCES, type ThemeId } from '@/lib/themes'
import { presetNames, views } from '@/lib/display'
import { type Template } from '@/lib/templates'
import { useLanguage } from '../Language'
import { layoutNames, viewName } from '../display-text'

type Look = NonNullable<Template['appearance']>
const standard: Look = { theme: DEFAULT_THEME, mode: 'system', preset: 'balanced', view: 'auto' }
export function SuggestedLook({
  look,
  checked,
  change,
}: {
  look?: Look
  checked: boolean
  change: (on: boolean) => void
}) {
  const t = useLanguage()
  if (!look) return null
  const item = THEMES.find((c) => c.id === look.theme)!
  const palette =
    dualCoat(look.theme) && look.mode === 'dark' ? DARK_SWATCHES[look.theme] : item.swatches
  return (
    <label className="hub-look">
      <input type="checkbox" checked={checked} onChange={(e) => change(e.target.checked)} />
      <span>
        {t('Dùng giao diện này cho dự án mới')}
        <small>
          <i aria-hidden>
            {palette.map((c) => (
              <b key={c} style={{ background: c }} />
            ))}
          </i>
          {item.name} · {t(layoutNames[look.preset])} · {viewName(look.view, t)}
        </small>
      </span>
    </label>
  )
}
export function EditLook({ doc, change }: { doc: Template; change: (next: Template) => void }) {
  const t = useLanguage()
  if (doc.kind !== 'project') return null
  const a = doc.appearance
  const patch = (info: Partial<Look>) =>
    change({ ...doc, appearance: { ...(a ?? standard), ...info } })
  return (
    <div className="hub-formula hub-paper">
      <label className="hub-consent">
        <input
          type="checkbox"
          checked={!!a}
          onChange={(e) => {
            const next = { ...doc }
            if (e.target.checked) next.appearance = standard
            else delete next.appearance
            change(next)
          }}
        />
        {t('Gợi ý giao diện cho người dùng mẫu')}
      </label>
      {a && (
        <>
          <div className="hub-edit-pair">
            <label className="field">
              <span>{t('Chọn giao diện')}</span>
              <select value={a.theme} onChange={(e) => patch({ theme: e.target.value as ThemeId })}>
                {THEMES.map((coat) => (
                  <option key={coat.id} value={coat.id}>
                    {coat.name}
                  </option>
                ))}
              </select>
            </label>
            {dualCoat(a.theme) && (
              <label className="field">
                <span>{t('Chế độ màu')}</span>
                <select
                  value={a.mode}
                  onChange={(e) => patch({ mode: e.target.value as Look['mode'] })}
                >
                  {APPEARANCES.map((mode) => (
                    <option key={mode} value={mode}>
                      {t(mode === 'light' ? 'Sáng' : mode === 'dark' ? 'Tối' : 'Hệ thống')}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label className="field">
              <span>{t('Tùy chỉnh bảng')}</span>
              <select
                value={a.preset}
                onChange={(e) => patch({ preset: e.target.value as Look['preset'] })}
              >
                {presetNames.map((v) => (
                  <option key={v} value={v}>
                    {t(layoutNames[v])}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>{t('Mở dự án bằng')}</span>
              <select
                value={a.view}
                onChange={(e) => patch({ view: e.target.value as Look['view'] })}
              >
                {(['auto', ...views] as const).map((v) => (
                  <option key={v} value={v}>
                    {viewName(v, t)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <small>{t('Người dùng mẫu tự chọn có áp dụng cho dự án mới hay không.')}</small>
        </>
      )}
    </div>
  )
}
