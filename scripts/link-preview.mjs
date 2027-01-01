import { PUBLIC_SITE } from '../lib/public-links.ts'

// Social crawlers read the static HTML. Keep the card in sync across the
// app shell, translated guides, free tools and the GitHub Pages copy.
export function previewMeta(lang = 'en') {
  const cover = PUBLIC_SITE + 'purrgress-hanoi.jpg'
  const alt =
    lang === 'vi'
      ? 'Purrgress. Một chú mèo quàng khăn đỏ nhìn đoàn tàu qua cầu Long Biên dưới trăng.'
      : 'Purrgress. A cat in a red scarf watches a train cross Long Bien Bridge in Hanoi by moonlight.'
  return [
    '<meta property="og:image" content="' + cover + '">',
    '<meta property="og:image:type" content="image/jpeg">',
    '<meta property="og:image:width" content="1200">',
    '<meta property="og:image:height" content="630">',
    '<meta property="og:image:alt" content="' + alt + '">',
    '<meta name="twitter:card" content="summary_large_image">',
    '<meta name="twitter:image" content="' + cover + '">',
    '<meta name="twitter:image:alt" content="' + alt + '">',
  ]
}
