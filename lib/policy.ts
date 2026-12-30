import { temporaryTab } from './browser-storage.ts'

export const termsVersion = '2026-12-28'
export const policyHref = (
  page: 'terms' | 'privacy' | 'security' | 'help' | 'refunds',
  language: string,
  temporary = temporaryTab,
) => '/' + page + (language === 'vi' ? '-vi' : '') + (temporary ? '-tab' : '')
