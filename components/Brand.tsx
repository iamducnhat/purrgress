import { useLayoutEffect, useMemo, useRef } from 'react'
import { artwork } from '@/brand/purrgress/artwork.mjs'
import { play } from '@/brand/purrgress/motion.mjs'
import type { Finish } from '@/brand/purrgress/sample.mjs'
import type { ThemeId, Scheme } from '@/lib/themes'

export type Celebration = { kind: Finish; board: string }
type BrandProps = {
  scheme: Scheme
  theme: ThemeId
  perfect: boolean
  cue: Celebration | null
}

// Only bundled geometry and palette values enter this SVG. Project titles stay in text nodes.
function Part({ theme, scheme, perfect, cue, format }: BrandProps & { format: 'symbol' | 'wordmark' }) {
  const ref = useRef<HTMLSpanElement>(null)
  const hold = perfect && !cue
  const svg = useMemo(
    () => ({ __html: artwork({ theme, scheme, format, live: true, perfect: hold }) }),
    [theme, scheme, format, hold],
  )
  useLayoutEffect(() => {
    if (cue && ref.current) return play(ref.current, cue.kind, perfect)
  }, [cue, svg, perfect])
  return (
    <span
      ref={ref}
      aria-hidden="true"
      className={format === 'symbol' ? 'pg-art pg-badge' : 'pg-art'}
      dangerouslySetInnerHTML={svg}
    />
  )
}

export function BrandMark({ theme, scheme }: Pick<BrandProps, 'theme' | 'scheme'>) {
  return <Part theme={theme} scheme={scheme} perfect={false} cue={null} format="symbol" />
}

export default function Brand(props: BrandProps) {
  return (
    <>
      <Part {...props} format="symbol" />
      <strong><Part {...props} format="wordmark" /></strong>
    </>
  )
}
