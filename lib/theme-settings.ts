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

// A selected tour coat follows the visitor into setup, including when they
// start from the sample. An ordinary shared demo only dresses that example.
export function carriesTourTheme(screen: string | null | undefined, params: URLSearchParams) {
  if (screen === 'home' && params.get('start') === '1') return true
  if (params.get('trial') !== '1') return false
  return (
    screen === 'home' ||
    screen === 'brief' ||
    screen === 'import' ||
    screen === 'templates' ||
    (screen === 'demo' && params.get('show') !== 'product-hunt')
  )
}

// Match the demo and the tour's explicit create-project link before the
// first paint. Ignore theme parameters on saved boards. Never persist here.
export const themeBootScript = `(()=>{
  const root=document.documentElement
  const tour=root.dataset.page==='tour'
  const query=new URLSearchParams(location.search)
  const themes=${JSON.stringify(THEMES.map((t) => t.id))}
  const hub=(!location.hash && /[/]templates(?:[.]html)?$/.test(location.pathname)) || /^#template=[a-z0-9-]{1,64}$/.test(location.hash)
  const trial=query.get('trial')==='1' && (hub || /^#(home|brief|import|templates)$/.test(location.hash))
  const create=location.hash==='#home'&&query.get('start')==='1'
  const search=tour||location.hash==='#demo'||((trial||create)&&themes.includes(query.get('theme')))?query:new URLSearchParams()
  const read=key=>{if(tour||query.get('temporary')==='1')return null;try{return localStorage.getItem(key)}catch{return null}}
  const pick=(options,value,fallback)=>options.includes(value)?value:fallback
  const modes=${JSON.stringify(APPEARANCES)}
  const theme=pick(themes,search.get('theme'),pick(themes,read('${THEME_KEY}'),'${DEFAULT_THEME}'))
  const mode=pick(modes,search.get('mode'),pick(modes,read('${APPEARANCE_KEY}'),'${DEFAULT_APPEARANCE}'))
  const follow=mode==='system' && window.matchMedia?.('(prefers-color-scheme: dark)').matches
  const dark=${JSON.stringify(Object.keys(DARK_SWATCHES))}.includes(theme)?mode==='dark'||follow:${JSON.stringify(DARK_COATS)}.includes(theme)
  root.dataset.theme=theme
  root.dataset.scheme=dark?'dark':'light'
})()`
