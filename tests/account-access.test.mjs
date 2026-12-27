import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { planAccountCopies, saveEntry, readLibrary, snapshotMatches } from '../lib/library.ts'
import { quickPlan } from '../lib/quick-plan.ts'
import { cleanCode, confirmCode, secondsLeft, sendCode } from '../lib/cloud/auth-flow.ts'
import { LANGUAGES } from '../lib/languages.ts'

test('account copies have unambiguous names, stable retries and untouched local data', () => {
  const { plan } = quickPlan('vi', 'Bài thuyết trình', 'Vẽ 8 hành tinh\nTập nói')
  plan.tasks[0].status = 'done'
  const other = structuredClone(plan)
  other.project.objective = 'Nói trong năm phút'
  const selected = [
    { id: 'first', plan },
    { id: 'second', plan: other },
  ]
  const before = structuredClone(selected)
  const existing = ['  BÀI THUYẾT TRÌNH  '.normalize('NFD'), 'Bài thuyết trình (2)']
  const copies = planAccountCopies(selected, existing)
  assert.deepEqual(copies, planAccountCopies(selected, existing))
  assert.equal(copies.get('first').project.name, 'Bài thuyết trình (3)')
  assert.equal(copies.get('first').project.objective, 'Bài thuyết trình (3)')
  assert.equal(copies.get('second').project.name, 'Bài thuyết trình (4)')
  assert.equal(copies.get('second').project.objective, other.project.objective)
  assert.deepEqual(copies.get('first').tasks, plan.tasks)
  assert.deepEqual(selected, before)
  assert.equal(planAccountCopies(selected, []).get('first'), plan)
  assert.equal(planAccountCopies([selected[1]], []).size, 1)
  const longName = '🌻'.repeat(160)
  other.project.name = longName
  const name = planAccountCopies([selected[1]], [longName]).get('second').project.name
  assert.equal(name, '🌻'.repeat(156) + ' (2)')
})

test('allow copying only the exact project shown for confirmation', () => {
  const disk = new Map()
  const storage = {
    getItem: (k) => disk.get(k) ?? null,
    setItem: (k, v) => disk.set(k, v),
    key: (i) => Array.from(disk.keys())[i],
    get length() {
      return disk.size
    },
  }
  const { plan } = quickPlan('vi', 'Bài thuyết trình', 'Đọc bài\nTập nói')
  const original = saveEntry(storage, {
    id: 'local-only',
    plan,
    revision: 0,
    sample: false,
    updated: 0,
  })
  const viewed = readLibrary(storage).entries[0]
  const [k] = disk.keys()
  const before = disk.get(k)
  assert.ok(snapshotMatches(storage, original))
  assert.ok(snapshotMatches(storage, viewed))
  assert.ok(!snapshotMatches(storage, { ...viewed, revision: viewed.revision + 1 }))
  assert.equal(disk.get(k), before)
  const edited = structuredClone(original)
  edited.plan.tasks[0].status = 'done'
  assert.ok(!snapshotMatches(storage, edited))
  const saved = saveEntry(storage, edited)
  assert.ok(!snapshotMatches(storage, viewed))
  assert.ok(snapshotMatches(storage, saved))
  assert.ok(readLibrary(storage).entries[0].history.length)
  disk.set(k, 'corrupt')
  assert.ok(!snapshotMatches(storage, saved))
  disk.delete(k)
  assert.ok(!snapshotMatches(storage, saved))
  assert.ok(
    !snapshotMatches(
      {
        getItem() {
          throw Error('no storage')
        },
      },
      saved,
    ),
  )
})
test('sign-in and signup use distinct email code paths, recovery never signs in the regular client', async () => {
  const email = 'alex@example.com'
  const calls = []
  const auth = Object.fromEntries(
    ['signInWithOtp', 'resend', 'resetPasswordForEmail', 'verifyOtp'].map((fn) => [
      fn,
      (arg) => calls.push([fn, arg]),
    ]),
  )
  await sendCode({ auth }, 'otp', email, 'vi')
  await confirmCode({ auth }, 'otp', email, '00100203')
  await sendCode({ auth }, 'enroll', email, 'vi')
  await confirmCode({ auth }, 'enroll', email, '09876543')
  await sendCode({ auth }, 'verify', email, 'ja')
  await confirmCode({ auth }, 'verify', email, '00234567')
  await sendCode({ auth }, 'reset', email, 'en')
  assert.deepEqual(calls, [
    ['signInWithOtp', { email, options: { shouldCreateUser: false } }],
    ['verifyOtp', { email, type: 'email', token: '00100203' }],
    ['signInWithOtp', { email, options: { shouldCreateUser: true, data: { language: 'vi' } } }],
    ['verifyOtp', { email, type: 'email', token: '09876543' }],
    ['resend', { type: 'signup', email }],
    ['verifyOtp', { email, type: 'signup', token: '00234567' }],
    ['resetPasswordForEmail', email],
  ])
})
test('pasting a code keeps its leading zeroes and resending only becomes available at the deadline', () => {
  assert.equal(cleanCode(' 00 31-42\u200b\n'), '003142')
  assert.equal(cleanCode('12x3'), '12x3')
  assert.equal(secondsLeft(60000, 0), 60)
  assert.equal(secondsLeft(60000, 59999), 1)
  assert.equal(secondsLeft(60000, 60000), 0)
  assert.equal(secondsLeft(60000, 64000), 0)
})
test('every hosted email flow supplies one readable code for all supported languages', () => {
  for (const type of ['magic_link', 'recovery', 'confirmation']) {
    const body = readFileSync(
      new URL('../supabase/templates/' + type + '.html', import.meta.url),
      'utf8',
    )
    assert.equal(body.match(/{{\s*\.Token\s*}}/g)?.length, 1)
    assert.doesNotMatch(body, /ConfirmationURL|TokenHash|<script/i)
    for (const lang of LANGUAGES.filter((l) => l !== 'en'))
      assert.ok(body.includes('"' + lang + '"'), type + ' ' + lang)
  }
})


test('only an intentional signup sends the accepted version with language metadata',async()=>{
 const calls=[],auth={signInWithOtp: input=>calls.push(input)}
 for(const purpose of ['otp','enroll'])await sendCode({auth},purpose,'example@example.com','en','2026-12-28')
 assert.equal('data' in calls[0].options,false)
 assert.deepEqual(calls[1].options.data,{language:'en',terms_version:'2026-12-28'})
})
