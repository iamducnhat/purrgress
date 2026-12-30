import { createHash } from 'node:crypto'
import { PUBLIC_SITE } from '../lib/public-links.ts'

// Only the public HTTPS root can reach this document on the apex. Run before
// boot or module loads. Do not put a query, hash, request header or origin into
// the generated markup. A text reader gets the same HTML as a browser.
export const canonicalHome = "if(location.hostname==='purrgress.app'&&location.pathname==='/')location.replace('" +
  PUBLIC_SITE + "'+location.search+location.hash)"
export const homeHash = "'sha256-" + createHash('sha256').update(canonicalHome).digest('base64') + "'"
