import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  searchKey,
  matchScore,
  findTasks,
  matchingCounters,
  matchesProgress,
  progressQuery,
  eligibleFor,
  requestGoal,
  practiceForGoal,
  nextAction,
} from '../lib/find-actions.ts'
import { flowIssue } from '../lib/workflow.ts'
import { quickPlan } from '../lib/quick-plan.ts'
import { canAddReview, counter, countHint, reviewDecision, withReview } from '../lib/task-presets.ts'
import { translator } from '../lib/i18n.ts'
import { captionExample } from '../lib/practice.ts'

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
  assert.ok(eligibleFor(full, 'review'))
  assert.ok(!canAddReview(full))
  assert.equal(reviewDecision(full), full.workflow.nodes[1].partIds[0])
  const other = structuredClone(full)
  other.workflow.nodes[2].when.answer = 1
  assert.equal(reviewDecision(other), undefined)
  assert.ok(!eligibleFor(other, 'review'))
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

test('short questions can change pronouns and wording without needing the name of a tool', () => {
  const cases = {
    next: ['Em nên làm gì trước bây giờ?', 'What should I start with?'],
    count: ['Em muốn đếm số câu đã làm', 'How do I track pages I’ve read?'],
    wait: ['ai đang chờ em', 'Tại sao việc này bị khóa?', 'Which task is blocking me?'],
    people: ['Em muốn chia việc cho các bạn', 'Assign the remaining tasks to a teammate'],
    workload: ['Bạn nào đang bận quá?', 'Who has too much work?'],
    history: ['ai đã làm phần nào', 'ai sửa việc này', 'What has everyone done?'],
    pace: ['Nhóm em có kịp nộp không?', 'Can we finish by the deadline?'],
    shift: ['Nếu lùi 2 ngày thì sao', 'if we slip by a day'],
    calendar: ['Lưu vào Google Calendar', 'add to my calendar'],
    repeat: ['Đặt việc lặp lại', 'Set up a weekly task'],
    urgent: ['việc nào vừa gấp vừa quan trọng', 'Sort by importance and urgency'],
    scope: ['AI chỉ sửa một vài việc', 'ask AI to revise the selected tasks'],
    compare: ['hai hạn nộp khác nhau', 'Compare the deadline with the brief'],
    batch: ['áp dụng quy trình cho nhiều việc', 'Use the same workflow across three tasks'],
    updates: ['template có bản mới', 'Are there any updates to my template?'],
    layout: ['Ẩn vài cột trên bảng', 'show just the important stuff'],
    invite: ['Em muốn mời một bạn cùng làm', 'Share with my team'],
    storage: ['đổi máy thì còn bài của em không', 'Can I switch computers?'],
    proof: ['muốn thêm minh chứng cho việc này', 'Attach evidence to the work'],
    report: ['Em muốn gửi cho cô xem cả nhóm đã làm gì', 'Give my teacher a read-only link'],
    review: ['Thêm bước kiểm tra vào bài của em', 'add a review step to the draft'],
    breakdown: ['Chia bài thành nhiều phần', 'Break this task down into steps'],
    effort: ['ước lượng bao nhiêu giờ', 'Estimate task duration'],
    criteria: ['Tạo tiêu chí nghiệm thu công việc', 'What counts as done?'],
  }
  for (const [goal, queries] of Object.entries(cases))
    for (const query of queries) {
      assert.equal(requestGoal(query), goal, query)
      assert.equal(requestGoal(searchKey(query)), goal, query)
    }
})

