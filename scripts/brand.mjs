import { mkdir, writeFile } from 'node:fs/promises'
import { svgFile, colors, nightColors, formats } from '../brand/purrgress/artwork.mjs'

const folder = 'dist/brand'
await mkdir(folder, { recursive: true })
for (const [scheme, set] of [['light', colors], ['dark', nightColors]]) {
  for (const theme of Object.keys(set)) {
    for (const format of formats) {
      for (const perfect of [false, true]) {
        const filename = [theme, scheme, format, perfect ? 'purrfect' : 'purrgress'].join('-')
        await writeFile(folder + '/' + filename + '.svg', svgFile({ theme, scheme, format, perfect }))
      }
    }
  }
}
await writeFile('app/icon.svg', svgFile({ theme: 'calico-cat', format: 'symbol', small: true }))
console.log('Wrote the app icon and vector artwork to ' + folder)
