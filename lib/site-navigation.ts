// These are the public addresses. An editor uses only a fragment and an
// opaque history entry, so names and shared project IDs never enter the URL.
export const sections = [
  'book',
  'tour',
  'watch',
  'cats',
  'practice',
  'features',
  'people',
  'changes',
  'planning',
  'everyday',
  'hosting',
  'roadmap',
  'plans',
] as const
export type SitePage = 'home' | 'projects' | 'pricing' | 'templates'

export function homeSection(hash: string) {
  return sections.find((id) => hash === '#' + id)
}

export function pageAt(path: string): SitePage {
  const name = /\/(projects|pricing|templates)(?:\.html)?\/?$/.exec(path)?.[1]
  return (name as SitePage | undefined) ?? 'home'
}

export function pagePath(page: SitePage, path: string, files: boolean, fileOrigin = false) {
  const base = path.replace(/\/(?:index|tour|projects|pricing|templates)(?:\.html)?\/?$/, '/')
  const parent = base.endsWith('/') ? base : base.slice(0, base.lastIndexOf('/') + 1)
  return (
    parent +
    (page === 'home' ? (files && fileOrigin ? 'index.html' : '') : page + (files ? '.html' : ''))
  )
}

// Only the example board can carry its public exercises in the address.
// A new project, account page or price sheet must not inherit a trial or a
// one-time invite, report, signup, or billing parameter from a previous route.
export const practiceKeys = [
  'theme',
  'mode',
  'trial',
  'paper',
  'permission',
  'lesson',
  'book',
  'samplePrint',
  'votes',
  'sampleReport',
  'captions',
  'withReview',
  'shift',
] as const
export function routeSearch(screen: string, search: string) {
  const params = new URLSearchParams(search)
  const keep = new URLSearchParams()
  for (const [name, value] of params) {
    if (
      (name === 'temporary' && value === '1') ||
      (name === 'lang' && /^(?:en|vi|ja|ko|zh-Hans|fr|es|pt)$/.test(value)) ||
      (screen === 'home' &&
        practiceKeys.some((k) => k === name) &&
        (name !== 'book' || value === 'workload') &&
        /^[a-z0-9,._-]{1,96}$/i.test(value)) ||
      (screen === 'demo' && name === 'show' && value === 'product-hunt') ||
      (screen === 'import' && name === 'focus' && value === 'mcp')
    )
      keep.set(name, value)
  }
  return keep.size ? '?' + keep : ''
}

export function legacyTour(page: URL) {
  if (page.searchParams.get('view') === 'roadmap') return
  const home = new URL(pagePath('home', page.pathname, true, page.protocol === 'file:'), page)
  home.search = routeSearch('home', page.search)
  if (home.searchParams.has('theme')) home.searchParams.set('trial', '1')
  home.hash = homeSection(page.hash) || 'tour'
  return home.href
}
