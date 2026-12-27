import { useId } from 'react'
import { menuPortrait, type THEMES, type ThemeId } from '@/lib/themes'

type Portrait = (typeof THEMES)[number]
type Cut = { ink: string; centerX: number; centerY: number; height: number }

// The WebPs contain only fur and alpha. Use the visible subject bounds in the
// 1254px originals so the cats stand on the same baseline in every context.
const cuts: Record<ThemeId, Cut> = {
  'black-cat':    { ink: '#111113', centerX: 612, centerY: 617, height: 1136 },
  'tabby-cat':    { ink: '#686868', centerX: 655, centerY: 624, height: 1171 },
  'ginger-cat':   { ink: '#f7bb59', centerX: 640, centerY: 620, height: 1104 },
  'white-pearl':  { ink: '#b6c8eb', centerX: 595, centerY: 622, height: 1166 },
  'calico-cat':   { ink: '#f48753', centerX: 651, centerY: 617, height: 1125 },
  'russian-blue': { ink: '#8ab4df', centerX: 611, centerY: 610, height: 1148 },
}
export const STICKER_OUTLINE = 3.3 // units on the shared 100 × 100 canvas

export function portraitUrl(item: Portrait) {
  return process.env.NEXT_PUBLIC_PURRGRESS_STATIC === '1' ? '.' + item.avatarSrc : item.avatarSrc
}

export default function CatSticker({
  cat, className = '', outline = STICKER_OUTLINE, compact = false,
}: { cat: Portrait; className?: string; outline?: number; compact?: boolean }) {
  const src = compact && process.env.NEXT_PUBLIC_PURRGRESS_STATIC === '1'
    ? '.' + menuPortrait(cat.id)
    : portraitUrl(cat)
  const id = 'coat-' + useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const { ink, centerX, centerY, height } = cuts[cat.id]
  const scale = 76 / height
  return (
    <svg
      className={'cat-sticker ' + className}
      width="100" height="100" viewBox="0 0 100 100"
      aria-hidden="true" focusable="false"
    >
      <defs>
        {/* Blur just the silhouette, then threshold it to round the cut line.
            The original photo sits above the ink and never passes through a blur. */}
        <filter id={id} x="0" y="0" width="100" height="100"
          filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
          <feGaussianBlur in="SourceAlpha" stdDeviation={outline / 1.33} />
          <feComponentTransfer result="mask">
            <feFuncA type="linear" slope="16" intercept="-1" />
          </feComponentTransfer>
          <feFlood floodColor={ink} />
          <feComposite in2="mask" operator="in" />
          <feMerge><feMergeNode /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
      </defs>
      <image
        href={src}
        filter={outline ? 'url(#' + id + ')' : undefined}
        x={50 - centerX * scale} y={50 - centerY * scale}
        width={1254 * scale} height={1254 * scale}
      />
    </svg>
  )
}
