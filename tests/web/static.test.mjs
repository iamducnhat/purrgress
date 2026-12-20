import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs'
import { join } from 'node:path'

const read = (p) => readFileSync(join('out', p), 'utf8')
const files = readdirSync('out', { recursive: true, encoding: 'utf8' })
const entries = files.filter(f => f.endsWith('.js'))
const html = read('index.html')

test('both root and project subpaths load relative resources including fonts', () => {
  const refs = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map(m => m[1])
  assert.ok(refs.length >= 4)
  const sheet = read(refs.find(ref => ref.endsWith('.css')))
  for (const m of sheet.matchAll(/url\((?:"([^"]+)"|'([^']+)'|([^)]*))\)/g)) {
    const address = m[1] ?? m[2] ?? m[3]
    if (!address.startsWith('data:')) refs.push(address)
  }
  assert.ok(refs.filter(ref => ref.endsWith('.woff2')).length >= 7)
  for (const prefix of ['/', '/purrgress/', '/team/board/']) {
    for (const ref of refs) {
      const url = new URL(ref, 'https://example.org' + prefix)
      assert.equal(url.origin, 'https://example.org')
      assert.ok(url.pathname.startsWith(prefix), ref)
      assert.ok(existsSync(join('out', url.pathname.slice(prefix.length))), ref)
    }
  }
})

test('public package excludes private configuration, API calls, service client and source maps', () => {
  assert.ok(entries.length >= 2)
  for (const f of files) {
    assert.doesNotMatch(f, /(?:^|\/)(?:\.env|\.git|\.local|reference|api|node_modules|supabase|\.next)|\.map$/)
    assert.ok(!statSync(join('out', f)).isSymbolicLink())
  }
  for (const f of entries) {
    assert.doesNotMatch(read(f), /\/api\/(?:plan|proposals|platform-plan)|TRACKER_PLATFORM_|process\.env\b|sb_publishable_|@supabase\/|\.supabase\.co\b|\/Users\/[^/]+\//)
  }
  assert.match(html, /Content-Security-Policy/)
  assert.match(html, /no-referrer/)
  assert.match(html, /<html lang="en"/)
  assert.match(html, /<noscript>Enable JavaScript to open Purrgress\.<\/noscript>/)
  assert.ok(read('NOTICE.txt').includes('lucide-react'))
  assert.ok(read('LICENSE.txt').includes('Nguyen Duc Nhat'))
  assert.deepEqual(readFileSync('out/pdf.worker.min.mjs'), readFileSync('node_modules/pdfjs-dist/build/pdf.worker.min.mjs'))
  assert.deepEqual(readFileSync('app/icon.svg'), readFileSync('out/icon.svg'))
  assert.equal(files.filter(f => f.endsWith('.webp')).length, 6)
})
