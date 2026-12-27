import test from 'node:test'
import assert from 'node:assert/strict'
import { templateAddress, templateId } from '../lib/hub.ts'
const id = '2183a1f4-9ba7-4f26-bc64-4e8d75af0777'
test('pasted Hub links keep their fragment on both official origins and local installations', () => {
  const own = 'http://127.0.0.1:4789/workspace/index.html'
  const cloud = 'https://www.purrgress.app/templates?lang=vi#template=' + id
  assert.deepEqual(templateAddress(cloud), { id })
  assert.deepEqual(
    templateAddress('  https://purrgress.app/templates/#template=release-check  ', own),
    { id: 'release-check' },
  )
  assert.deepEqual(templateAddress('#template=field-notes', own), { id: 'field-notes' })
  assert.deepEqual(templateAddress(own + '?lang=pt#template=' + id, own), { id })
  assert.deepEqual(templateAddress(cloud, own), { id })
  assert.deepEqual(templateAddress('/templates?lang=ja#template=launch-week'), {
    id: 'launch-week',
  })
})
test('ordinary searches, bad URLs, device copies, private review tickets and foreign sites stay separate', () => {
  assert.equal(templateAddress('  soát bản in '), undefined)
  assert.equal(templateAddress('weekly review'), undefined)
  assert.equal(templateId('device-' + id), true)
  for (const url of [
    'https://example.org/templates#template=' + id,
    'https://purrgress.app.example.org/#template=' + id,
    'https://example.org@purrgress.app/#template=' + id,
    'https://www.purrgress.app/#template=device-' + id,
    'https://www.purrgress.app/tour#template=' + id,
    'https://www.purrgress.app/#recipe=' + 'a'.repeat(43),
    'https://www.purrgress.app/#changes=' + 'r'.repeat(43),
    'https://www.purrgress.app/templates?template=' + id,
    'https://www.purrgress.app/templates#template=' + id + '&other=1',
    'https://',
    '//other.example/templates#template=' + id,
    'http://127.0.0.1:4789/#template=' + id,
    'data:text/plain,#template=' + id,
  ])
    assert.deepEqual(templateAddress(url), {})
})
