import test from 'node:test'
import assert from 'node:assert/strict'
import { parseTicket, fragment, ticketURL } from '../lib/cloud/links.ts'
const host = 'https://www.purrgress.app'
const code = 'a5'.repeat(32)
test('connection cards and project invites stay in separate fragment namespaces', () => {
  for (const kind of ['connect', 'join']) {
    const ticket = { kind, code }
    const link = ticketURL(ticket, host)
    assert.equal(new URL(link).search, '')
    assert.equal(new URL(link).pathname, '/')
    assert.deepEqual(fragment(new URL(link).hash), ticket)
    assert.deepEqual(parseTicket(' ' + link + ' ', host), ticket)
    assert.deepEqual(parseTicket(ticketURL(ticket, 'https://purrgress.app'), host), ticket)
    assert.deepEqual(
      parseTicket(ticketURL(ticket, 'https://local.example'), 'https://local.example'),
      ticket,
    )
  }
  assert.deepEqual(parseTicket(code, host), { kind: 'join', code })
})
test('foreign URLs, lookalike domains, mixed fragments and arbitrary QR payloads do not open', () => {
  for (const raw of [
    'https://purrgress.app.example/',
    'https://www.purrgress.app:8443/',
    'https://other.example/',
    'https://www.purrgress.app@other.example/',
    'https://x@www.purrgress.app/',
    'https://www.purrgress.app/tour',
    'http://www.purrgress.app/',
    'https://admin.purrgress.app/',
    'blob:https://www.purrgress.app/',
    'data:text/plain,',
    'https://www.purrgress.app\\evil',
    'https://www.purrgress.app/?jwt=1 ',
  ])
    assert.equal(parseTicket(raw + '#connect=' + code, host), null)
  for (const raw of [
    '#join=' + code.slice(1),
    '#connect=' + code + 'a',
    '#join=' + code + '&id=1',
    '#project=' + code,
    '#template=' + code,
    '#review=' + code,
    '#contact=' + code,
    '?join=' + code,
  ]) {
    assert.equal(fragment(raw), null)
    assert.equal(parseTicket(host + '/' + raw, host), null)
  }
  assert.equal(parseTicket(host + '/#join=' + code, 'http://127.0.0.1:4783'), null)
  assert.throws(() => ticketURL({ kind: 'connect', code: 'abc' }, host))
})
