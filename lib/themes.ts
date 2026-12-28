export const THEMES = [
  {
    id: 'black-cat',
    name: 'Black Cat',
    style: 'Dark Brutalist',
    font: 'JetBrains Mono / Space Mono',
    swatches: ['#0c0c0c', '#999999', '#ebebeb'],
    avatarSrc: '/theme-cats/blackcat_theme_avatar.webp',
    avatarAlt: 'Mèo đen',
  },
  {
    id: 'tabby-cat',
    name: 'Tabby Cat',
    style: 'Neutral',
    font: 'System UI / Inter',
    swatches: ['#ffffff', '#cecece', '#151515'],
    avatarSrc: '/theme-cats/tabbycat_theme_avatar.webp',
    avatarAlt: 'Mèo mướp bạc',
  },
  {
    id: 'ginger-cat',
    name: 'Ginger Cat',
    style: 'Roasted Ledger',
    font: 'Rethink Sans VN',
    swatches: ['#f8ead0', '#8f5a2a', '#5b341b'],
    avatarSrc: '/theme-cats/gingercat_theme_avatar.webp',
    avatarAlt: 'Mèo cam',
  },
  {
    id: 'white-pearl',
    name: 'White Pearl',
    style: 'Pearl Glass',
    font: 'Rethink Sans VN',
    swatches: ['#edf3fb', '#9ab6e3', '#394f92'],
    avatarSrc: '/theme-cats/whitepearlcat_theme_avatar.webp',
    avatarAlt: 'Mèo trắng',
  },
  {
    id: 'calico-cat',
    name: 'Calico Cat',
    style: 'Tam thể',
    font: 'Rethink Sans VN',
    swatches: ['#fffaf3', '#f28b57', '#302827'],
    avatarSrc: '/theme-cats/calico_theme_avatar.webp',
    avatarAlt: 'Mèo tam thể',
  },
  {
    id: 'russian-blue',
    name: 'Russian Blue',
    style: 'Xanh Nga',
    font: 'Rethink Sans VN',
    swatches: ['#152234', '#b6d8ff', '#bce9c1'],
    avatarSrc: '/theme-cats/russianblue_theme_avatar.webp',
    avatarAlt: 'Mèo Nga xanh',
  },
] as const

export type ThemeId = (typeof THEMES)[number]['id']

// Only the static and hosted builds generate these small menu assets.
export const menuPortrait = (id: ThemeId) => '/theme-cats/menu/' + id + '.webp'
export const DEFAULT_THEME: ThemeId = 'calico-cat'

export function isThemeId(value: string | null | undefined): value is ThemeId {
  return THEMES.some((theme) => theme.id === value)
}

// Appearance changes the materials of a coat, never its public ID or the project.
export const APPEARANCE_KEY = 'progress-tracker:appearance'
export const APPEARANCES = ['light', 'dark', 'system'] as const
export type Appearance = (typeof APPEARANCES)[number]
export type Scheme = Exclude<Appearance, 'system'>
export const DEFAULT_APPEARANCE: Appearance = 'light'
export const DARK_COATS: ThemeId[] = ['black-cat', 'russian-blue']
export const DARK_SWATCHES = {
  'calico-cat': ['#2a2222', '#ffa477', '#fff2df'],
  'tabby-cat': ['#1b1b1b', '#ababab', '#f5f5f5'],
} as const
export function dualCoat(theme: ThemeId): theme is keyof typeof DARK_SWATCHES {
  return Object.hasOwn(DARK_SWATCHES, theme)
}
export function isAppearance(value: string | null | undefined): value is Appearance {
  return APPEARANCES.some((item) => item === value)
}
export function colorScheme(theme: ThemeId, appearance: Appearance, prefersDark: boolean): Scheme {
  if (!dualCoat(theme)) return DARK_COATS.includes(theme) ? 'dark' : 'light'
  return appearance === 'system' ? (prefersDark ? 'dark' : 'light') : appearance
}
