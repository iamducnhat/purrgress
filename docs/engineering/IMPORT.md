# Nhập kế hoạch

## Từ danh sách

Dán mỗi việc một dòng vào **Nhập kế hoạch**. Dấu `[x]` giữ việc đã xong. Có thể trộn dòng có dấu tích, gạch đầu dòng và chữ thường. Với ba dòng sau, bạn có thể mở bảng ngay.

```text
[x] Chọn công ty
Đọc 20 trang báo cáo
Làm slide sau khi đọc xong báo cáo
```

Bạn muốn chờ đọc hết mới làm slide? Chọn liên kết được gợi ý. Bản xem trước sẽ ghi rõ việc phải chờ. Nếu bạn định soạn dàn ý trước, cứ bỏ trống. Sửa nội dung danh sách sẽ bỏ lựa chọn để bạn kiểm tra lại.

Thành phần `ListLinks` dùng chung cho tạo nhanh, nhập kế hoạch và hai công cụ chuyển danh sách. Nó đối chiếu những câu nêu rõ thứ tự với tên duy nhất ở dòng trước ngay trên thiết bị. Với bảng đã tạo, phần sửa liên kết chỉ đưa gợi ý lên đầu. Bạn quyết định có lưu hay không. Khi nhập tệp dự án, các liên kết trong tệp được giữ nguyên.

## Từ JSON

Bạn có thể tự viết tệp theo chuẩn Project Plan từ 1.0 đến 1.4 hoặc nhờ AI tạo tệp. Mỗi lần nhập, Purrgress kiểm tra tệp rồi mở một **bản nháp dự án mới**. Bạn có thể sửa từng việc trước khi lưu dự án vào trình duyệt hoặc tài khoản.

### Tệp và phiên bản

- [JSON Schema 1.0](../../contracts/project-plan.v1.schema.json) dùng Draft 2020-12. Tất cả trường đều bắt buộc. Trường cho phép rỗng dùng danh sách rỗng hoặc `null` đúng như schema quy định. Mọi object từ chối trường thừa.
- [Ví dụ tiếng Việt](../../contracts/examples/studio.json) có ba kỳ, hai mục tiêu, hai vai trò nhân sự, các mốc và công việc phụ thuộc. [Ví dụ tiếng Anh](../../contracts/examples/solo.json) dùng một kỳ và không phân công.
- Tệp UTF-8, tối đa 2 MiB tính theo byte. Cả kéo thả, chọn tệp và dán văn bản đều áp dụng giới hạn. Từ chối JSON lỗi, khóa trùng, NaN, Infinity và dữ liệu vượt giới hạn.
- Đọc `schemaVersion` trước khi chọn bộ kiểm tra. Hỗ trợ `1.0`, [1.1](../../contracts/project-plan.v1.1.schema.json), [1.2](../../contracts/project-plan.v1.2.schema.json), [1.3](../../contracts/project-plan.v1.3.schema.json) và [1.4](../../contracts/project-plan.v1.4.schema.json). Phiên bản lạ được báo rõ và không tự đổi phiên bản. Các phiên bản tương lai cần schema, bộ chuyển đổi có kiểm thử và màn hình xem trước riêng.
- ID trong tệp bắt đầu bằng chữ thường ASCII, theo sau là chữ thường, số, dấu gạch ngang hoặc gạch dưới, dài tối đa 64 ký tự. ID duy nhất trong từng danh sách. Tham chiếu dùng ID, phân biệt chữ hoa và thường. Dự án mới có mã riêng. Bản lưu giữ ID trong kế hoạch để người dùng xuất lại cùng các tham chiếu.
- Không truyền tài khoản, email mời, quyền, giá, gói thuê bao, khóa API, thông tin xác thực hay ID nội bộ vào tệp. Tên trong `people` chỉ là nhãn phân công. Tạo tài khoản và cấp quyền qua luồng mời riêng.
- Văn bản trong tiêu đề và mô tả được hiển thị như văn bản thuần. Hệ thống không tải URL hoặc mở đường dẫn xuất hiện trong nội dung. Không thực thi mã, lệnh, biểu thức hay chỉ dẫn chứa trong tệp.

## Ngôn ngữ trong tệp

Cả hai phiên bản đều nhận `project.language` là `vi`, `en`, `ja`, `ko`, `zh-Hans`, `fr`, `es` hoặc `pt`. Ví dụ, để lập kế hoạch bằng tiếng Trung giản thể, ghi `"language": "zh-Hans"`. Giữ nguyên tên trường và các mã như `todo` trong mọi ngôn ngữ.

