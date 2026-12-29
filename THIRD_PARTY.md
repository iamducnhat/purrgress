# Artwork, type and dependencies

## Purrgress

Purrgress code and accompanying artwork are available under the [Apache License, Version 2.0](./LICENSE) to the extent the contributors hold those rights. Include the [attribution notice](./NOTICE) with distributions. Section 6 covers use of the project name and marks.

Earlier releases retain their original licenses. Keep the separate licenses for the fonts and libraries listed below.

The [wordmark and cat symbol](./brand/purrgress/artwork.mjs) are drawn with vector paths. Run `npm run brand` to regenerate the small app icon and the SVG variants in `dist/brand/`. The README cover uses [the sample book scene](./components/NightCover.tsx) and [the logo animation](./brand/purrgress/motion.mjs). To regenerate it, install `rsvg-convert` and FFmpeg, then run `npm run cover`.

The six transparent [cat portraits](./public/theme-cats) were generated for Purrgress using OpenAI ImageGen from [these text prompts](./docs/assets/portraits.json). They are WebP cutouts. [CatSticker](./components/CatSticker.tsx) draws a colored edge from each alpha channel. Set `STICKER_OUTLINE` to zero for bare portraits, or change that one value for all themes.

## Fonts

The web fonts are served locally. Each carries the SIL Open Font License 1.1.

| Family | Upstream | Included text |
| --- | --- | --- |
| Inter | [Inter](https://github.com/rsms/inter) | [OFL](./public/fonts/licenses/inter.txt) |
| JetBrains Mono | [JetBrains](https://github.com/JetBrains/JetBrainsMono) | [OFL](./public/fonts/licenses/jetbrainsmono.txt) |
| Space Mono | [Space Mono](https://github.com/googlefonts/spacemono) | [OFL](./public/fonts/licenses/spacemono.txt) |
| Rethink Sans VN 2.0 | [Rethink Sans VN v2.000](https://github.com/iamducnhat/rethink-sans-vn/releases/tag/v2.000) | [OFL](./public/fonts/licenses/rethink-sans-vn.txt) |

Rethink Sans VN 2.0 adds Vietnamese marks to [Rethink Sans](https://github.com/hans-thiessen/Rethink-Sans). We ship the original upright and italic variable web fonts. See the [font guide](./scripts/fonts/README.md) for the pinned release, import steps and shaping checks. Keep the OFL text with copies of the fonts.

## Libraries

[package-lock.json](./package-lock.json) pins the dependency tree. The static build copies the license texts for React, React DOM, Scheduler, Lucide React, PDF.js and Tailwind CSS into `out/NOTICE.txt`, along with `out/LICENSE.txt` and the font licenses in `out/fonts/licenses/`. Keep these files in any copy of the web build.

[qrcode.react](https://github.com/zpao/qrcode.react) draws invitation and contact codes. It includes Project Nayuki’s QR Code Generator. [jsQR](https://github.com/cozmo/jsQR) decodes camera frames and images on the device. The browser builds include the dependency licenses in `NOTICE.txt` and retain the bundled generator notice in the JavaScript.

When accounts are enabled, the hosted build includes the license texts for the Supabase client and its bundled dependencies in `dist/hosted/NOTICE.txt`. The [Worker lockfile](hosted/package-lock.json) lists the dependencies of the public server, including the MCP SDK.

Next.js retains its package license. The account sandbox uses separate PostgreSQL, Supabase Auth and PostgREST installations. The downloadable archives contain no database, service executables or AI model weights.
