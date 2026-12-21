# Artwork, type and dependencies

## Purrgress

The [MITNC-1.0 license](./LICENSE) covers the project code and the artwork supplied with it to the extent the contributor can grant those rights. Keep the separate licenses below with the components they cover.

The [wordmark and cat symbol](./brand/purrgress/artwork.mjs) are drawn with vector paths. Run `npm run brand` to regenerate the small app icon and the SVG variants in `dist/brand/`. The README cover uses [the sample book scene](./components/NightCover.tsx) and [the logo animation](./brand/purrgress/motion.mjs). To regenerate it, install `rsvg-convert` and FFmpeg, then run `npm run cover`.

The six transparent [cat portraits](./public/theme-cats) were generated for Purrgress using OpenAI ImageGen from [these text prompts](./docs/assets/portraits.json). They are WebP cutouts. [CatSticker](./components/CatSticker.tsx) draws a colored edge from each alpha channel. Set `STICKER_OUTLINE` to zero for bare portraits, or change that one value for all themes.

## Fonts

The web fonts are served locally. Each carries the SIL Open Font License 1.1.

| Family | Upstream | Included text |
| --- | --- | --- |
| Inter | [Inter](https://github.com/rsms/inter) | [OFL](./public/fonts/licenses/inter.txt) |
| JetBrains Mono | [JetBrains](https://github.com/JetBrains/JetBrainsMono) | [OFL](./public/fonts/licenses/jetbrainsmono.txt) |
| Space Mono | [Space Mono](https://github.com/googlefonts/spacemono) | [OFL](./public/fonts/licenses/spacemono.txt) |
| Rethink Sans VN Purrgress | [Rethink Sans](https://github.com/google/fonts/tree/456eaf569d256a8c35acff67b2e003e518bacc04/ofl/rethinksans) | [OFL](./public/fonts/licenses/rethink-sans-vn.txt) |

The Vietnamese cuts use Rethink Sans and paths in [the build script](./scripts/fonts/build.py). See the [font guide](./scripts/fonts/README.md) for the exact source, tool versions and shaping checks. Keep the OFL text with copies of the fonts.

## Libraries

[package-lock.json](./package-lock.json) pins the dependency tree. The static build copies the license texts for React, React DOM, Scheduler, Lucide React, PDF.js and Tailwind CSS into `out/NOTICE.txt`, along with `out/LICENSE.txt` and the font licenses in `out/fonts/licenses/`. Keep these files in any copy of the web build.

Next.js and the optional Supabase client retain their package licenses. The account sandbox uses separate PostgreSQL, Supabase Auth and PostgREST installations. The downloadable archives contain no database, service executables or AI model weights.
