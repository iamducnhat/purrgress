# Lập kế hoạch bằng AI trong Purrgress

Bạn có thể dừng ở bản nháp, đổi người, bỏ một việc, sửa đầu vào hoặc lên lịch lại rồi mới tạo dự án. Ứng dụng không có ô nhập khóa AI cá nhân. Mỗi cách lập kế hoạch dưới đây cho phép bạn kiểm tra điểm đến của dữ liệu trước khi dùng.

Khi tạo dự án, mục **Ngôn ngữ dự án** quyết định ngôn ngữ của bản kế hoạch AI và tên các kỳ tạo tự động. Bạn có thể dùng giao diện tiếng Việt để lập kế hoạch tiếng Anh, Nhật, Hàn, Trung giản thể, Pháp, Tây Ban Nha hoặc Bồ Đào Nha. Trình đơn quả địa cầu chỉ đổi tiếng hiển thị.

## AI trên Mac

Chạy `npm run local`. Lệnh `npm run prepare:apple` tạo chương trình Swift cục bộ và in các ngôn ngữ hiện có. Khi mô hình sẵn sàng và hỗ trợ ngôn ngữ dự án, bước cuối có nút **Nhờ AI chia việc**. Trang gửi bản mô tả đến `/api/plan` trên chính máy. Bộ xử lý dùng [Foundation Models và guided generation của Apple](https://developer.apple.com/videos/play/wwdc2025/259/) qua `platform/apple/Planner.swift`. Không gửi yêu cầu này đến OpenAI hay cấp công cụ cho mô hình.

Bắt đầu bằng các câu ngắn. Tách rõ thứ đã có, việc cần làm và giới hạn.

```text
Đã có 160 ảnh gốc và danh sách người trong ảnh.
Chỉ dùng ảnh được phép in.
Bản in thử cần được duyệt màu trước khi đặt in 50 cuốn.
Chưa gửi sách cho người tham gia.
```

Đặt việc duyệt màu thành một mốc có tiêu chí và ngày cụ thể. Với mỗi mốc, ứng dụng hỏi mô hình cần chuẩn bị gì, gắn đầu ra của khâu trước vào khâu sau và giữ nguyên tên kết quả, ngày cùng tiêu chí bạn giao. Mục tiêu bị bỏ sót được xét riêng. Khi các nhánh độc lập, chúng có thể chạy song song. Các liên kết gián tiếp thừa được rút gọn. Nếu chưa có mốc, mô hình soạn danh sách từ mục tiêu và tiêu chí hoàn tất.

Ứng dụng cấp ID, kiểm tra chỉ số mà mô hình trả về, đối chiếu kỳ và từ chối đồ thị sai. Việc mới ở trạng thái chờ làm. Người có 0 giờ không được tự động giao việc. Bản trên Mac để trống số phút ước tính. Bạn có thể điền ước tính trên từng thẻ để bảng tính tải theo kỳ.

Sau khi tạo việc, nếu còn đủ thời gian và ngữ cảnh, mô hình xem lại danh sách để nối từng tiêu chí với thẻ liên quan. Lượt đối chiếu này hỗ trợ tối đa 10 tiêu chí và chỉ được chọn trong các việc đã có. Ứng dụng đối chiếu thêm những cụm số đi cùng đơn vị như “24 trang” nếu có đúng một việc chứa cụm đó. Khi không tìm được liên kết, ứng dụng vẫn giữ tiêu chí để bạn kiểm tra. Mở **Từng tiêu chí đã có việc tương ứng chưa?** và bấm tên việc để xem hoặc sửa thẻ. Liên kết gợi ý chỉ có trên bản nháp và không làm tăng tiến độ.

Giới hạn mỗi lần sinh là 6 mục tiêu, 6 mốc, 12 người, 24 kỳ và tối đa 5.000 ký tự ghi chú cộng trích đoạn. Gói yêu cầu tối đa 48 KiB. Mô hình trên máy có thể cần nội dung ngắn hơn tùy ngôn ngữ. Một lượt có tối đa 90 giây và có thể hủy. Khi gặp lỗi, giữ nguyên phần đã điền để sửa hoặc tự thêm việc. Giới hạn sinh kế hoạch tách khỏi giới hạn nhập tệp.

## AI của ứng dụng

Mục này chỉ hiện khi đã có tài khoản hợp lệ và cấu hình từ [người vận hành](../../supabase/README.md). Bản web tĩnh tắt kết nối này. Hệ thống báo số lượt còn lại trước khi chạy.

Trình duyệt chuyển mô tả, lịch, mốc, người tham gia và phần trích đã chọn tới máy chủ ứng dụng. Khi lập yêu cầu gửi tới nhà cung cấp, máy chủ chỉ lấy vai trò và số phút khả dụng từ danh sách người. Tên dự án, mô tả, mục tiêu, tiêu chí, lịch, ghi chú hay đoạn trích vẫn có thể chứa tên thật. Xóa thông tin riêng ngay trong các trường này trước khi gửi. Bộ lọc một số mẫu khóa bí mật không thể phát hiện toàn bộ dữ liệu nhạy cảm.

Máy chủ sắp xếp phần mô tả thành dữ liệu đầu vào, tách khỏi chỉ dẫn hệ thống. Một yêu cầu [Responses API](https://developers.openai.com/api/reference/resources/responses/methods/create/) dùng `store: false`, phản hồi theo schema chặt, tối đa 24 việc và 7.600 token đầu ra. Dữ liệu gửi mô hình tối đa 22.000 byte. Cấu hình đó không phải cam kết về mọi chính sách lưu trữ của nhà cung cấp. Không cấp công cụ thực hiện công việc và không tự động gọi lại để sửa.

Mô hình lập ngược từ tiêu chí nghiệm thu. Mỗi việc cần hành động, đầu ra, cách kiểm tra, mục tiêu, kỳ, người nếu phù hợp và quan hệ trực tiếp với việc tạo đầu vào. Mỗi tiêu chí của dự án có đường dẫn về các việc làm bằng chứng. Kết quả thiếu căn cứ, sai tham chiếu hoặc cần làm rõ sẽ không được xem như bảng hợp lệ. Phần thực thi nằm trong `lib/planning/platform.ts` và `lib/planning/dispatch.ts`.

Với AI nền tảng, máy chủ yêu cầu trường `parts` đúng cấu trúc. Không chia nhỏ thì dùng mảng rỗng. Mỗi việc nhận tối đa 8 phần, toàn bộ bản nháp tối đa 30 phần. Ô tích có một nấc. Thanh trượt cần số lượng kèm đơn vị trong thông tin đầu vào. Các giá trị chưa có dùng `null` trong phản hồi trung gian theo [Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs/). Máy chủ gán ID, đặt tiến độ ban đầu về 0, loại các trường trống và kiểm tra lại cả đồ thị trước khi đưa ra duyệt. Mô hình trên Mac vẫn soạn các việc chính. Có thể thêm phần con ngay khi xem trước.

## Tệp và AI của riêng bạn

- **Nhập JSON** có [hướng dẫn bằng tám ngôn ngữ](../../README.vi.md#chọn-ngôn-ngữ), [schema 1.0](../../contracts/project-plan.v1.schema.json), [schema 1.1](../../contracts/project-plan.v1.1.schema.json), [schema 1.2](../../contracts/project-plan.v1.2.schema.json), [schema 1.3](../../contracts/project-plan.v1.3.schema.json) [schema 1.4](../../contracts/project-plan.v1.4.schema.json) và các tệp mẫu theo ngôn ngữ giao diện. Có thể kéo một tệp JSON UTF-8 tối đa 2 MiB, chọn từ máy hoặc dán văn bản. Lỗi có đường dẫn đến trường cần sửa.
- **Nhờ AI lập kế hoạch** ở bước cuối điền sẵn lịch, dữ liệu của người tham gia và các giới hạn bạn vừa nhập. Phần gửi sang ứng dụng khác có thể chứa tên thành viên. Hãy đọc trước khi dán. Bạn quyết định nhà cung cấp nhận nội dung nào.
- **PDF có chữ, DOCX, TXT và Markdown** được đọc ngay trong trình duyệt. Mỗi tệp tối đa 8 MiB. PDF đọc tới 60 trang đầu, DOCX lấy phần thân và bảng. Mỗi lượt đọc giữ tối đa 102.400 ký tự để chọn lọc. Không thực hiện OCR, chạy macro hay tự mở liên kết trong tài liệu. Bạn có thể dán một đoạn thay cho tệp. Sau khi thay đổi tài liệu, hãy kiểm tra lại lựa chọn gửi đoạn trích.

## Agent qua MCP trên cùng máy

Chạy `npm run local` trên máy của bạn. Trong **Nhập JSON**, mở **Kết nối agent qua MCP**. Cấu hình được sinh theo vị trí chương trình Node, mã nguồn và cổng đang chạy. Bạn tự thêm cấu hình vào ứng dụng hỗ trợ [MCP qua stdio](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports). Bản thử không thay đổi cấu hình agent của bạn.

Hai công cụ `get_display_options` và `suggest_display_settings` giúp người dùng [chọn cách hiển thị](../REMOTE.md#suggest-a-layout). Ứng dụng chỉ lưu thay đổi sau khi người dùng duyệt trong trình duyệt.

1. `get_plan_schema` trả về trường `decisions` cho trọng số và nhánh quyết định của phiên bản 1.4, trường `priorities` cho phiên bản 1.3, schema, ví dụ, [chỉ dẫn lập kế hoạch](02-plan.system.txt) và trường `tracking` gồm schema 1.1, tệp mẫu và [quy tắc chia việc con](TRACKING.txt).
2. `validate_plan` nhận `planJSON` là chuỗi JSON. Nếu hợp lệ, kết quả có phiên bản và số lượng việc, phần con, kỳ và mốc. Khi có lỗi, agent xem vị trí lỗi rồi sửa ở phía mình.
3. `propose_project` nhận chuỗi hợp lệ rồi trả đường dẫn xem nháp. Mở đường dẫn trên chính máy đang chạy tracker. Nếu đang sửa một bản nháp khác, chọn **Mở ở thẻ mới** để giữ nguyên công việc.

Với bảng đang làm, mở **AI và công cụ** rồi chép dữ liệu các việc cần sửa. Dùng `inspect_board`, `get_change_schema` và `propose_changes`. Dán JSON trả về để so sánh từng thay đổi. Trình tạo mẫu hỗ trợ `get_template_schema`, `list_templates`, `get_template`, `propose_template` và `instantiate_template`. Khi chạy bằng stdio, agent sử dụng dữ liệu bạn cung cấp và sáu mẫu có sẵn. [Xem ví dụ](../REMOTE.md).

Đề xuất dự án được mã hóa bằng AES-256-GCM trong `.local/proposals`. Khóa ngẫu nhiên nằm ở phần sau dấu `#` của liên kết. Ứng dụng bỏ phần này khỏi thanh địa chỉ khi xử lý. Coi đường dẫn như bí mật. Bạn có thể mở lại liên kết gốc trong hai giờ. Ứng dụng dọn các tệp hết hạn khi có đề xuất tiếp theo. Tối đa 32 tệp chưa hết hạn. Ba công cụ trên không đọc dự án đã lưu, sửa bảng hoặc mời người tham gia. Việc gửi bản nháp không tạo dự án.

## Những điểm chính người dùng cần kiểm tra

Hãy bắt đầu từ mốc cuối rồi xem ngược lại từng việc. Với mỗi liên kết, bạn cần biết việc sau dùng kết quả nào của việc trước. Kiểm tra cả người phụ trách, hạn và số lượng. Tài liệu ghi 24 trang, nhưng mô hình có thể nhầm thành 24 cuốn.

Ứng dụng nhận ra một số giới hạn viết rõ trong cả tám ngôn ngữ, chẳng hạn “không đăng ảnh”. Khi bạn chỉ định ai được nhận bản thử, ứng dụng chỉ kiểm tra được một số cách diễn đạt bằng tiếng Việt và tiếng Anh. Hãy đọc lại tên người nhận trước khi duyệt.

[Bộ tình huống](EVALUATIONS.md) và [schema phản hồi](RESPONSES.md) giúp kiểm thử các bước đọc yêu cầu, soát và sửa bản nháp. Xem [kết quả đã kiểm chứng](../qa/RESULTS.md) trước khi chọn cách triển khai.