test('casual questions use the right local action across 12 goals in Vietnamese and English', () => {
  const cases = [
    [
      'next', 'ready',
      'Mình làm gì tiếp nhỉ?',
      'Có việc nào bắt tay vào làm luôn được không?',
      'What can I work on right now?',
    ],
    [
      'count', 'tracking',
      'Đếm số trang đã đọc',
      'Mình đọc được 8 trên 20 trang rồi, ghi vào đâu?',
      'I finished 8 of 20 pages, where can I log that?',
    ],
    [
      'wait', 'map',
      'Đang bị kẹt ở đâu?',
      'Sao mình chưa làm được phần này?',
      'What needs to happen before I can start?',
    ],
    [
      'pace', 'overview',
      'Liệu có kịp hạn không?',
      'Cứ làm thế này thì thứ sáu nộp kịp chứ?',
      'At this rate will we make Friday?',
    ],
    [
      'shift', 'schedule',
      'Lùi hạn hai ngày',
      'Nếu nộp muộn hai hôm thì những việc nào bị ảnh hưởng?',
      'What slips if this takes two more days?',
    ],
    [
      'workload', 'workload',
      'Ai đang quá tải?',
      'Trong nhóm còn bạn nào nhận thêm được việc không?',
      'Who can take on one more task?',
    ],
    [
      'history', 'overview',
      'Ai vừa sửa gì?',
      'Tuần này từng bạn trong nhóm đã làm những gì?',
      'What changed this week and who changed it?',
    ],
    [
      'report', 'report',
      'Gửi báo cáo cho cô',
      'Làm sao cho thầy xem kết quả mà không vào nhóm?',
      'Can my teacher see our results without joining?',
    ],
    [
      'invite', 'invite',
      'Mời bạn vào nhóm',
      'Mình muốn rủ thêm một đứa vào làm cùng',
      'How can a friend join us?',
    ],
    [
      'calendar', 'exportCalendar',
      'Xuất lịch sang Google Calendar',
      'Đưa các ngày nộp vào lịch điện thoại kiểu gì?',
      'How do I get due dates onto my phone calendar?',
    ],
    [
      'weights', 'weights',
      'Đặt trọng số',
      'Phần viết bài tốn gấp đôi phần sửa, chia điểm thế nào?',
      'How can I make drafting count twice as much?',
    ],
    [
      'updates', 'usedTemplates',
      'Cập nhật mẫu',
      'Mẫu mình dùng tháng trước có bản mới chưa?',
      'Has my template changed since I used it?',
    ],
  ]
  const available = new Set(cases.map(([, action]) => action).concat('add', 'team', 'upload'))
  for (const [goal, action, ...phrases] of cases) {
    for (const query of phrases) {
      assert.equal(requestGoal(query), goal, query)
      assert.equal(requestGoal(searchKey(query)), goal, query)
      assert.equal(nextAction(requestGoal(query), available), action, query)
    }
  }
})

test('variants distinguish capacity, creating work, inviting people and moving a deadline', () => {
  for (const [goal, ...queries] of [
    ['workload', 'Ai trong team nhận được thêm 1 việc?', 'Còn ai nhận thêm công việc được không?', 'Can anyone pick up an extra task?'],
    ['add', 'Tôi muốn thêm một việc cho nhóm', 'Create a task for the team'],
    ['invite', 'Mời thêm một người vào nhóm', 'Cho bạn tham gia nhóm bằng link', 'Can I invite someone to help?'],
    ['wait', 'Tại sao chưa bắt đầu được việc này?', 'What do I have to do first to unlock this task?'],
    ['shift', 'Nếu dời hạn thì ai phải đợi?', 'What else moves if we push the deadline back?'],
    ['count', 'Ghi số trang đã đọc ở đâu?', 'Tôi làm xong 7/12 câu rồi, cập nhật sao?', 'How do I keep track of my word count?', '8/20 trang', '8 of 20 pages'],
    ['next', 'Bắt đầu từ việc nào đây?', 'Việc nào em làm được luôn?', 'Where do I even begin?'],
    ['pace', 'Giữ tốc độ này có kịp chứ?', 'Are we on track for Monday?'],
    ['history', 'Cho mình xem ai mới sửa', 'Who worked on what?'],
    ['weights', 'Tôi muốn bước viết có trọng số lớn hơn', 'Can one step count double?'],
    ['calendar', 'Cho mình đưa hạn nộp lên lịch', 'I want these due dates in my calendar app'],
    ['report', 'Làm sao để thầy xem được tiến độ nhóm nhỉ?', 'Can my professor see our progress without an account?'],
    ['updates', 'Mẫu tôi dùng đã thay đổi gì?', 'Has our template changed?'],
  ]) {
    for (const query of queries) assert.equal(requestGoal(query), goal, query)
  }
  const goal = requestGoal('Ai có thể ôm thêm một việc nữa?')
  assert.equal(nextAction(goal, new Set(['workload', 'invite', 'add'])), 'workload')
  assert.equal(nextAction(goal, new Set(['invite', 'add'])), undefined)
})

