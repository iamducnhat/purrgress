import type { Scheme, ThemeId } from '../../lib/themes'
export function artwork(options: {
  theme: ThemeId
  scheme: Scheme
  format: 'symbol' | 'wordmark'
  perfect: boolean
  live: boolean
}): string
