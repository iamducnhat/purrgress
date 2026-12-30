// Concrete questions with a reproducible example. Keep private work out of public examples.
export const searchGuides = [
  {
    id: 'local',
    slug: 'how-to/track-projects-without-an-account',
    target: '&start=1',
    related: ['import', 'ai'],
    en: {
      category: 'Browser projects',
      title: 'Track a project without signing up',
      intro:
        'Start a free project in this browser. For a short assignment, you may only need a checklist and a copy you can take home.',
      action: 'Start a browser project',
      figure: [
        'Where does the work go?',
        'Save in browser',
        'This browser profile',
        'Download JSON',
        'A file you control',
        'Copy to account',
        'Another copy online',
      ],
      parts: [
        [
          'Start on your own device',
          'Paste three tasks into the new project form. Choose this browser as the destination. Close the tab, return to Projects in the same browser profile and open your board. You can keep working without signing in.',
        ],
        [
          'Move to a laptop',
          'Download the project as JSON before you leave. On your laptop, open the import screen, choose the file and check the preview. This is a snapshot. Editing the laptop copy won’t update the original.',
        ],
        [
          'Bring in a teammate',
          'Sign in, open the project settings and choose where to save the project. Copy it to your account if you want to keep both versions. Invite the other person from the account copy. Agree on which board you’ll edit together.',
        ],
      ],
      note: 'Clearing browser data can erase a local project. Use a temporary session on a shared computer and export your work before leaving.',
    },
    vi: {
      category: 'Lưu trên máy',
      title: 'Quản lý dự án miễn phí mà không cần đăng nhập',
      intro:
        'Bạn có thể bắt đầu ngay trên trình duyệt. Với một bài tập ngắn, đôi khi bạn chỉ cần danh sách việc và một bản sao để mang về nhà.',
      action: 'Tạo dự án trên trình duyệt',
      figure: [
        'Dữ liệu nằm ở đâu?',
        'Lưu trên trình duyệt',
        'Hồ sơ trình duyệt này',
        'Tải JSON',
        'Tệp trên máy',
        'Chép lên tài khoản',
        'Thêm một bản trên mạng',
      ],
      parts: [
        [
          'Bắt đầu trên máy cá nhân',
          'Dán ba việc vào ô tạo dự án và chọn lưu trên trình duyệt này. Thử đóng thẻ, mở lại mục Dự án trong cùng hồ sơ trình duyệt rồi chọn bảng vừa tạo. Bạn có thể làm tiếp mà chưa cần đăng nhập.',
        ],
        [
          'Chuyển sang laptop',
          'Tải dự án dưới dạng JSON. Trên laptop, mở màn hình nhập, chọn tệp đó và kiểm tra bản xem trước. Từ đây, bạn có hai bản độc lập. Sửa một bản thì bản kia vẫn giữ nguyên.',
        ],
        [
          'Khi cần làm cùng bạn',
          'Đăng nhập, mở Cài đặt dự án rồi chọn Đổi nơi lưu. Nếu muốn giữ cả hai bản, chọn chép lên tài khoản. Mời bạn vào bản trên tài khoản và thống nhất dùng bảng này để cập nhật.',
        ],
      ],
      note: 'Xóa dữ liệu trình duyệt có thể làm mất dự án lưu trên máy. Khi dùng máy chung, hãy vào phiên tạm và tải tệp về trước khi rời máy.',
    },
  },
  {
    id: 'mcp',
    slug: 'how-to/connect-an-mcp-client',
    target: '&focus=mcp#import',
    related: ['ai', 'import'],
    en: {
      category: 'AI and tools',
      title: 'Connect an AI assistant to the Purrgress MCP server',
      intro:
        'Ask an assistant to prepare a project, catch planning errors and give you a private preview. Keep the final decision in your browser.',
      action: 'See connection instructions',
      figure: [
        'Try a two-task plan',
        'Read the format',
        'get_plan_schema',
        'Check the plan',
        'validate_plan',
        'Create a draft',
        'propose_project',
      ],
      parts: [
        [
          'Use a remote MCP client',
          'Add the endpoint below in a client that supports Streamable HTTP. If your chat has no connector settings, use the AI planner instead. A pasted checklist works without a connector.',
        ],
        [
          'Give it a small test',
          'Try “Plan a class interview next week. Get consent before recording. Check the plan and show me the two tasks before sending anything.” Inspect the dates and the dependency. Use fictional names for a test.',
        ],
        [
          'Open the review link yourself',
          'When you approve sending the plan to Purrgress, the assistant can propose a project. The link opens a preview for two hours. Verify the tasks and choose where to save them. Anyone with the full link can see the draft.',
        ],
      ],
      note: 'Validation sends the plan to the server too. Only include content you can share. Connecting a client does not grant it access to your saved boards.',
    },
    vi: {
      category: 'AI và công cụ',
      title: 'Kết nối trợ lý AI với máy chủ MCP của Purrgress',
      intro:
        'Nhờ trợ lý soạn dự án, kiểm tra kế hoạch rồi mở bản nháp riêng để bạn duyệt trên trình duyệt.',
      action: 'Xem cách kết nối',
      figure: [
        'Thử với hai việc',
        'Đọc định dạng',
        'get_plan_schema',
        'Kiểm tra kế hoạch',
        'validate_plan',
        'Tạo bản nháp',
        'propose_project',
      ],
      parts: [
        [
          'Kết nối với máy chủ từ xa',
          'Thêm địa chỉ bên dưới vào trợ lý có hỗ trợ Streamable HTTP. Nếu ứng dụng chat chưa có chỗ thêm kết nối, bạn vẫn có thể dùng công cụ soạn kế hoạch và dán danh sách việc.',
        ],
        [
          'Bắt đầu bằng một ví dụ nhỏ',
          'Thử yêu cầu “Lên lịch phỏng vấn vào tuần sau. Phải xin phép trước khi ghi âm. Cho tôi xem cả hai việc trước khi gửi dữ liệu.” Kiểm tra ngày và thứ tự công việc. Khi thử, hãy dùng tên giả.',
        ],
        [
          'Tự mở liên kết xem trước',
          'Khi bạn đồng ý gửi kế hoạch sang Purrgress, trợ lý có thể tạo bản nháp. Bạn có hai giờ để mở liên kết, kiểm tra từng việc và chọn nơi lưu. Ai có đầy đủ liên kết đều đọc được bản nháp.',
        ],
      ],
      note: 'Bước kiểm tra cũng gửi kế hoạch đến máy chủ. Chỉ dùng nội dung được phép chia sẻ. Trợ lý không tự truy cập được các bảng bạn đã lưu.',
    },
  },
  {
    id: 'evidence',
    slug: 'how-to/document-individual-contributions',
    target: '&lesson=proof#practice',
    related: ['team', 'workload'],
    en: {
      category: 'Group projects',
      title: 'How to document your contribution to a group project',
      intro:
        'A task count misses work like checking sources, reviewing a draft or fixing someone else’s graph. Give each handoff a result that another person can check.',
      action: 'Try the review example',
      figure: [
        'Example handoff',
        'Linh',
        'Checked 12 citations',
        'An',
        'Confirmed 11',
        'Open question',
        'Source for figure 4',
      ],
      parts: [
        [
          'Agree on evidence before work starts',
          'Give each task an owner and write down what counts as done. For a chart, agree on the source table, the units and where to find the finished figure. Keep private files in your school’s approved storage.',
        ],
        [
          'Ask a teammate to check the result',
          'On the shared board, attach a short note or a permitted link when you update the task. Ask someone who can see the source to confirm it or leave a specific question. Keep disputed work visible until it’s resolved.',
        ],
        [
          'Share the record with your instructor',
          'Review the activity history and the report preview. Use a redacted link if names or task details need to stay private. Check the actual preview for sensitive information and revoke the link when the review ends.',
        ],
      ],
      note: 'A confirmation records what a teammate checked. It cannot establish the quality or value of a person’s work on its own.',
    },
    vi: {
      category: 'Bài tập nhóm',
      title: 'Cách ghi lại đóng góp cá nhân trong bài tập nhóm',
      intro:
        'Đếm đầu việc dễ bỏ sót công sức soát nguồn, đọc nháp hay sửa biểu đồ. Mỗi lần bàn giao, hãy ghi một kết quả mà bạn cùng nhóm có thể kiểm tra.',
      action: 'Thử xác nhận một phần việc',
      figure: [
        'Ví dụ bàn giao',
        'Linh',
        'Đã soát 12 trích dẫn',
        'An',
        'Đã xác nhận 11',
        'Cần làm rõ',
        'Nguồn của hình 4',
      ],
      parts: [
        [
          'Thống nhất minh chứng từ đầu',
          'Chọn người phụ trách và ghi rõ khi nào việc được tính là xong. Với biểu đồ, thống nhất bảng số liệu gốc, đơn vị đo và nơi lưu hình cuối. Giữ tài liệu riêng ở nơi trường cho phép.',
        ],
        [
          'Nhờ người khác kiểm tra',
          'Trên bảng chung, kèm ghi chú hoặc đường dẫn được phép chia sẻ khi cập nhật công việc. Nhờ một bạn có quyền xem nguồn xác nhận hoặc nêu câu hỏi cụ thể. Giữ những chỗ chưa thống nhất để cả nhóm xử lý.',
        ],
        [
          'Cho giảng viên xem',
          'Đọc lại lịch sử hoạt động và bản xem trước báo cáo. Nếu có thông tin riêng, chọn bản che bớt nội dung và tự kiểm tra từng chỗ trước khi gửi. Thu hồi liên kết khi kết thúc đánh giá.',
        ],
      ],
      note: 'Lời xác nhận cho biết một người đã kiểm tra gì. Muốn đánh giá chất lượng và công sức, hãy xem cả sản phẩm bàn giao.',
    },
  },
]