test('follow-up questions distinguish risk from moving dates, and weighting from urgency', () => {
  for (const [goal, ...questions] of [
    ['next', 'Xong cái này rồi làm gì nữa?', 'Tôi nên bắt đầu ở đâu?', 'What should I tackle next?', "What's next for me?"],
    ['count', 'Ghi số từ đã viết ở đâu?', "I've read 8 of the 20 pages. How do I add that?"],
    ['report', 'Cô xem được kết quả mà không đăng nhập không?'],
    ['workload', 'Who has time to help out?', 'Is someone on our team free to help?'],
    ['wait', 'Việc này cần xong cái gì trước?'],
    ['pace', 'Nếu cứ làm thế này, có trễ hạn không?', 'Will I finish in time?'],
    ['shift', 'Hoãn một ngày ảnh hưởng việc gì?', 'What would be affected if I moved the deadline?'],
    ['history', 'Ai là người sửa gần nhất?', 'Xem ai đã hoàn thành những việc gì?', 'Who made the most recent changes?'],
    ['weights', 'Công việc này quan trọng gấp đôi, tính sao?', 'How do I give one step more weight?'],
    ['urgent', 'Việc nào vừa quan trọng vừa gấp?'],
    ['invite', 'Can I get my teammates in here?'],
  ]) {
    for (const query of questions) assert.equal(requestGoal(query), goal, query)
  }
})

test('logging a count offers editable, open counters with the same unit and scale without changing them', () => {
  const a = quickPlan('vi', 'Báo tường', 'Soát 20 trang').plan.tasks[0]
  const progress = { ...counter(a.title, countHint(a.title)), value: 3 }
  const task = { ...a, status: 'in_progress', subtasks: [progress] }
  const review = { ...task, id: 'review', ...withReview(task, translator('vi')) }
  const waiting = structuredClone(review)
  // A second counter belongs to the optional correction step, which only
  // opens after the reviewer asks for changes. The draft counts drawings.
  waiting.subtasks[0].unit = 'ảnh'
  const revise = waiting.subtasks[2]
  Object.assign(revise, { kind: 'slider', steps: 20, unit: 'trang' })
  const skipped = structuredClone(waiting)
  skipped.subtasks[0].value = 20
  skipped.subtasks[1].value = 1
  const active = structuredClone(skipped)
  active.subtasks[1].value = 2
  for (const example of [waiting, skipped, active])
    assert.equal(flowIssue(example.workflow, example.subtasks), null)
  const tasks = [
    { ...task, id: 'whole', status: 'done' },
    { ...task, id: 'part', subtasks: [{ ...progress, value: 20 }] },
    { ...task, id: 'other', subtasks: [{ ...progress, unit: 'ảnh' }] },
    { ...task, id: 'longer', subtasks: [{ ...progress, steps: 120 }] },
    { ...task, id: 'locked', dependsOn: [task.id] },
    { ...waiting, id: 'later' },
    { ...skipped, id: 'omitted' },
    { ...task, id: 'someone-else' },
    review,
    task,
  ]
  const snapshot = structuredClone(tasks)
  const canUpdate = (task) => task.id !== 'someone-else'
  assert.equal(matchingCounters([active], '8/20 trang', canUpdate).get(active)?.id, revise.id)
  assert.equal(matchingCounters([active], '8/20 ảnh', canUpdate).size, 0)
  for (const query of [
    'Tôi đã soát 8/20 trang',
    'Đọc được 8 trên 20 trang, ghi ở đâu?',
    'Đọc đến trang 8/20 rồi, nhập đâu?',
    'Được 8 trong số 20 trang, mình nhập số trang ở đâu?',
  ]) {
    assert.equal(requestGoal(query), 'count', query)
    assert.deepEqual([...matchingCounters(tasks, query, canUpdate).keys()], [review, task])
    assert.equal(matchingCounters(tasks, query, () => false).size, 0)
  }
  const english = { ...task, subtasks: [{ ...progress, unit: 'pages' }] }
  for (const query of ['Page 8/20', 'Read 8 out of the 20 pages']) {
    assert.equal(requestGoal(query), 'count', query)
    assert.equal(matchingCounters([english], query, canUpdate).get(english)?.id, progress.id)
  }
  for (const query of [
    '8/20', 'Đọc 8.20 trang', 'Đã xong 30 trên 20 trang', 'Ghi số trang',
    'Đọc 8/20 trang và 3/15 chương', 'Lịch 1/8/20 trang đầu', 'Đọc 1,8/20 trang',
  ]) {
    assert.equal(matchingCounters(tasks, query, canUpdate).size, 0)
  }
  assert.deepEqual(tasks, snapshot)
})

