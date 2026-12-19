# Hợp đồng phản hồi AI 1.0

> **Hợp đồng đề xuất cho các bước mở rộng.** Mã đang chạy dùng [bộ lập kế hoạch theo từng môi trường](LOCAL.md) và kiểm tra Project Plan 1.0 và 1.1 trước khi đưa lên bảng.

[Schema phản hồi](../../contracts/ai-responses.v1.schema.json) mô tả ba bước trong [bộ tình huống đánh giá](EVALUATIONS.md). Các prompt dùng cùng tên trường và enum. Planner trả [Project Plan 1.0](../../contracts/project-plan.v1.schema.json) hoặc [1.1](../../contracts/project-plan.v1.1.schema.json) nếu nhận kèm [quy tắc việc con](TRACKING.txt). Schema phản hồi 1.0 cho các bước mở rộng vẫn áp dụng với kế hoạch 1.0. Phản hồi intake, review và repair được giữ ngoài tệp kế hoạch di động.

## Cách dùng

Ứng dụng chọn schema theo bước đang chạy. Dùng `#/$defs/intake`, `#/$defs/review` hoặc `#/$defs/repair` từ ID `urn:progress-tracker:ai-responses:1.0`. Schema gốc dùng `oneOf` cho công cụ kiểm tra tổng quát. Máy chủ cần kiểm tra đúng bước đã yêu cầu, giới hạn kích thước và độ sâu trước khi parse, từ chối khóa trùng và JSON không hợp lệ. Trình đọc phản hồi cần cho phép chuỗi rỗng ở `targetId` và JSON Pointer gốc. Hàm `decode` của kế hoạch có quy tắc chuỗi riêng và cần được điều chỉnh khi tái sử dụng.

### Intake

- `state` nhận `ready`, `needs_input` hoặc `infeasible`. Cả năm khóa luôn có mặt.
- `facts` ghi field, value, sourceId và locator. Máy chủ đối chiếu ID và locator với nguồn đã cấp. `assumptions` ghi điều giả định và ảnh hưởng.
- `questions` tối đa ba câu. `needs_input` cần ít nhất một câu blocking. `ready` có questions và conflicts rỗng. `infeasible` có ít nhất một conflict và phương án giải quyết.
- Máy chủ xác minh ngày, múi giờ, kết quả đã xác nhận, giá trị khóa và các nguồn trước khi chuyển sang planner. Schema không chứng minh một fact có thật hoặc một xung đột đã được giải quyết.

### Review

- `verdict` nhận `accept`, `needs_input` hoặc `revise`. `accept` không có finding blocker và không có câu hỏi. `needs_input` cần câu hỏi. `revise` cần ít nhất một finding.
- `coverage` chứa chỉ số bắt đầu từ 0 của từng tiêu chí thành công cùng ID task, milestone và bằng chứng. Máy chủ kiểm tra mỗi tiêu chí xuất hiện đúng một lần, chỉ số nằm trong phạm vi và mọi ID tồn tại trong bản kế hoạch đang xét.
- `findings` có code, severity, targetId, path, sourceIds, message và suggestion. targetId có thể rỗng khi nhận xét ở cấp dự án. Kiểm tra path, ID và nguồn theo snapshot. Quyết định accept của mô hình vẫn cần đi qua cổng kiểm tra xác định.

### Repair

- `baseHash` là SHA-256 dạng hex chữ thường gồm 64 ký tự do máy chủ cung cấp. So sánh với snapshot hiện tại.
- `propose` cần ít nhất một replacement và unresolved rỗng. `needs_input` cần replacements rỗng và ít nhất một câu hỏi trong unresolved.
- Mỗi replacement chứa collection, id và toàn bộ value. Năm collection được hỗ trợ là tasks, periods, milestones, goals và people. Schema tham chiếu trực tiếp item của Project Plan 1.0.
- Máy chủ xác minh id trùng với value.id và tồn tại trong đúng collection, không lặp replacement, chỉ sửa các trường được phép, giữ nguyên nội dung khóa và thứ tự. Ghép vào bản sao rồi chạy kiểm tra toàn bộ kế hoạch, đồ thị, lịch và năng lực. Xác nhận trong ứng dụng vẫn bắt buộc trước khi áp dụng.

## Kiểm tra ngoại tuyến

Chạy từ thư mục dự án bằng `~/miniconda3/bin/python3 -B -m unittest discover -s contracts -p 'test_*.py'`. Bộ test dùng JSON Schema 2020-12 và registry chỉ nạp hai schema cục bộ. Mọi yêu cầu lấy tài nguyên khác bị từ chối. Test kiểm tra cả mẫu đúng và sai, enum và trạng thái, giới hạn ba câu, item repair theo collection, ví dụ trong prompt bên ngoài qua validator kế hoạch, 20 tình huống đánh giá và các thay đổi fixture.

Các test này kiểm tra hợp đồng cấu trúc. Chúng chưa đo chất lượng mô hình, tính trung thực của bằng chứng, quyền truy cập nguồn, phạm vi chỉnh sửa thực tế hay khả năng chống prompt injection của mô hình. Những điều kiện đó cần được kiểm tra trên snapshot và trong các lượt đánh giá mô hình riêng.
