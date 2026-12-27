export const termsVersion = '2026-12-28'
export const policyHref = (
  page: 'terms' | 'privacy' | 'security' | 'help' | 'refunds',
  language: string,
) => '/' + page + (language === 'vi' ? '-vi' : '')