test('the practice example, board filter and finder use the same count and caption language', () => {
  for (const [language, phrase] of [
    ['vi', 'Mình viết được 8/12 chú thích, ghi vào đâu?'],
    ['vi', '6/12 chú thích'], ['vi', '6/12 ảnh'], ['vi', '6/12'],
    ['en', 'I wrote 8 of 12 captions'], ['fr', '6/12 légendes'],
    ['es', '6 de 12 pies de foto'], ['pt', '6 de 12 legendas'],
    ['zh-Hans', '6/12 图注'], ['ja', '6/12 説明文'], ['ko', '6/12 설명'],
  ]) {
    const { task, written, plan } = captionExample(translator(language), 6, true)
    const query = progressQuery(phrase)
    assert.ok(query, phrase)
    assert.ok(matchesProgress(task, query), phrase)
    assert.equal(findTasks(plan.tasks, phrase, 'progress', () => '')[0].id, task.id, phrase)
    const counters = matchingCounters(plan.tasks, phrase, () => true)
    assert.equal(counters.get(task)?.id, written.id, phrase)
    assert.equal(counters.get(task).value, 6, phrase)
    assert.equal(matchingCounters(plan.tasks, phrase, () => false).size, 0)
  }
})

test('a fraction is a lookup, never a guessed count or permission to pick between two sliders', () => {
  const { task, written } = captionExample(translator('vi'), 6, false)
  const both = { ...task, dependsOn: [], subtasks: [written, { ...written, id: 'other' }] }
  assert.equal(matchingCounters([both], '6/12 ảnh', () => true).size, 0)
  for (const query of ['8/12', '6/13', '06/12/2027', 'Hạn 6/12', '6/12 video', '6/12/27 ảnh']) {
    assert.equal(matchingCounters([{ ...task, dependsOn: [] }], query, () => true).size, 0, query)
  }
  const locked = { ...task, dependsOn: ['later'] }
  assert.equal(matchingCounters([locked], '6/12 chú thích', () => true).size, 0)
  const custom = { ...task, dependsOn: [], subtasks: [{ ...written, unit: 'tranh ghép' }] }
  assert.equal(matchingCounters([custom], '6 / 12 tranh ghép', () => true).get(custom)?.id, written.id)
})

