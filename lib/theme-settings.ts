import { THEME_KEY } from './library.ts'
import {
  APPEARANCES,
  APPEARANCE_KEY,
  DARK_COATS,
  DARK_SWATCHES,
  DEFAULT_APPEARANCE,
  DEFAULT_THEME,
  THEMES,
  dualCoat,
  type ThemeId,
  type Appearance,
} from './themes.ts'

export type ThemeChoice = { theme: ThemeId; mode: Appearance }

// Keep the original plain theme ID readable by older installations.
// A storage error must not commit only half of a change.
export function saveThemeChoice(
  storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>,
  choice: ThemeChoice,
) {
  const before = storage.getItem(APPEARANCE_KEY)
  const changeMode = dualCoat(choice.theme) && choice.mode !== (before ?? DEFAULT_APPEARANCE)
  if (changeMode) storage.setItem(APPEARANCE_KEY, choice.mode)
  try {
    storage.setItem(THEME_KEY, choice.theme)
  } catch (error) {
    if (changeMode) {
      if (before === null) storage.removeItem(APPEARANCE_KEY)
      else storage.setItem(APPEARANCE_KEY, before)
    }
    throw error
  }
}

// Run before the first paint, including while React hydrates. Only the demo
// route accepts transient URL overrides. Nothing here writes to storage.
export const themeBootScript = `(()=>{
  const root=document.documentElement
  const search=location.hash==='#demo'?new URLSearchParams(location.search):new URLSearchParams()
  const read=key=>{try{return localStorage.getItem(key)}catch{return null}}
  const pick=(options,value,fallback)=>options.includes(value)?value:fallback
  const themes=${JSON.stringify(THEMES.map((t) => t.id))}
  const modes=${JSON.stringify(APPEARANCES)}
  const theme=pick(themes,search.get('theme'),pick(themes,read('${THEME_KEY}'),'${DEFAULT_THEME}'))
  const mode=pick(modes,search.get('mode'),pick(modes,read('${APPEARANCE_KEY}'),'${DEFAULT_APPEARANCE}'))
  const follow=mode==='system' && window.matchMedia?.('(prefers-color-scheme: dark)').matches
  const dark=${JSON.stringify(Object.keys(DARK_SWATCHES))}.includes(theme)?mode==='dark'||follow:${JSON.stringify(DARK_COATS)}.includes(theme)
  root.dataset.theme=theme
  root.dataset.scheme=dark?'dark':'light'
})()`