Mục **Nhập JSON** cho tải ba tệp mẫu theo ngôn ngữ giao diện. Đổi tiếng hiển thị không dịch nội dung tệp bạn nhập và cũng không đổi ngôn ngữ dự án.

## Việc con trong phiên bản 1.1

Tải [tệp đủ bốn kỳ](../../contracts/examples/tracking.json). Một công việc có thể bỏ qua khóa `subtasks` hoặc khai báo từ 1 đến 100 phần. Một ví dụ kết hợp có `status` bằng `in_progress` và phần `subtasks` như sau

```json
[
  {"id":"text","title":"Viết chú thích","kind":"slider","steps":12,"value":6,"unit":"ảnh","group":"Nội dung"},
  {"id":"credits","title":"Kiểm tên tác giả","kind":"check","steps":1,"value":1,"group":"Nội dung"},
  {"id":"print","title":"Xem bản in","kind":"check","steps":1,"value":0,"group":"Bàn giao"}
]
```

- Mỗi phần có ID duy nhất trong việc cha và tiêu đề dài tối đa 160 ký tự. `group` tùy chọn, tối đa 80 ký tự. Dùng chung tên để hiển thị cùng nhóm.
- `check` có `steps` bằng 1, `value` bằng 0 hoặc 1 và bỏ `unit`. `slider` có 2 đến 10.000 nấc, đơn vị tùy chọn tối đa 32 ký tự. Mọi giá trị là số nguyên từ 0 đến số nấc.
- Mỗi phần có trọng số bằng nhau. Ở ví dụ trên, trung bình của 6/12, 1/1 và 0/1 là 50%. Các nhóm chỉ phục vụ trình bày. Mọi giá trị bằng 0 ứng với `todo`, tất cả chạm đích ứng với `done`, các trường hợp khác là `in_progress`. Khi còn dang dở, giao diện hiển thị từ 1% đến 99%.
- Trạng thái cha phải khớp ở thời điểm nhập. Mọi điều kiện phụ thuộc vẫn xét theo việc cha. Tách thành việc riêng nếu cần người phụ trách, lịch, ước lượng hoặc phụ thuộc riêng. Vòng tiến độ của dự án đếm các việc đã xong, mỗi việc một lần.
- Bản 1.0 giữ nguyên hợp đồng. Khi lưu việc có phần con đầu tiên, ứng dụng chuyển dự án đó sang 1.1. Xóa hết phần con không hạ phiên bản hoặc đổi ID cũ.

## Ngày bắt đầu và quy trình trong phiên bản 1.2

Xem [ví dụ quy trình](../../contracts/examples/workflow.json). `startDate` là ngày bắt đầu của việc. Ngày này phải thuộc dự án và không sau hạn giao. Khi thiếu ngày, biểu đồ Gantt ước tính dựa trên kỳ, hạn và việc cần làm trước. Các ngày ước tính chỉ dùng khi hiển thị.

`workflow.chains` liệt kê các nhánh. Mỗi bước trong `workflow.nodes` mang `chainId`, hướng dẫn và `partIds` trỏ đến các mục trong `subtasks`. Thứ tự bước ở cùng nhánh là thứ tự thực hiện. Dùng `dependsOn` của bước để chờ thêm bước ở nhánh khác. Mỗi mục theo dõi thuộc tối đa một bước. Các mục còn lại hoạt động độc lập. Hệ thống từ chối chu trình và tiến độ của bước đang bị chặn.

[Mẫu](../../contracts/template.v1.schema.json) có các biến và tiến độ đặt lại. Nhập trong thư viện mẫu. [Đề xuất sửa việc](../../contracts/changes.v1.schema.json) chứa danh sách thay đổi kèm phạm vi và dấu nhận diện phiên bản gốc. Nhập từ **AI và công cụ** trên bảng. Hai loại này có màn duyệt riêng.

## Ưu tiên và độ gấp trong phiên bản 1.3

- `priority` nhận số nguyên từ 0 đến 100. Các giá trị cũ P0, P1, P2 tương ứng với 85, 50, 15. Khi mở bảng cũ, Purrgress giữ nguyên dữ liệu gốc.
- `urgency` có thể là `urgent` hoặc `later`. Nếu bỏ qua, việc quá hạn hoặc đến hạn hôm nay hay ngày mai được coi là gấp theo múi giờ dự án. Việc chưa có hạn được coi là chưa gấp.
- Eisenhower coi việc từ 50 điểm là quan trọng. Đổi ô chỉ chỉnh độ gấp và điểm khi cần. Nếu phải đổi mức quan trọng, ứng dụng gợi ý 25 hoặc 75. Người dùng có thể nhập điểm khác trước khi lưu.
- Bản đề xuất `purrgress.changes/1` dùng `"urgency": null` để bật lại chế độ theo hạn. Trong tệp dự án đã lưu, trường này được bỏ hẳn.

