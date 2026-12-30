const messages = {
  home: 'Dự án',
  nav: 'Chính sách và hỗ trợ',
  language: 'English',
  updated: 'Áp dụng từ 28/12/2026',
  contents: 'Trong trang này',
  top: 'Lên đầu trang',
  print: 'In hoặc lưu',
  operator: 'Nguyen Duc Nhat · Việt Nam',
  terms: {
    title: 'Điều khoản sử dụng',
    intro:
      'Bạn có thể lập kế hoạch trên máy này mà không cần tài khoản. Điều khoản dưới đây áp dụng cho dịch vụ tại purrgress.app, gồm tài khoản, thư viện mẫu và báo cáo chia sẻ.',
    sections: [
      [
        'Ai vận hành Purrgress',
        'Nguyen Duc Nhat vận hành Purrgress tại Việt Nam. Bạn có thể [gửi yêu cầu hỗ trợ](/help) để hỏi, khiếu nại hoặc xử lý vấn đề về tài khoản. [Quyền riêng tư](/privacy) giải thích từng tính năng sử dụng dữ liệu ra sao. Nếu bạn tải mã nguồn hoặc tự vận hành một bản riêng, hãy xem [giấy phép mã nguồn](/LICENSE.txt).',
      ],
      [
        'Tài khoản và thiết bị',
        'Chỉ tạo tài khoản khi bạn đủ điều kiện chấp nhận điều khoản tại nơi bạn sống. Nếu bạn dưới 16 tuổi hoặc cần cha mẹ hay người giám hộ cho phép, hãy cùng họ xem qua dịch vụ và xin phép trước. Việc giáo viên hay bạn cùng nhóm thêm tên ai đó vào dự án chưa thể hiện sự đồng ý của người ấy.',
        'Giữ kín thông tin đăng nhập và lời mời. Đăng xuất sau khi dùng máy chung. Người dùng máy sau bạn vẫn có thể thấy dự án lưu trong trình duyệt. Hãy tải bản sao trước khi xóa dữ liệu trình duyệt hoặc đổi máy.',
      ],
      [
        'Nội dung và bản sao',
        'Bạn giữ quyền đối với nội dung của mình. Bạn cho phép Purrgress lưu, định dạng, sao lưu và hiển thị nội dung trong phạm vi cần thiết cho tính năng bạn chọn. Chỉ đăng tải những gì bạn có quyền sử dụng. Xin phép trước khi nêu tên ai đó hoặc chia sẻ minh chứng của họ, kể cả trong bài tập nhóm.',
        'Khi chia sẻ mẫu hoặc bản dịch, bạn cho phép người có quyền xem sao chép và chỉnh sửa cho dự án của họ. Chủ mẫu chọn bản dịch sẽ đăng. Bạn có thể gỡ nội dung đã đăng. Những bản người khác đã sao chép vẫn còn. Hãy bỏ tên thật, ghi chú riêng và thông tin bí mật khỏi mẫu.',
      ],
      [
        'Phân quyền, minh chứng và báo cáo',
        'Chủ dự án quản lý lời mời, vai trò, yêu cầu minh chứng và liên kết báo cáo. Báo cáo ghi lại dự án tại một thời điểm. Ai giữ liên kết cũng có thể đọc cho đến khi liên kết hết hạn, tạm dừng hoặc bị thu hồi. Hãy xem trước khi gửi. Người đọc có thể đoán ra nội dung đã ẩn qua ngày tháng hoặc bối cảnh nhóm.',
        'Mỗi lượt xác nhận thể hiện nhận xét của một thành viên về một lần cập nhật. Mức xác nhận dựa trên số người độc lập đã xác nhận. Con số đó không đo được công sức, không ghi nhận hết mọi đóng góp và không quyết định điểm số. Hãy hỏi cả nhóm về việc làm ngoài bảng hoặc cập nhật còn ý kiến khác nhau. Nếu thấy lạm dụng, hãy [báo cho Purrgress](/help?topic=report).',
      ],
      [
        'AI và công cụ kết nối',
        'Đọc kỹ đề xuất trước khi áp dụng. AI có thể bỏ sót tên riêng hoặc hiểu sai kế hoạch. Trợ lý bạn tự dùng có quy định dữ liệu riêng. Đừng gửi mật khẩu, hồ sơ học sinh hay nội dung bạn không được phép tiết lộ. Bạn chọn có gửi tên công việc cho Nace rà soát hay không.',
      ],
      [
        'Tôn trọng người khác',
        'Không mạo danh, làm giả xác nhận, quấy rối, đăng dữ liệu riêng tư trái phép, cản trở dịch vụ hoặc tìm cách truy cập dự án của người khác khi chưa được phép. Tuân thủ quy định của trường về ghi nguồn và dùng AI. Nếu phát hiện lỗi bảo mật, hãy [báo riêng](/security).',
      ],
      [
        'Gói dịch vụ và thanh toán',
        'Trước khi trả tiền, hãy kiểm tra giá, thuế, ngày gia hạn và bên bán trên trang thanh toán. Polar Sandbox chỉ dùng dữ liệu thử. Xem [thanh toán, hủy gói và hoàn tiền](/refunds) để biết quyền lợi và cách yêu cầu hỗ trợ. Chỉ mua khi bạn có quyền thanh toán.',
      ],
      [
        'Thay đổi, quyền truy cập và khiếu nại',
        'Purrgress có thể giới hạn quyền truy cập để ngăn lạm dụng, bảo vệ dữ liệu hoặc thực hiện nghĩa vụ pháp lý. Khi có thể thông báo an toàn, Purrgress sẽ nêu lý do. Bạn có thể yêu cầu xem xét lại qua mục Hỗ trợ. Bạn có thể dừng sử dụng, hủy riêng gói thuê bao và yêu cầu xóa tài khoản. Hãy tải dữ liệu cần giữ trước.',
        'Dịch vụ có thể gặp lỗi hoặc gián đoạn. Hãy giữ một bản sao riêng của tài liệu quan trọng. Khi có thay đổi đáng kể, Purrgress sẽ công bố ngày áp dụng và xin lại ý kiến khi cần. Bạn có thể gửi khiếu nại qua mục Hỗ trợ. Bạn vẫn có các quyền theo luật áp dụng, kể cả quyền liên hệ cơ quan bảo vệ người tiêu dùng, cơ quan bảo vệ dữ liệu hoặc tòa án có thẩm quyền.',
      ],
    ],
  },
  privacy: {
    updated: 'Cập nhật ngày 30/12/2026',
    title: 'Quyền riêng tư',
    intro:
      'Đăng nhập không tự đưa dự án trên máy lên tài khoản. Bạn chọn từng dự án để sao chép, di chuyển hoặc chia sẻ.',
    sections: [
      [
        'Ai xử lý dữ liệu',
        'Nguyen Duc Nhat vận hành Purrgress tại Việt Nam. Bạn có thể liên hệ riêng qua mục [Hỗ trợ](/help?topic=data). Thông báo này áp dụng tại purrgress.app. Trường học, nhóm làm việc hoặc bên tự vận hành Purrgress có thể quy định riêng về nội dung họ yêu cầu bạn chia sẻ.',
      ],
      [
        'Trên máy này',
        'Trình duyệt lưu dự án cục bộ, bản nháp, tùy chọn, phiên đăng nhập và lựa chọn chia sẻ dữ liệu sử dụng. Ai dùng cùng hồ sơ trình duyệt cũng có thể thấy công việc lưu ở đây. Xóa dữ liệu trang có thể làm mất bản cục bộ. Hãy xuất JSON trước. Tệp có thể chứa tên người, ghi chú và liên kết.',
        'Nếu dùng máy chung, bạn có thể mở phiên tạm khi tạo dự án hoặc đăng nhập. Tab mới không mang theo các dự án trong trình duyệt. Tải lại, đóng tab hoặc kết thúc phiên sẽ xóa các bản chỉ lưu trong tab tạm. Hãy xuất JSON nếu muốn giữ một bản. Tab cũ vẫn mở. Phiên tạm không xóa lịch sử trình duyệt, tệp đã tải, dữ liệu trên tài khoản hay bản đã gửi đi.',
        'Danh sách Gần đây lưu mã của tối đa tám mục bạn đã mở trong mỗi dự án trên trình duyệt này. Danh sách không lưu câu bạn gõ. Bạn có thể xóa danh sách trong mục Tìm thao tác. Khi bạn đăng nhập, các thao tác đã đánh sao sẽ đồng bộ theo tài khoản. Với dự án trên tài khoản, các công việc đã đánh sao cũng được đồng bộ. Chỉ bạn thấy dấu sao của mình.',
        'Khi bạn mở trang, Cloudflare nhận yêu cầu và xử lý thông tin kết nối như địa chỉ IP để chuyển nội dung và hạn chế lạm dụng. Purrgress không dùng công cụ theo dõi quảng cáo.',
      ],
      [
        'Khi bạn đăng nhập',
        'Supabase xử lý đăng nhập qua email, phiên truy cập, mã tài khoản, tên hiển thị, thông tin đăng ký passkey và cài đặt. Resend chuyển thư tài khoản. Với passkey, thiết bị xác minh bạn mà không gửi vân tay hay khuôn mặt cho Purrgress. Dữ liệu tài khoản giúp cung cấp dịch vụ, bảo vệ quyền truy cập, ghi nhận phiên bản điều khoản lúc đăng ký và thực hiện nghĩa vụ pháp lý.',
        'Lưu vào tài khoản sẽ gửi kế hoạch và tiến độ tới Supabase. Di chuyển có thể kèm lịch sử gần đây. Sao chép tạo một dự án riêng và giữ bản gốc trong trình duyệt cho đến khi bạn xóa. Dự án trên tài khoản được giữ cho đến khi có yêu cầu xóa được xử lý hoặc theo nghĩa vụ lưu giữ. Đưa dự án vào kho lưu trữ vẫn giữ dữ liệu.',
      ],
      [
        'Người khác thấy gì',
        'Thành viên có thể xem nội dung, phân công, thay đổi, trao đổi và minh chứng theo quyền của mình. Ghép vai trò liên kết một người trong dự án với tài khoản. Lịch sử có thể hiện cả người sửa và người phụ trách. Đồng đội có thể xác nhận hoặc đặt câu hỏi về cập nhật. Ai có mã kết nối đều có thể xem tên hiển thị tương ứng.',
        'Ẩn tên trong báo cáo không đảm bảo ẩn danh. Người biết lịch của nhóm có thể nhận ra thành viên qua ngày, khối lượng và thứ tự làm việc. Hãy xem kỹ báo cáo trước khi tạo liên kết.',
        'Mẫu, tên tác giả, đánh giá, bản dịch và ghi công có thể công khai. Người đọc có thể giữ bản sao. Người có liên kết báo cáo thấy các mục trong bản xem trước. Liên kết hết hạn sau thời gian bạn chọn, tối đa 90 ngày. Thu hồi sẽ xóa bản báo cáo trên máy chủ. Hệ thống dọn các bản hết hạn trong quá trình sử dụng. Người đọc có thể đã lưu bản cũ.',
      ],
      [
        'AI và MCP',
        'Dịch vụ AI bên ngoài thấy nội dung bạn dán hoặc tải lên đó. Máy chủ MCP nhận dữ liệu công cụ gửi để kiểm tra, đề xuất chỉnh sửa hoặc tạo bản nháp. Liên kết bản nháp chứa khóa riêng. Bản nháp mã hóa trên máy chủ hết hạn sau hai giờ. Nhập tệp trực tiếp vào dự án lưu trong trình duyệt không cần AI.',
        'Trình duyệt tìm theo từ khóa ngay trên máy. Trong mục Tìm thao tác, gợi ý bằng AI mặc định tắt. Nếu bạn bật, Purrgress sẽ gửi câu bạn nhập cho Nace AI khi bạn ngừng gõ một lát, kể cả khi chưa nhấn Enter. Mô hình Drex xếp các thao tác có sẵn theo mức độ phù hợp. Yêu cầu gửi cho Nace không kèm bảng dự án hay thông tin tài khoản. Tránh nhập thông tin riêng tư. Bạn có thể tắt ngay trong ô tìm kiếm để dừng các yêu cầu tiếp theo. Lựa chọn này đồng bộ theo tài khoản.',
        'Supabase kiểm tra gói, lựa chọn của bạn và quyền truy cập dự án nếu bạn dùng gói Team của nhóm. Để giới hạn lượt dùng, Supabase lưu số yêu cầu trong phút và ngày gần nhất của mỗi tài khoản. Bộ đếm không lưu nội dung tìm kiếm. Mỗi người có tối đa 20 lượt mỗi phút và 240 lượt mỗi ngày theo giờ UTC. Dịch vụ cũng có giới hạn chung theo ngày. Bạn luôn có thể tìm theo từ khóa.',
        'Nếu bạn nhờ AI gợi ý phần nên ẩn, Nace AI nhận những tên công việc hợp lệ bạn chọn và nhóm thông tin cần tìm. Tên việc có thể chứa dữ liệu cá nhân. Hãy bỏ qua các tên nhạy cảm. Bạn có thể tự ẩn tên và bỏ qua AI. Xem [cách Nace xử lý dữ liệu](https://www.nace.ai/policies/privacy-policy).',
      ],
      [
        'Thống kê và thanh toán',
        'Dữ liệu sử dụng mặc định tắt. Bạn có thể đổi trong mục Dữ liệu sử dụng. Global Privacy Control và Do Not Track cũng tắt thống kê tùy chọn. Nếu bạn đồng ý, chúng tôi đếm các thao tác như tìm lệnh, mời người, chia sẻ báo cáo đầy đủ hoặc đã ẩn chi tiết, chạm giới hạn và chọn gói. Bộ đếm chỉ nhận tên sự kiện và nhãn có sẵn. Từ khóa, nội dung dự án, mã tài khoản, đường dẫn và thông tin thanh toán đều được loại ra. Bộ đếm vận hành ghi công cụ và kết quả để kiểm tra độ ổn định. Số liệu tổng hợp ẩn danh có thể còn lại sau khi bạn tắt.',
        'Khi bạn mở trang thanh toán, Polar xử lý thông tin thanh toán. Purrgress dùng mã tham chiếu tài khoản, đơn hàng, trạng thái và gói bạn chọn để mở quyền, xử lý hoàn tiền và lưu chứng từ bắt buộc. Thông tin thẻ được gửi cho bên xử lý thanh toán. Chúng tôi thống kê riêng các phiên thanh toán, thuê bao, đơn đã trả tiền và khoản hoàn tiền.',
      ],
      [
        'Nhà cung cấp và biện pháp bảo vệ',
        'Cloudflare, Supabase, Resend và khi bạn sử dụng, Nace và Polar có thể xử lý dữ liệu ở nước ngoài, kể cả Hoa Kỳ. Quy định từng nơi có thể khác nhau. Xem thông báo của [Cloudflare](https://www.cloudflare.com/privacypolicy/), [Supabase](https://supabase.com/privacy), [Resend](https://resend.com/legal/privacy-policy) và [Polar](https://polar.sh/legal/privacy-policy).',
        'Purrgress dùng HTTPS, kiểm tra vai trò, giới hạn liên kết báo cáo và kiểm soát truy cập. Dịch vụ có thể đọc dữ liệu dự án trên tài khoản để cung cấp tính năng. Tránh đưa hồ sơ nhạy cảm vào dự án. Bản sao lưu, hồ sơ xét lạm dụng và chứng từ bắt buộc theo luật hoặc thuế có thể còn sau khi xóa trên ứng dụng.',
      ],
      [
        'Quyền lựa chọn và yêu cầu của bạn',
        'Bạn có thể sửa hồ sơ, xuất dự án, thu hồi liên kết, rút lại đồng ý, yêu cầu truy cập, chỉnh sửa, hạn chế, chuyển, phản đối xử lý hoặc xóa dữ liệu. Hãy [gửi yêu cầu riêng](/help?topic=data) và lưu mã tra cứu. Purrgress có thể cần xác minh bạn trước khi xử lý. Gửi yêu cầu chưa xóa tài khoản ngay. Xóa tài khoản có thể ảnh hưởng đến dự án chung. Bản người khác đã sao chép vẫn còn.',
        'Mục Hỗ trợ lưu chủ đề, nội dung, ngôn ngữ, thời điểm, phản hồi và bản băm mã tra cứu. Bạn chọn có đính kèm mã tài khoản đã xác thực hay không. Mã hết hạn sau 30 ngày. Hệ thống xóa phiếu hết hạn khi hộp thư được dùng lần tiếp theo. Ai có mã cũng đọc được phản hồi. Đừng gửi mật khẩu, mã đăng nhập hay giấy tờ tùy thân.',
        'Cha mẹ hoặc người giám hộ có thể liên hệ về dữ liệu của trẻ. Nếu người khác chia sẻ trái phép nội dung của bạn, hãy nêu mã tham chiếu công khai hoặc ngày xảy ra, tránh chuyển tiếp liên kết riêng. Bạn có thể khiếu nại tới cơ quan có thẩm quyền. Purrgress sẽ ghi ngày cập nhật khi có thay đổi quan trọng và xin lại ý kiến khi cần.',
      ],
    ],
  },
  security: {
    title: 'Bảo mật',
    intro:
      'Nếu nghi có người xem được nội dung ngoài ý muốn, hãy thu hồi liên kết hoặc lời mời trước. Sau đó báo riêng cho Purrgress.',
    sections: [
      [
        'Báo lỗi bảo mật',
        'Gửi [báo cáo riêng qua GitHub](https://github.com/iamducnhat/purrgress/security/advisories/new) hoặc [yêu cầu hỗ trợ](/help?topic=report). Nêu tính năng, thời điểm và điều đáng lẽ phải xảy ra. Chỉ dùng dữ liệu thử do bạn tạo. Bỏ liên kết riêng, ảnh dự án của người khác, mã đăng nhập, khóa API và passkey.',
        'Nếu thấy dữ liệu của người khác, hãy dừng lại. Đừng sao chép hay đưa nội dung đó lên nơi công khai.',
      ],
      [
        'Giữ an toàn cho tài khoản',
        'Dùng passkey hoặc mật khẩu riêng. Giữ quyền truy cập email khôi phục. Gỡ passkey bạn không còn kiểm soát. Kiểm tra vai trò, lời mời đang chờ và các kết nối. Tắt mã kết nối nếu bị lộ. Đăng xuất khi dùng máy chung và xóa những bản trên máy bạn không cần nữa.',
      ],
      [
        'Trước khi gửi liên kết',
        'Lời mời bằng liên kết cấp quyền cho người đủ điều kiện đầu tiên chấp nhận. Muốn mời đúng một người, hãy gửi lời mời theo tên. Ai có liên kết báo cáo đều đọc được nội dung trong bản xem trước. Dữ liệu chuyển cho AI có thể gồm chi tiết dự án. Chỉ chia sẻ phần cần thiết và đặt hạn ngắn.',
      ],
      [
        'Phạm vi bảo vệ',
        'Máy chủ kiểm tra vai trò và cấu trúc thay đổi. Báo cáo dùng liên kết riêng chỉ để đọc. Người xem không thể sửa dự án qua báo cáo. Gợi ý của AI và nhận xét của đồng đội đều có thể sai. Xem [cách Purrgress xử lý dữ liệu](/privacy) trước khi chia sẻ thông tin nhạy cảm.',
      ],
    ],
  },
  refunds: {
    title: 'Thanh toán và hoàn tiền',
    intro:
      'Bạn có thể dùng miễn phí dự án lưu trong trình duyệt. Màn hình có chữ Polar Sandbox là bản thử và không thu tiền thật.',
    sections: [
      [
        'Bạn mua gì',
        'Pro có giá 4 USD mỗi tháng và Team có giá 10 USD mỗi tháng. Gói tự gia hạn hằng tháng cho đến khi bạn hủy. Cả báo cáo đầy đủ lẫn báo cáo ẩn nội dung đều miễn phí. Free có một liên kết đang hoạt động cho mỗi dự án. Pro và Team có tối đa mười. Trước khi trả tiền, hãy kiểm tra số tiền cuối cùng, thuế và ngày gia hạn trên Polar.',
      ],
      [
        'Trước ngày gia hạn',
        'Quản lý thuê bao từ tài khoản hoặc liên kết trong biên nhận của Polar. Hủy trước kỳ tiếp theo để tránh lần thu kế tiếp. Trang quản lý cho biết ngày kết thúc quyền sử dụng. Xóa dự án hay đóng trình duyệt không hủy gói.',
      ],
      [
        'Yêu cầu hoàn tiền',
        'Nếu bị tính sai, thu trùng hoặc chưa nhận được quyền đã mua, hãy [gửi yêu cầu về thanh toán](/help?topic=billing) hoặc liên hệ bên bán trên biên nhận. Nêu mã đơn hàng, ngày và vấn đề bạn gặp. Đừng gửi số thẻ hay mật khẩu. Yêu cầu được xem xét theo [điều khoản dành cho người mua của Polar](https://polar.sh/legal/checkout-buyer-terms) và luật bảo vệ người tiêu dùng áp dụng.',
        'Khi kết thúc gói trả phí, bạn vẫn giữ dự án và quyền truy cập hiện có. Các liên kết báo cáo giữ ngày hết hạn cũ. Hãy thu hồi bớt hoặc đợi các liên kết hết hạn để cập nhật theo hạn mức Free. Khi hoàn tiền, các quyền của gói trả phí có thể kết thúc sớm. Bạn vẫn có quyền hủy, rút lại, yêu cầu khắc phục hoặc khiếu nại giao dịch theo luật.',
      ],
    ],
  },
  help: { title: 'Hỗ trợ', intro: 'Gửi yêu cầu riêng hoặc dùng mã tra cứu để đọc câu trả lời.' },
}

export default messages
