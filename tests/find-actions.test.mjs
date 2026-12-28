import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  searchKey,
  matchScore,
  findTasks,
  eligibleFor,
  requestGoal,
  practiceForGoal,
  nextAction,
} from '../lib/find-actions.ts'
import { quickPlan } from '../lib/quick-plan.ts'
import { counter, countHint, withReview } from '../lib/task-presets.ts'
import { translator } from '../lib/i18n.ts'

test('search handles questions, composed forms and labels without accents across scripts', () => {
  assert.equal(searchKey('  Đếm từng PHẦN!  '), 'dem tung phan')
  assert.equal(matchScore('tien do', 'Tiến độ'), 6)
  assert.equal(matchScore('soạn 10', 'Soạn 10 câu hỏi'), 5)
  assert.equal(matchScore('漢字', '漢字の復習'), 5)
  assert.equal(matchScore('근거', '근거'), 6)
  assert.ok(matchScore('Làm sao để đếm số trang?', 'Chia nhỏ công việc', 'đếm trang số lượng') > 0)
  assert.ok(matchScore('how do I change dates?', 'Dates', 'change') > 0)
  assert.equal(matchScore('what even', 'Dates', 'change'), 0)
  assert.ok(matchScore('change', 'Change dates') > matchScore('change', 'Gantt', 'change'))
  assert.equal(matchScore('tôi muốn', 'Hạn'), 0)
})
test('global task picker ranks exact titles before preferred targets, without mutating the board', () => {
  const [a, b, c, d] = quickPlan(
    'vi',
    'Báo tường',
    'Lên ý tưởng\nVẽ 4 poster\nSoạn 10 câu hỏi trước 15/5\nNộp bài',
  ).plan.tasks
  const work = [a, b, { ...c, periodId: 'later' }, { ...d, status: 'done' }]
  const period = (t) => (t.periodId === 'later' ? 'In và duyệt' : 'Tuần đầu')
  assert.deepEqual(
    findTasks(work, '', 'tracking', period).map((t) => t.id),
    [b.id, c.id, a.id],
  )
  assert.equal(findTasks(work, 'in va duyet', 'progress', period)[0].id, c.id)
  assert.equal(findTasks(work, 'nop', 'progress', period)[0].id, d.id)
  assert.equal(findTasks(work, 'nop', 'review', period).length, 0)
  assert.deepEqual(
    work.map((t) => t.id),
    [a.id, b.id, c.id, d.id],
  )
  assert.equal(findTasks(work, 'lên ý tưởng', 'tracking', period)[0].id, a.id)
})
test('workflow and weight shortcuts only target tasks that can perform them', () => {
  const a = quickPlan('vi', 'Báo tường', 'Vẽ 4 poster').plan.tasks[0]
  const part = counter(a.title, countHint(a.title))
  const working = { ...a, status: 'in_progress', subtasks: [{ ...part, value: 2 }] }
  assert.ok(eligibleFor(working, 'review'))
  assert.ok(!eligibleFor(working, 'weights'))
  assert.ok(!eligibleFor(working, 'saveFlow'))
  const flow = withReview(working, translator('vi'))
  const full = { ...working, workflow: flow.workflow, subtasks: flow.subtasks }
  assert.ok(eligibleFor(full, 'weights'))
  assert.ok(eligibleFor(full, 'saveFlow'))
  assert.ok(!eligibleFor(full, 'review'))
  assert.ok(!eligibleFor({ ...full, subtasks: undefined }, 'saveFlow'))
})

test('common questions reach a useful action even on a brand-new board', () => {
  const available = new Set([
    'add',
    'tracking',
    'team',
    'overview',
    'due',
    'map',
    'upload',
    'saveFlow',
  ])
  for (const [query, expected] of [
    ['xem ai làm gì', 'overview'],
    ['mời bạn', 'upload'],
    ['phân công lại', 'team'],
    ['đếm số trang', 'tracking'],
    ['ai đang chờ mình', 'map'],
    ['nộp cho giáo viên', 'upload'],
    ['tải lịch', 'due'],
    ['có kịp không?', 'overview'],
    ['lưu mẫu', 'saveFlow'],
    ['muốn chia việc', 'tracking'],
    ['cách tính phần trăm', 'tracking'],
    ['How do I count pages?', 'tracking'],
    ['tải lịch dự án', 'due'],
    ['Muốn chuyển lên mây', 'upload'],
    ['Tôi muốn lưu vào tài khoản', 'upload'],
  ]) {
    const goal = requestGoal(query)
    assert.ok(goal, query)
    assert.equal(nextAction(goal, available), expected, query)
  }
  assert.equal(requestGoal('nộp bài tập tuần 4'), undefined)
  assert.equal(requestGoal('tài liệu dự án'), undefined)
})

test('storage and permissions select a safe step, never an unrelated operation', () => {
  const account = new Set([
    'downloadCopy',
    'proof',
    'exportCalendar',
    'assignment',
    'weights',
    'invite',
    'report',
  ])
  const viewer = new Set(['overview', 'downloadCopy', 'workload', 'proof'])
  assert.equal(nextAction('invite', viewer), undefined)
  assert.equal(nextAction('report', viewer), undefined)
  assert.equal(nextAction('proof', viewer), 'proof')
  assert.equal(nextAction('people', viewer), 'workload')
  assert.equal(nextAction('proof', new Set()), undefined)
  assert.equal(nextAction('report', account), 'report')
  assert.equal(nextAction('invite', account), 'invite')
  assert.equal(nextAction('weights', account), 'weights')
  assert.equal(nextAction('calendar', account), 'exportCalendar')
  assert.equal(nextAction('people', account), 'assignment')
  assert.equal(nextAction('storage', viewer), 'downloadCopy')
  for (const label of [
    'export calendar',
    'xuất lịch',
    'カレンダーに出力',
    '캘린더 내보내기',
    '导出日历',
    'exporter le calendrier',
    'exportar calendario',
    'exportar calendário',
  ])
    assert.equal(requestGoal(label), 'calendar')
})

test('identifies a read-only request separately from reassignment or creating a template', () => {
  const owner = new Set([
    'add',
    'team',
    'workload',
    'assignment',
    'projectTemplate',
    'duplicate',
    'saveFlow',
  ])
  const viewer = new Set(['duplicate', 'workload'])
  for (const [phrase, id, readable] of [
    ['ai rảnh', 'workload', 'workload'],
    ['phân công lại', 'assignment', 'workload'],
    ['thêm công việc', 'add', undefined],
    ['save as template', 'projectTemplate', 'duplicate'],
    ['nhân bản dự án', 'duplicate', 'duplicate'],
    ['lưu quy trình', 'saveFlow', undefined],
  ]) {
    const goal = requestGoal(phrase)
    assert.ok(goal)
    assert.equal(nextAction(goal, owner), id)
    assert.equal(nextAction(goal, viewer), readable)
  }
})

test('only preselected exercises can be opened from the finder', () => {
  assert.equal(practiceForGoal(requestGoal('nộp cho giáo viên')), 'proof')
  assert.equal(practiceForGoal(requestGoal('thêm bước duyệt')), 'captions')
  assert.equal(practiceForGoal(requestGoal('who did what')), 'history')
  assert.equal(practiceForGoal(requestGoal('lùi hạn')), 'dates')
  assert.equal(practiceForGoal(requestGoal('trọng số')), 'captions')
  assert.equal(practiceForGoal(requestGoal('mời bạn')), undefined)
  assert.equal(practiceForGoal(requestGoal('lùi hạn bài của Mai')), undefined)
})