## Trọng số và lựa chọn trong phiên bản 1.4

Mặc định, các phần việc có trọng số bằng nhau. Nếu đã biết công sức của từng phần, dùng `minutes` cho thời gian hoặc `weight` cho số điểm. Dùng cùng một đơn vị trong một việc.

Trong [ví dụ duyệt bản phác thảo](../../contracts/examples/decisions.json), một bước có hai lựa chọn. Giá trị 0 nghĩa là chưa chọn. Một bước sau có thể đặt `when.step` theo mã bước quyết định và `when.answer` là 1 hoặc 2. Nhánh bỏ qua không tính vào tiến độ. Lựa chọn này chỉ quyết định bước tiếp theo. Để xác nhận ai đã kiểm tra kết quả, dùng minh chứng trên dự án chung.

## Dữ liệu và giới hạn

| Trường | Ý nghĩa và điều kiện |
| --- | --- |
| `project` | Tên, mục tiêu, ít nhất một tiêu chí thành công, ngôn ngữ, múi giờ IANA, ngày bắt đầu và kết thúc, kiểu chia kỳ. |
| `periods` | 1–200 kỳ có thứ tự, ngày đầu và cuối tính cả hai đầu mút. Không chồng lấn và nằm trong dự án. Khoảng trống được cảnh báo để người dùng xem xét. |
| `people` | Tối đa 200 nhãn người phụ trách, vai trò mô tả và năng lực phút mỗi tuần tùy chọn. Các nhãn này chưa cấp quyền truy cập. |
| `goals` | 1–100 mục tiêu, mỗi mục tiêu có tiêu chí thành công. |
| `milestones` | Tối đa 500 mốc, gắn kỳ, tiêu chí, hạn tùy chọn và danh sách ID công việc. Mốc có thể tham chiếu công việc của kỳ hiện tại hoặc kỳ trước. |
| `tasks` | Tối đa 2.000 công việc. Mỗi việc có một kỳ, một mục tiêu, độ ưu tiên P0/P1/P2 hoặc điểm nguyên 0–100 (từ bản 1.3), trạng thái, người phụ trách, đầu vào, đầu ra, tiêu chí hoàn thành, hạn và thời lượng ước tính tùy chọn. |
| `dependsOn` | Tối đa 50 điều kiện tiên quyết mỗi việc và 10.000 quan hệ toàn dự án. Không chấp nhận ID lạ, trùng, tự tham chiếu, chu trình hoặc phụ thuộc vào kỳ sau. Việc đang làm hay đã xong yêu cầu mọi việc phụ thuộc đã xong. |

Ngày dùng định dạng `YYYY-MM-DD` theo múi giờ dự án. Kiểm tra ngày tồn tại và thứ tự ngày. Hạn của công việc và mốc, khi có, phải nằm trong dự án. Trạng thái bị chặn được tính từ các điều kiện tiên quyết chưa hoàn thành. Hợp đồng chỉ nhận `todo`, `in_progress` và `done`.

## Luồng nhập

1. Mở **Nhập JSON**. Kéo thả, chọn một tệp hoặc dán nội dung. Trình duyệt kiểm tra ngay tại máy. Dữ liệu nhập không chuyển cho AI.
2. Bộ đọc kiểm tra kích thước, định dạng, độ sâu và các khóa trùng trước khi đưa vào bộ kiểm tra schema. Việc đọc theo UTF-8 nghiêm ngặt áp dụng khi mở tệp. Văn bản dán được kiểm tra kích thước theo byte UTF-8.
3. Bộ kiểm tra tiếp tục đối chiếu kỳ, ngày, múi giờ, ID, trạng thái và đồ thị phụ thuộc. Sửa trong ô nhập khi có lỗi. Mọi thay đổi làm kết quả kiểm tra trước mất hiệu lực.
4. Xem bản nháp trên bảng. Mở từng việc để điều chỉnh người, hạn, đầu vào, đầu ra hay việc cần làm trước. Nếu muốn khôi phục bản nháp sau khi tải lại, bật tùy chọn giữ nháp trong thẻ. Bản lưu tạm này thuộc trình duyệt.
5. Chọn nơi lưu và bấm **Tạo dự án**. Với nơi lưu trên tài khoản, Supabase kiểm tra quyền, hạn mức, nội dung kế hoạch và các quan hệ trong một giao dịch. Khóa yêu cầu và băm nội dung ngăn ghi trùng. Máy chủ nhận kế hoạch đã phân tích, do đó việc phát hiện khóa JSON lặp trong tệp gốc nằm ở bước đọc.
6. Mở dự án vừa tạo. Mỗi lần nhập đều tạo một bản mới. Danh sách người không tạo tài khoản, gửi lời mời hoặc cấp quyền.

