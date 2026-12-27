import { translator } from './i18n.ts'
import { examplePlan } from './example-language.ts'
import type { Language } from './languages.ts'
import { SAMPLE_PLAN } from './sample-plan.ts'
import { withReview } from './task-presets.ts'
import { attachProcedure } from './workflow.ts'
import {
  projectTemplate,
  procedureTemplate,
  inferFields,
  templateBody,
  type Template,
  type Field,
  type Category,
} from './templates.ts'
import type { Procedure, ProjectPlan, Subtask, WorkflowNode } from './types.ts'
import solo from '../contracts/examples/solo.json' with { type: 'json' }

export const originals = [
  'photo-book',
  'launch-week',
  'study-plan',
  'proof-pages',
  'field-notes',
  'release-check',
  'print-run',
] as const
export type OriginalId = (typeof originals)[number]
const cache = new Map<Language, Record<OriginalId, Template>>()
function check(id: string, title: string, steps = 1, unit?: string): Subtask {
  return {
    id,
    title,
    kind: steps > 1 ? 'slider' : 'check',
    steps,
    value: 0,
    ...(steps > 1 && unit ? { unit } : {}),
  }
}
function step(
  id: string,
  chainId: string,
  title: string,
  instructions: string,
  partIds: string[],
  dependsOn: string[] = [],
): WorkflowNode {
  return { id, chainId, title, instructions, partIds, dependsOn }
}
function finish(template: Template, name: string, category: Category, fields: Field[]): Template {
  return { ...template, name, category, fields: inferFields(templateBody(template), fields) }
}

