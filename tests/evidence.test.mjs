import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { suggestedEvidence } from '../lib/planning/evidence.ts'
const project = () =>
  JSON.parse(readFileSync(new URL('../contracts/examples/photo-book.json', import.meta.url), 'utf8'))
function sample() {
  const p = project()
  p.tasks = ['Duyệt bản dàn trang', 'In sách', 'Bàn giao', 'Kiểm tra giấy'].map((title, i) => ({
    ...p.tasks[0],
    title,
    id: 'task-' + i,
    outputs: [],
    definitionOfDone: [
      'Tệp 24 trang đã sẵn sàng để in thử.',
      'Màu đã chốt.',
      'Đủ 50 cuốn và đã gửi các bản tặng.',
      '124 trang và 24 tấm ảnh',
    ][i],
  }))
  return p
}
test('review matches explicit quantities with units, never similarly numbered work', () => {
  const p = sample(),
    original = structuredClone(p)
  assert.deepEqual(suggestedEvidence(p, [[3], [3]])[0].tasks, ['task-2', 'task-0'])
  assert.deepEqual(suggestedEvidence(p, [[3], [3]])[1].tasks, ['task-2'])
  assert.deepEqual(p, original)
})
test('a missing review, mismatched number of rows or an invalid index cannot create fake references', () => {
  const p = sample()
  p.project.successCriteria = ['Kiểm tra deadline.', 'Verify the letter.']
  for (const raw of [
    undefined,
    {},
    [1],
    [[9]],
    [[1], null, []],
    [
      [0, -1, 5],
      [1.2, '1', 'admin'],
    ],
    [[1, 2, 3, 4], []],
  ]) {
    assert.deepEqual(
      suggestedEvidence(p, raw).map((r) => r.tasks),
      [[], []],
    )
  }
  assert.deepEqual(
    suggestedEvidence(p, [
      [2, 2, 5],
      [1, 3],
    ]).map((r) => r.tasks),
    [['task-1'], ['task-0', 'task-2']],
  )
})
test('only distinctive anchors count and a number inside an identifier is ignored', () => {
  const p = sample()
  p.tasks[1].outputs = [{ title: 'Kiểm tra 24 trang', details: 'Đã xuất PDF.' }]
  p.project.successCriteria = ['Tệp 24 trang.', 'A50 cuốn', 'In 50 CUỐN', 'In 50 trang.', 'In 1.50 cuốn']
  assert.deepEqual(
    suggestedEvidence(p, null).map((r) => r.tasks),
    [[], [], ['task-2'], [], []],
  )
})