AI của ứng dụng và agent qua MCP cũng đưa người dùng đến bước xem trước. [Cách xử lý từng nguồn dữ liệu](../ai/LOCAL.md) giải thích thời hạn và dữ liệu lưu tạm.

## Đường dẫn lỗi

Mỗi lỗi có `code`, `path` theo JSON Pointer, `message` và `severity` với giá trị `error` hoặc `warning`. Chuỗi rỗng là đường dẫn gốc. Ví dụ `/tasks/2/dependsOn/0` trỏ đến điều kiện tiên quyết đầu tiên của công việc thứ ba. Giao diện hiển thị đường dẫn cạnh mô tả lỗi để tìm trong văn bản. Không phản hồi nguyên văn dữ liệu nhạy cảm.

| Mã | Hành vi |
| --- | --- |
| `invalid_json`, `duplicate_key`, `size_limit` | Chặn ngay ở bước đọc. |
| `schema_*` | Sửa kiểu, trường bắt buộc, trường thừa hoặc giá trị theo schema. |
| `invalid_id`, `duplicate_id`, `invalid_timezone`, `invalid_date`, `date_order` | Sửa định danh, múi giờ hoặc ngày. |
| `period_overlap`, `outside_project` | Sửa khoảng ngày hoặc hạn. |
| `period_gap` | Cảnh báo có khoảng trống giữa các kỳ. |
| `unknown_period`, `unknown_goal`, `unknown_person`, `unknown_task` | Sửa tham chiếu đến ID chưa có. |
| `self_dependency`, `dependency_cycle`, `future_dependency`, `dependency_incomplete` | Sửa quan hệ hoặc trạng thái công việc. |
| `invalid_steps`, `invalid_unit`, `invalid_value` | Kiểm tra kiểu phần con, số nấc, đơn vị và giá trị đã hoàn thành. |
| `subtask_status` | Kiểm tra các giá trị của phần con rồi sửa trạng thái việc cha theo kết quả. |
| `future_milestone_task`, `edge_limit` | Điều chỉnh mốc hoặc giảm số cạnh phụ thuộc. |

## Kiểm tra hợp đồng cục bộ

Bộ kiểm tra Python dùng `jsonschema` với Draft 2020-12 và FormatChecker. Máy cần cơ sở dữ liệu múi giờ IANA cho `zoneinfo`. Lệnh chỉ đọc tệp và không kết nối dịch vụ.

```sh
python3 -m pip install -r contracts/requirements.txt
python3 contracts/validate.py contracts/examples/studio.json
python3 -m unittest discover -s contracts -p 'test_*.py' -v
```

`validate.py` trả mã thoát 1 khi có lỗi và 0 khi hợp lệ, kể cả khi có cảnh báo. [Các ca kiểm thử](../../contracts/fixtures/cases.json) dùng bản studio làm nền rồi áp dụng các thay đổi tại đường dẫn đã nêu. Kiểm thử bao gồm JSON có khóa trùng, giới hạn cạnh và chuỗi phụ thuộc dài. Bộ kiểm tra là tham chiếu cho hợp đồng. Bộ kiểm tra TypeScript có đối chiếu mã và đường dẫn của các ca mẫu. Xem [kết quả kiểm tra ở tầng dữ liệu](../qa/RESULTS.md).

## Hướng dẫn cho AI bên ngoài

Cho người dùng sao chép schema và mẫu kèm yêu cầu dự án của họ. Nhắc AI tạo đúng một đối tượng JSON UTF-8, dùng ID ổn định, phân chia kỳ theo ngày, đặt điều kiện hoàn thành có thể kiểm tra và liên kết công việc bằng ID. Yêu cầu AI để danh sách rỗng hoặc dùng `null` khi dữ liệu tùy chọn chưa biết. Người dùng kiểm tra thông tin nhạy cảm trước khi gửi cho dịch vụ AI bên ngoài và xem lại bản nháp sau khi nhập. Hệ thống giữ nguyên luồng thủ công khi AI không khả dụng.
