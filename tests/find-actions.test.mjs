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

test('a dedicated tool needs evidence for both topic and intent', () => {
  for (const query of [
    'Tải lịch sử',
    'Đọc câu hỏi chương 4',
    'Lùi hạn bài của Mai',
    'Mở bức ảnh trên điện thoại',
    'Dự án của em',
    'Sửa trang bìa',
    'Chuẩn bị bài thuyết trình',
    'the weekly meeting',
    'meeting notes',
    'Don’t share my report',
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