export function libraryOriginals(language: Language) {
  const previous = cache.get(language)
  if (previous) return previous
  const t = translator(language)
  const proof: Procedure = {
    workflow: {
      title: t('Soát bản in'),
      chains: [{ id: 'proof', title: t('Soát bản in') }],
      nodes: [
        {
          ...step(
            'read',
            'proof',
            t('Đọc {{pages}} trang'),
            t('Đọc từ cuối lên để dễ phát hiện lỗi chính tả. Ghi cả số trang và dòng.'),
            ['pages'],
          ),
          output: t('Danh sách lỗi'),
        },
        {
          ...step(
            'compare',
            'proof',
            t('Đối chiếu bản đã sửa'),
            t('Mở hai bản cạnh nhau. Đối chiếu từng dòng đã đánh dấu và nhìn lại chỗ ngắt trang.'),
            ['fixed', 'breaks'],
          ),
          input: t('Danh sách lỗi'),
        },
      ],
    },
    subtasks: [
      check('pages', t('Đọc {{pages}} trang'), 24, t('trang')),
      check('fixed', t('Không còn lỗi đã đánh dấu')),
      check('breaks', t('Ngắt trang đúng chỗ')),
    ],
  }
  const interview: Procedure = {
    workflow: {
      title: t('Phỏng vấn và ghi chép'),
      chains: [{ id: 'notes', title: t('Phỏng vấn và ghi chép') }],
      nodes: [
        step(
          'ask',
          'notes',
          t('Hỏi ý kiến {{guest}}'),
          t('Nói rõ bài sẽ đăng ở đâu. Chỉ bật máy ghi âm sau khi họ đồng ý.'),
          ['consent'],
        ),
        step(
          'quotes',
          'notes',
          t('Xác nhận lời trích dẫn'),
          t('Ghi lại câu trả lời cùng mốc thời gian. Gửi đoạn trích cho {{guest}} đọc lại.'),
          ['checked', 'approval'],
        ),
      ],
    },
    subtasks: [
      check('consent', t('Đã có sự đồng ý')),
      check('checked', t('Đã đối chiếu bản ghi')),
      check('approval', t('Xác nhận lời trích dẫn')),
    ],
  }
  const release: Procedure = {
    workflow: {
      title: t('Kiểm tra trước khi ra mắt'),
      chains: [
        { id: 'qa', title: t('Kiểm thử') },
        { id: 'news', title: t('Thông báo ra mắt') },
      ],
      nodes: [
        {
          ...step(
            'open',
            'qa',
            t('Mở {{app}} lần đầu'),
            t(
              'Dùng một hồ sơ trống. Hoàn thành việc đầu tiên rồi tải lại trang để kiểm tra dữ liệu.',
            ),
            ['devices', 'saved'],
          ),
          criteria: t('Dữ liệu vẫn còn sau khi tải lại'),
        },
        {
          ...step(
            'write',
            'news',
            t('Viết lời giới thiệu {{app}}'),
            t('Mô tả một việc cụ thể người đọc có thể thử. Mở liên kết trong cửa sổ riêng tư.'),
            ['link'],
          ),
          output: t('Thông báo ra mắt'),
        },
        step(
          'release',
          'news',
          t('Đăng thông báo'),
          t(
            'Kiểm tra lại phiên bản đang chạy rồi đăng thông báo. Lưu đường dẫn để theo dõi phản hồi.',
          ),
          ['post'],
          ['open'],
        ),
      ],
    },
    subtasks: [
      check('devices', t('Thử trên {{devices}} thiết bị'), 3, t('thiết bị')),
      check('saved', t('Dữ liệu vẫn còn sau khi tải lại')),
      check('link', t('Liên kết mở được khi chưa đăng nhập')),
      check('post', t('Đăng thông báo')),
    ],
  }
  const title = (value: string): Field => ({
    key: 'book',
    label: t('Tên sách'),
    type: 'text',
    default: value,
  })
  const pages = (target: string, count: string): Field => ({
    key: 'pages',
    label: t('Số trang'),
    type: 'number',
    default: count,
    targets: [target],
  })
  const devices = (target: string): Field => ({
    key: 'devices',
    label: t('Số thiết bị'),
    type: 'number',
    default: '3',
    targets: [target],
  })
  const app: Field = { key: 'app', label: t('Tên ứng dụng'), type: 'text', default: 'Purrgress' }
  const photos = structuredClone(examplePlan(SAMPLE_PLAN, language))
  const photoTitle = photos.project.name
  photos.project.name = '{{book}}'
  const notes = structuredClone(examplePlan(solo as ProjectPlan, language))
  const bookTitle = notes.project.name
  notes.project.name = '{{book}}'
  notes.tasks[0] = {
    ...notes.tasks[0],
    startDate: '2027-03-01',
    dueDate: '2027-03-05',
    subtasks: [check('pages', t('Đọc {{pages}} trang'), 12, t('trang'))],
  }
  const launch = structuredClone(notes)
  const introduction = t(
    'Dành một tuần để kiểm thử, quay bản demo và mở ứng dụng cho người dùng đầu tiên.',
  )
  const titles = [
    t('Chọn một việc để người dùng thử'),
    t('Quay bản demo'),
    t('Kiểm tra trước khi ra mắt'),
    t('Ghi lại phản hồi đầu tiên'),
    t('Xếp lịch sửa lỗi'),
  ]
  launch.project = {
    ...launch.project,
    name: '{{app}} · ' + t('Thông báo ra mắt'),
    objective: introduction,
    successCriteria: [titles[3], titles[4]],
  }
  launch.goals = [{ id: 'release', name: t('Ra mắt một ứng dụng'), successCriteria: titles[3] }]
  launch.tasks = titles.map((taskName, i) => ({
    ...notes.tasks[1],
    id: 'task-' + i,
    goalId: 'release',
    title: taskName,
    description: taskName,
    definitionOfDone: taskName,
    dependsOn: i ? ['task-' + (i - 1)] : [],
    startDate: '2027-03-0' + [1, 2, 3, 5, 7][i],
    dueDate: '2027-03-0' + [1, 2, 4, 6, 7][i],
  }))
  let serial = 0
  launch.tasks[2] = attachProcedure(launch.tasks[2], release, () => 'launch-' + ++serial)
  const target = launch.tasks[2].subtasks![0].id
  const print = withReview(
    {
      ...notes.tasks[0],
      title: t('Duyệt sách ảnh trước khi in'),
      description: t('Đối chiếu tên người và địa điểm trong chú thích với ảnh gốc.'),
      definitionOfDone: '',
      status: 'todo',
      subtasks: [{ ...check('sheets', t('Soát {{quantity}} trang'), 4, t('trang')), weight: 6 }],
    },
    t,
    () => 'print-' + ++serial,
  )
  print.workflow.nodes[0].title = t('Soát ảnh và chú thích')
  print.workflow.nodes[3].instructions = t(
    'Gửi bản đã duyệt cho nhà in. Kiểm tra lại đường dẫn trước khi gửi.',
  )
  const result = {
    'photo-book': finish(
      projectTemplate(
        photos,
        t('Chọn ảnh, xin phép nhân vật, dàn trang và duyệt bản in trong bốn tuần.'),
      ),
      t('Sách ảnh độc lập'),
      'creative',
      [title(photoTitle)],
    ),
    'study-plan': finish(
      projectTemplate(notes, t('Đọc một chương, ghi lại các ý chính rồi tự nghĩ một ví dụ.')),
      t('Ghi chú khi đọc sách'),
      'study',
      [title(bookTitle), pages('read-chapter.pages', '12')],
    ),
    'launch-week': finish(
      projectTemplate(launch, introduction),
      t('Ra mắt một ứng dụng'),
      'engineering',
      [app, devices('task-2.' + target)],
    ),
    'proof-pages': finish(
      procedureTemplate(
        proof,
        language,
        t('Đọc từng trang, ghi lại lỗi và kiểm tra lần cuối trước khi gửi nhà in.'),
      ),
      proof.workflow.title,
      'creative',
      [pages('pages', '24')],
    ),
    'field-notes': finish(
      procedureTemplate(
        interview,
        language,
        t('Xin phép ghi âm, đặt câu hỏi và xác nhận lời trích dẫn trước khi đăng.'),
      ),
      interview.workflow.title,
      'work',
      [{ key: 'guest', label: t('Người được phỏng vấn'), type: 'text', default: 'Mai' }],
    ),
    'release-check': finish(
      procedureTemplate(
        release,
        language,
        t(
          'Một nhánh kiểm thử ứng dụng, một nhánh chuẩn bị thông báo. Chỉ phát hành khi cả hai đã xong.',
        ),
      ),
      release.workflow.title,
      'engineering',
      [app, devices('devices')],
    ),
    'print-run': finish(
      procedureTemplate(
        print,
        language,
        t('Soát từng trang của mỗi bản dịch. Nếu phát hiện lỗi, sửa xong rồi mới gửi nhà in.'),
      ),
      print.workflow.title,
      'creative',
      [
        { key: 'pages', label: t('Trang mỗi bản'), type: 'number', default: '2' },
        { key: 'languages', label: t('Số ngôn ngữ'), type: 'number', default: '2' },
        {
          key: 'quantity',
          label: t('Tổng số trang cần soát'),
          type: 'number',
          formula: 'pages * languages',
          targets: ['sheets'],
        },
      ],
    ),
  }
  cache.set(language, result)
  return result
}
