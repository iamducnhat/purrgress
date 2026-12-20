import test from 'node:test'
import assert from 'node:assert/strict'
import solo from '../contracts/examples/solo.json' with { type: 'json' }
import { audienceConflict, deliveryLimit, exclusions, outOfScope } from '../lib/planning/scope.ts'
import { guardLocalFacts, plannerInput } from '../lib/planning/proposal.ts'

const request = (text = '') => ({
  base: { ...solo, tasks: [] },
  constraints: text,
  excerpts: 'Do not evaluate the draft.',
})
const item = (title, needs = []) => ({
  title,
  needs,
  period: 1,
  goal: 1,
  person: 0,
  output: 'The notes',
  check: 'Meets the conditions',
})
test('only explicit instructions in the brief, never claims from a reference file, limit the plan', () => {
  const phrases = exclusions(
    request('Đã gửi thử, chưa gửi cho cả lớp.\nKhông tạo website.\nDo not publish the notes.'),
  )
  assert.deepEqual(phrases, ['gửi cho cả lớp', 'tạo website', 'publish the notes'])
  assert(outOfScope('Chuẩn bị bản tin để gửi cho cả lớp.', phrases))
  assert(!outOfScope('Gửi cho ban cán sự', phrases))
  assert(outOfScope('Create a channel to publish the notes', phrases))
  assert(!outOfScope('Kiểm tra để không gửi cho cả lớp', phrases))
  assert.deepEqual(
    exclusions(
      request('Không in trước khi duyệt.\nDo not publish until Wednesday.\n24 trang, chưa kể bìa.'),
    ),
    [],
  )
})
test('optional leaf outside scope can be skipped but a prerequisite cannot silently disappear', () => {
  const input = request('Không gửi thư.')
  const prompt = plannerInput(input)
  const work = [item('Soạn thư'), item('Kiểm tra thư', [1]), item('Gửi thư', [2])]
  const clean = guardLocalFacts(input.base, { tasks: work }, prompt)
  assert.equal(clean.tasks.length, 2)
  assert.match(clean.gates[0], /outside your brief/)
  const vi = { ...input.base, project: { ...input.base.project, language: 'vi' } }
  const localized = guardLocalFacts(vi, { tasks: work }, plannerInput({ ...input, base: vi }))
  assert.deepEqual(localized.tasks, clean.tasks)
  assert.match(localized.gates[0], /ngoài phạm vi/)
  assert.throws(
    () => guardLocalFacts(input.base, { tasks: [...work, item('Đọc phản hồi', [3])] }, prompt),
    /out_of_scope/,
  )
  assert.equal(work.length, 3)
})
test('a longer calendar alone never forces additional tasks', () => {
  const req = request()
  const single = plannerInput(req).minimum
  req.base.periods = Array.from({ length: 12 }, (_, i) => ({
    ...solo.periods[0],
    label: 'Period ' + i,
  }))
  assert.equal(plannerInput(req).minimum, single)
})

test('a test recipient is distinct from the eventual audience', () => {
  const input = request('Đã có mẫu bản tin. Chỉ gửi thử cho ban cán sự, chưa gửi cho cả trường.')
  const context = plannerInput(input)
  const rule = deliveryLimit(input)
  assert.equal(rule.recipient, 'ban cán sự')
  assert.ok(context.prompt.includes('Chỉ gửi thử cho ban cán sự'))
  assert.equal(context.resources.includes('Chỉ gửi'), false)
  assert.ok(audienceConflict('Gửi bản tin cho tân sinh viên', rule))
  assert.ok(audienceConflict('Gửi thử cho ban cán sự và toàn trường', rule))
  assert.ok(!audienceConflict('Viết nội dung cho tân sinh viên', rule))
  assert.ok(!audienceConflict('Không gửi bản thử tới trường', rule))
  assert.ok(!audienceConflict('Gửi bản thử cho ban cán sự', rule))
  assert.throws(
    () =>
      guardLocalFacts(
        input.base,
        { tasks: [item('Soạn bản tin'), item('Gửi bản tin cho tân sinh viên', [1])] },
        context,
      ),
    /wrong_audience/,
  )
  assert.throws(
    () =>
      guardLocalFacts(
        input.base,
        { tasks: [{ ...item('Gửi bản thử cho ban cán sự'), check: 'Đã gửi cho toàn trường' }] },
        context,
      ),
    /wrong_audience/,
  )
})
test('only the stated constraints can limit an audience', () => {
  const en = deliveryLimit(request('Only send the test to the editorial team. Do not publish it.'))
  assert.equal(en.recipient, 'the editorial team')
  assert.ok(audienceConflict('Send the newsletter to all students', en))
  assert.ok(!audienceConflict('Send the test to the editorial team', en))
  assert.ok(!audienceConflict('Do not send the newsletter to new subscribers', en))
  assert.equal(deliveryLimit({ ...request(), excerpts: 'Only send this to Alice.' }), null)
  assert.equal(deliveryLimit(request('Chỉ gửi cho nhóm nếu được duyệt')), null)
})

test('a ready input and an explicit exclusion stay separate in each planning language', () => {
  for (const [language, material, avoid, task, conditional] of [
    [
      'fr',
      'J’ai déjà les photos',
      'Ne pas publier les photos',
      'Publier les photos',
      'Ne pas publier les photos avant validation',
    ],
    [
      'es',
      'Ya tengo las fotos',
      'No publicar las fotos',
      'Publicar las fotos',
      'No publicar las fotos hasta el lunes',
    ],
    [
      'pt',
      'Já tenho as fotos',
      'Não publicar as fotos',
      'Publicar as fotos',
      'Não publicar as fotos antes da revisão',
    ],
    [
      'ja',
      '用意済みの写真',
      '写真を公開しないでください',
      '写真を公開する',
      '承認されるまで写真を公開しない',
    ],
    [
      'ko',
      '이미 준비한 사진',
      '사진을 공개하지 마세요',
      '사진을 공개하기',
      '승인 전에는 사진을 공개하지 마세요',
    ],
    ['zh-Hans', '已有照片', '请勿公开照片', '公开照片', '请勿在确认之前公开照片'],
    ['vi', 'Đã có ảnh', 'Không đăng ảnh', 'Đăng ảnh', 'Không đăng ảnh trước khi duyệt'],
    [
      'en',
      'Already have photos',
      'Do not publish the photos',
      'Publish the photos',
      'Do not publish the photos until Monday',
    ],
  ]) {
    const input = request(material + '\n' + avoid)
    input.base.project = { ...input.base.project, language }
    const context = plannerInput(input)
    assert(context.resources.includes(material), language)
    assert(!context.resources.includes(avoid), language)
    assert(outOfScope(task, context.avoid), language)
    assert(!outOfScope(avoid, context.avoid), language)
    assert.deepEqual(exclusions(request(conditional)), [], language)
    assert.deepEqual(exclusions({ ...request(), excerpts: avoid }), [], language)
  }
})
