import type { Language } from './languages'
export const authorId = (id: string): boolean =>
  id === 'purrgress' || /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id)
export const authorEntry = (id: string) => (authorId(id) ? 'author:' + id : undefined)
export function authorKey(entry?: string) {
  const id = entry?.startsWith('author:') ? entry.slice(7) : ''
  return authorId(id) ? id : undefined
}
function base(language: Language) {
  return (
    (process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1' ? '/templates' : location.pathname) +
    '?lang=' +
    language
  )
}
export function personalHubPath(language: Language) {
  return base(language) + '#my-templates'
}
export function authorPath(id: string, language: Language) {
  if (!authorId(id)) throw Error('not_available')
  return base(language) + '#author=' + id
}
export function authorSettingsPath(language: Language) {
  return './?lang=' + language + '&settings=author#account'
}
