import { homeHash } from '../../scripts/canonical-home.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createWorker } from '../handler.mjs'
import { help } from '../help.mjs'
const root = 'https://www.purrgress.app'
const req = {
  op: 'create',
  topic: 'data',
  language: 'vi',
  note: 'Could I export a board?',
  account: false,
}
const post = (data, extra = {}) =>
  new Request(root + '/api/help', {
    method: 'POST',
    headers: { Origin: root, 'Content-Type': 'application/json', ...extra },
    body: JSON.stringify(data),
  })
const limit = { limit: async () => ({ success: true }) }
const token = 'b'.repeat(43)
test('help blocks cross-origin and oversized payloads and does not collect free text in usage totals', async () => {
  const w = createWorker({})
  let count = 0
  const env = {
    REQUESTS: limit,
    PROPOSALS: limit,
    HELP: {
      create: async (d) => {
        count++
        assert.deepEqual(d, {
          actor: null,
          topic: req.topic,
          language: req.language,
          note: req.note,
        })
        return { id: 'ticket', token, expires: 42 }
      },
      lookup: async (t) =>
        t === token
          ? {
              id: 'ticket',
              topic: 'data',
              created: 1,
              expires: 42,
              answered: 2,
              response: 'Hello',
              actor: 'private',
              request: 'untrusted',
            }
          : { error: 404 },
    },
  }
  const call = (body, h) => w.fetch(post(body, h), env)
  assert.equal((await call(req, { Origin: 'https://site.invalid' })).status, 403)
  assert.equal((await call(req, { Authorization: 'Bearer forged' })).status, 400)
  assert.equal((await call({ ...req, actor: '1' })).status, 400)
  assert.equal((await call({ ...req, note: 'x'.repeat(1001) })).status, 400)
  assert.equal((await call({ ...req, note: 'x'.repeat(8192) })).status, 413)
  assert.equal((await call({ ...req, account: true })).status, 401)
  assert.equal((await call({ op: 'reply' })).status, 400)
  assert.equal((await call({ op: 'list' })).status, 400)
  assert.equal(count, 0)
  const created = await call(req)
  assert.deepEqual(await created.json(), { token, expires: 42, id: 'ticket' })
  assert.equal(count, 1)
  const read = await call({ op: 'read', token })
  assert.match(read.headers.get('cache-control'), /no-store/)
  assert.deepEqual(await read.json(), {
    id: 'ticket',
    topic: 'data',
    created: 1,
    expires: 42,
    answered: 2,
    response: 'Hello',
  })
  assert.equal((await call({ op: 'read', token: 'a'.repeat(43) })).status, 404)
  assert.equal((await call({ op: 'read', token: 'bad' })).status, 400)
  assert.equal(
    (await w.fetch(post(req), { ...env, PROPOSALS: { limit: async () => ({ success: false }) } }))
      .status,
    429,
  )
})
test('only a verified Supabase actor can sign a request and the admin receives no access token', async () => {
  const data = { ...req, account: true },
    user = crypto.randomUUID(),
    calls = [],
    request = post(data, { Authorization: 'Bearer synthetic-token' })
  const env = {
    PROPOSALS: limit,
    SUPABASE_URL: 'https://' + 'x'.repeat(20) + '.supabase.co',
    SUPABASE_PUBLIC_KEY: 'sb_publishable_' + 'y'.repeat(24),
    HELP: {
      create: async (input) => {
        calls.push(input)
        return { token }
      },
    },
  }
  assert.equal(
    (await help(request, env, data, {}, async () => Response.json({ id: user }))).status,
    401,
  )
  assert.equal(calls.length, 0)
  assert.equal(
    (
      await help(request, env, data, {}, async (url, opts) => {
        assert.equal(opts.redirect, 'error')
        assert.equal(url, env.SUPABASE_URL + '/auth/v1/user')
        return Response.json({ id: user, email_confirmed_at: new Date().toISOString() })
      })
    ).status,
    200,
  )
  assert.deepEqual(calls, [{ actor: user, note: req.note, language: 'vi', topic: 'data' }])
})
test('all policy pages are bilingual and render static text, with private reporting and no script exceptions', () => {
  const read = (f) => readFileSync(new URL('../../dist/hosted/' + f, import.meta.url), 'utf8')
  for (const s of ['', '-vi']) {
    for (const page of ['terms', 'privacy', 'security', 'refunds', 'help']) {
      const html = read(page + s + '.html')
      const temporary = read(page + s + '-tab.html')
      assert.match(temporary, /name="robots" content="noindex,nofollow"/)
      const lang = s === '-vi' ? 'vi' : 'en'
      assert.ok(temporary.includes('href="/?lang=' + lang + '&amp;temporary=1"'))
      if (page !== 'help') assert.doesNotMatch(temporary, /<script/i)
      for (const match of temporary.matchAll(/<a\b[^>]*href="(\/[^"]*)"/g)) {
        const [path, search] = match[1].split('?')
        if (path === '/LICENSE.txt') assert.ok(read('LICENSE.txt').length)
        else if (path === '/') assert.equal(search, 'lang=' + lang + '&amp;temporary=1')
        else {
          assert.match(path, /-tab$/)
          assert.ok(read(path.slice(1) + '.html').length)
        }
      }
      assert.doesNotMatch(html, /-tab(?:\?[^"]+)?"/)
      assert.match(html, /<h1>.+<\/h1>/)
      if (page !== 'help') assert.ok(!html.includes('<script') && html.includes('<section'))
      for (const dest of ['terms', 'privacy', 'security', 'help', 'refunds'])
        assert.ok(html.includes('href="/' + dest + s + '"'))
      for (const link of html.matchAll(/(?:href|src)="(\/[^"]*)"/g)) {
        const file = link[1].split('?')[0].slice(1)
        if (file) assert.ok(read(file.includes('.') ? file : file + '.html').length)
      }
    }
  }
  assert.match(
    read('.well-known/security.txt'),
    /Contact: https:\/\/github.com\/iamducnhat\/purrgress\/security\/advisories\/new/,
  )
  assert.ok(read('_headers').includes("script-src 'self' " + homeHash + ";"))
  assert.match(read('_headers'), /frame-ancestors 'none'/)
})

test('policy pages use both licensed Rethink faces shipped in the hosted app', () => {
  const root = new URL('../../dist/hosted/', import.meta.url)
  const html = readFileSync(new URL('terms.html', root), 'utf8')
  const css = html.match(/href="\/(policy-[\da-f]+\.css)"/)[1]
  const sheet = readFileSync(new URL(css, root), 'utf8')
  const faces = [...sheet.matchAll(/@font-face\s*\{([^}]+)\}/g)]
    .map(m => m[1]).filter(f => f.includes('Rethink'))
  assert.equal(faces.length, 2)
  for (const style of ['normal', 'italic']) {
    const face = faces.find(f => f.includes('font-style: ' + style + ';'))
    assert.match(face, /font-weight:\s*400 800/)
    const path = 'fonts/rethink-sans-vn-2.000' + (style === 'italic' ? '-italic' : '') + '.woff2'
    assert.ok(face.includes('/' + path))
    assert.equal(readFileSync(new URL(path, root)).toString('ascii', 0, 4), 'wOF2')
  }
})