test('a dedicated tool needs evidence for both topic and intent', () => {
  for (const query of [
    'Tải lịch sử',
    'Đọc câu hỏi chương 4',
    'Có xem được thẻ màu không?',
    'Tỷ số 8/20',
    '48/20 trang',
    'Lùi hạn bài của Mai',
    'Mở bức ảnh trên điện thoại',
    'Dự án của em',
    'Sửa trang bìa',
    'Chuẩn bị bài thuyết trình',
    'the weekly meeting',
    'meeting notes',
    'Don’t share my report',
    'Đừng mời thêm bạn vào nhóm',
    'Ai nhận thêm một chiếc áo?',
    'Who can take one more photo?',
    'Who has room for a couch?',
    'Ghi vào trang đầu tên tác giả',
    'My phone calendar illustration',
    'Thiết kế lại lịch điện thoại',
    'Already read 1.2 pages',
    'Làm luôn đi',
    'new shoes for school',
    'calendar art',
    'Gửi tài liệu',
    '3/12',
    'work '.repeat(100) + 'who is blocked',
  ])
    assert.equal(requestGoal(query), undefined, query)

  // A calendar export must never be proposed for an activity history search.
  assert.equal(requestGoal('Xem lịch sử của dự án'), 'history')
  assert.equal(requestGoal('Tải lịch sử đóng góp'), 'history')
  const demo = new Set(['repeat', 'effort', 'criteria', 'compareDeadline', 'eisenhower', 'display'])
  assert.equal(nextAction('calendar', demo), undefined)
  assert.equal(nextAction('updates', demo), undefined)
  assert.equal(nextAction('updates', new Set(['usedTemplates'])), 'usedTemplates')
  for (const destination of ['repeat', 'effort', 'criteria'])
    assert.equal(nextAction(destination, demo), destination)
  assert.equal(nextAction('urgent', demo), 'eisenhower')
  assert.equal(nextAction('layout', demo), 'display')
  assert.equal(nextAction('compare', demo), 'compareDeadline')
  assert.equal(nextAction('batch', new Set(['add'])), 'add')
  assert.equal(nextAction('batch', new Set(['workflow', 'add'])), 'workflow')
  assert.equal(nextAction('batch', new Set(['saveFlow'])), undefined)
})

test('board tools keep literal shortcuts in each supported language', () => {
  const terms = {
    repeat: [
      'lặp lại',
      'repeat',
      '繰り返し',
      '반복',
      '重复',
      'répéter',
      'tarea recurrente',
      'tarefa recorrente',
    ],
    updates: [
      'cập nhật mẫu',
      'template updates',
      'テンプレートを更新',
      '템플릿 업데이트',
      '更新模板',
      'mettre à jour un modèle',
      'actualizar plantilla',
      'atualizar modelo',
    ],
    compare: [
      'so hạn',
      'compare deadlines',
      '期限を比較',
      '마감일 비교',
      '核对截止日期',
      'comparer les échéances',
      'comparar plazos',
      'comparar prazos',
    ],
    batch: [
      'gắn quy trình',
      'attach workflow',
      'ワークフローを適用',
      '워크플로 적용',
      '应用工作流',
      'appliquer un processus',
      'aplicar flujo de trabajo',
      'aplicar fluxo de trabalho',
    ],
    layout: [
      'ẩn cột',
      'hide columns',
      '列を非表示',
      '열 숨기기',
      '隐藏列',
      'masquer les colonnes',
      'ocultar columnas',
      'ocultar colunas',
    ],
  }
  for (const [goal, labels] of Object.entries(terms))
    for (const value of labels) assert.equal(requestGoal(value), goal, value)
})

test('short queries do not match the middle of unrelated Latin words',()=>{
  assert.equal(matchScore('ảnh','Danh sách','thanh trượt'),0)
  assert.equal(matchScore('nhờ AI','Mục tiêu và thành viên','nhóm vai trò'),0)
  assert.equal(requestGoal('nhờ AI'),'scope')
  assert.equal(matchScore('anh','Xin phép dùng ảnh'),4)
  assert.equal(matchScore('ai','Ngày mai'),0)
  assert.ok(matchScore('trư','Hạn trước ngày in')>0)
  assert.ok(matchScore('文字','我的文字資料')>0)
  assert.ok(matchScore('研修','今期の研修')>0)
  assert.ok(matchScore('확인','다시확인')>0)
  assert.equal(matchScore('??','Hạn'),0)
  assert.equal(matchScore('','Hạn'),1)
})
