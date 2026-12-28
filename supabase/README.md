# Tài khoản và cộng tác trong Purrgress

Bản web độc lập lưu bảng trên trình duyệt. Bản trên purrgress.app và máy chủ Next.js có thể dùng Supabase cho tài khoản, dự án chung và thảo luận. Các migration trong thư mục này dành cho một dự án Supabase riêng. Nếu bạn đã chạy chúng, hãy kiểm tra lịch sử migration trước khi nâng cấp.

## Minh chứng, báo cáo và bản dịch

Thao tác sửa việc trên dự án chung đi qua `tracker_v1`. Khi chủ dự án bật yêu cầu minh chứng, mỗi lần lưu có thay đổi công việc cần kèm ghi chú. Máy chủ ghi nhận tài khoản thao tác và người phụ trách riêng. Người kiểm tra cần có quyền đóng góp và đã nhận vai trò khác. Thay minh chứng sẽ mở lượt kiểm tra mới. Dữ liệu nhập từ JSON không tạo lượt xác nhận.

Bản web có hai hàm riêng cho báo cáo và đơn hàng. `public.tracker_report_v1` kiểm tra thông tin xác thực của Worker. Người tạo và thu hồi liên kết phải là chủ dự án. `public.tracker_report_order_v1` dùng thông tin xác thực thanh toán riêng. Không đưa giá trị bí mật vào ứng dụng, SQL lưu trong kho mã hay nhật ký. Xem [cấu hình máy chủ](../docs/REMOTE.md). Bật đăng nhập không tự bật thanh toán.

Bản dịch chỉ được công bố khi chủ mẫu duyệt và ngôn ngữ khớp phiên bản nguồn. Các trường tính toán, mã liên kết, lựa chọn và số liệu được kiểm tra riêng trên máy chủ.

## Chạy thử một nhóm trên máy

Bản thử dùng PostgreSQL 17 qua Unix socket, Supabase Auth và PostgREST trên địa chỉ loopback. Dùng tài khoản hệ điều hành thông thường có Python 3.11 trở lên, Node.js từ 22.13 và PostgreSQL 17. Nếu PostgreSQL nằm ngoài đường dẫn mặc định của Homebrew trên Apple Silicon, đặt `PG17_BIN` đến thư mục chứa `psql`, `initdb` và `pg_ctl`.

Đặt hai tệp thực thi `auth`, `postgrest` và thư mục `migrations/` của Auth trong `.local/supabase-bin/` hoặc truyền đường dẫn riêng. Phiên bản đã thử và liên kết gốc ở phần kiểm thử phía dưới. Gói mã nguồn không kèm các tệp thực thi này hoặc dữ liệu của người dùng.

| Lệnh tại thư mục dự án | Khi nào dùng |
| --- | --- |
| `npm run sandbox` | Tạo bản build cho nhóm và mở trang thử. |
| `npm run sandbox -- /đường/dẫn/đến/binaries` | Tệp thực thi ở thư mục khác. |
| `npm run sandbox -- --reuse` | Mở lại khi đang giữ nguyên bản build sandbox. |
| `npm run sandbox -- --ephemeral` | Dùng cụm dữ liệu tạm cho kiểm thử. Dừng máy chủ sẽ dọn cụm này. |
| `npm run local` | Chạy độc lập, chỉ cần trình duyệt nếu chưa cấu hình dự án Supabase riêng. |

Mở [127.0.0.1:4783](http://127.0.0.1:4783/). Dành các cổng 4790, 4791 và 4792 cho dịch vụ cục bộ. Dừng bằng Ctrl+C. Chế độ thường giữ cụm thử và bí mật ký phiên trong `.local/team-preview`. Thư mục đó riêng tư, không đưa vào Git. Nếu thấy thông báo khác phiên bản schema, giữ bản cũ để chuyển dữ liệu thay vì khởi tạo đè. Ở bản thử chỉ dùng địa chỉ có đuôi `@example.com`, mật khẩu riêng và dữ liệu giả. Không có SMTP. Các tài khoản thử được xác nhận cục bộ.

Lúc máy chủ chạy, PostgreSQL dùng một thư mục kết nối tạm có tên bắt đầu bằng `.local/pt-`. Chương trình tự dọn thư mục này khi dừng. Nếu đường dẫn quá dài cho Unix socket, chương trình chọn thư mục tạm ngắn hơn. Đừng dọn thư mục tạm trong lúc máy chủ đang chạy. Dữ liệu nhóm vẫn nằm trong `.local/team-preview`.

| Gói thử | Dự án đang theo dõi | Số người gồm chủ |
| --- | ---: | ---: |
| Free | 3 | 4 |
| Pro | 15 | 4 |
| Team | 40 | 12 |

Free có một dự án tối đa bốn người. Mỗi dự án còn lại tối đa hai người. Một thành viên tham gia nhiều dự án chỉ chiếm một chỗ. [Bộ đổi gói cục bộ](preview/tiers.sql) nằm ngoài migrations, yêu cầu cờ của sandbox và chỉ đổi gói cá nhân. Không cài tệp này trên dịch vụ thật. Hạ gói giữ nguyên các bảng và quyền cũ. Người dùng có thể lưu trữ dự án hoặc gỡ quyền để dành chỗ mới. Không có biểu mẫu nhập khóa cá nhân hoặc thanh toán.

Khi nhận ra một bản sandbox cũ được hỗ trợ, lệnh mặc định tạo bản sao `before-<mốc migration mới nhất>.dump` trong thư mục dữ liệu riêng. Lệnh kiểm tra danh mục bằng `pg_restore` rồi chạy các migration còn thiếu trong cùng một giao dịch. Nếu bị ngắt sau khi commit, nhật ký nâng cấp giúp tránh áp dụng lại. Không dùng `--reuse` cho lần nâng cấp đầu tiên. Tệp sao lưu chứa dữ liệu tài khoản và dự án, cần giữ riêng như cơ sở dữ liệu gốc. Bản sao này chỉ áp dụng cho sandbox cục bộ.

## Cấu hình một dự án Supabase riêng

1. Dùng cơ sở dữ liệu mới có Supabase Auth, `auth.users`, `auth.uid()` cùng các vai trò `anon` và `authenticated`. Bật đăng nhập email và mật khẩu, yêu cầu xác nhận email. Khai báo đúng địa chỉ trang ứng dụng trong cài đặt Auth. Khi dùng thử, chọn địa chỉ nhận thư mà bạn kiểm soát.
2. Với cơ sở dữ liệu mới, chạy theo thứ tự [khởi tạo 0.2](migrations/20261218000100_progress_tracker.sql), [thư viện 0.3](migrations/20261219000100_project_library.sql), [tiến độ và thông báo 0.4](migrations/20261219000200_tracking_inbox.sql) rồi [ngôn ngữ 0.5](migrations/20261220000100_project_languages.sql), [việc lặp 0.6](migrations/20261226000100_repeat.sql), [lịch và thảo luận 0.7](migrations/20261226000200_discussion.sql), [thuê bao 0.8](migrations/20261226000300_billing.sql) và [lịch lặp cuối dự án 0.9](migrations/20261226000400_repeat_tail.sql), [quy trình 0.10](migrations/20261226000500_workflows.sql), [thư viện mẫu 0.11](migrations/20261226000600_template_hub.sql), [kết nối 0.12](migrations/20261227000100_connections.sql), [lịch sử công việc 0.13](migrations/20261227000200_task_history.sql), [tiến độ việc con 0.14](migrations/20261227000300_progress.sql), [đổi nơi lưu 0.15](migrations/20261227000400_storage.sql), [điểm ưu tiên 0.16](migrations/20261227000500_priority.sql), [cài đặt và tác giả 0.17](migrations/20261227000600_preferences.sql), [tiến độ và điều kiện 0.18](migrations/20261228000100_decisions.sql), [minh chứng 0.19](migrations/20261228000200_evidence.sql), [báo cáo chỉ đọc 0.20](migrations/20261228000300_reports.sql), [bản dịch mẫu 0.21](migrations/20261228000400_translations.sql), [đối soát đơn 0.22](migrations/20261228000500_checkout.sql) và [báo cáo miễn phí cùng suất nhóm 0.23](migrations/20261228000600_included.sql). Mặc định thanh toán bị khóa. Cấu hình [hạn mức](hosted/quotas.sql) là tùy chọn riêng. Trên cơ sở dữ liệu hiện có, sao lưu và chỉ chạy các tệp còn thiếu bằng tài khoản quản trị. Mỗi tệp là một giao dịch.
3. Để `public` trong danh sách schema của Data API. Giữ `tracker_internal` và `purrgress_catalog` riêng. `public.purrgress_templates` cho khách tìm mẫu công khai và mở mẫu được chia sẻ qua liên kết. Phải xác nhận email trước khi ghi. Kiểm tra `public.tracker_v1` gọi được từ phiên đã đăng nhập và bị từ chối với khách. Xem tài liệu Supabase về [hàm trong cơ sở dữ liệu](https://supabase.com/docs/guides/database/functions) và [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security).
4. Lấy URL của dự án và [publishable key](https://supabase.com/docs/guides/api/api-keys). Đặt `NEXT_PUBLIC_SUPABASE_URL` và `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` vào `.env.local` tại gốc dự án trước khi build. URL không có dấu gạch chéo cuối. Khóa cần bắt đầu bằng `sb_publishable_`. Hai biến này sẽ có mặt trong trình duyệt. Giữ thông tin quản trị, khóa AI và mật khẩu cơ sở dữ liệu ngoài hai biến đó.
5. Chạy `npm run local`. Đăng ký hai tài khoản thử trong hai hồ sơ trình duyệt khác nhau. Sau khi xác nhận email, đăng nhập, tạo dự án với nơi lưu **Tài khoản của tôi** hoặc chọn chép một dự án cục bộ lên tài khoản. Dự án trên máy vẫn được giữ riêng.

### Đăng nhập trên purrgress.app

Bản trên purrgress.app tách **Đăng nhập** và **Đăng ký**. Khi gửi mã đăng nhập, ứng dụng đặt `shouldCreateUser: false`. Chỉ luồng đăng ký mới cho phép tạo tài khoản. Người dùng nhập mã ngay trong ứng dụng. Trong Supabase Auth, cấu hình SMTP rồi chọn ba mẫu thư tương ứng. **Confirm signup** dùng [confirmation.html](./templates/confirmation.html), **Magic link** dùng [magic_link.html](./templates/magic_link.html) và **Reset password** dùng [recovery.html](./templates/recovery.html). Bản Next.js tự chạy dùng liên kết xác nhận qua email. Nếu đang dùng bản đó, hãy giữ mẫu thư có liên kết.

Trên trang chính, bật passkey cho `www.purrgress.app` với origin `https://www.purrgress.app` và tên hiển thị `Purrgress`. Nếu triển khai trên tên miền riêng, xem [hướng dẫn cấu hình](../docs/HOSTING.md#sign-in-on-purrgressapp). Thử tạo passkey trong **Tài khoản → Passkey**, đăng xuất rồi đăng nhập bằng passkey vừa tạo. Sau khi gỡ, thử đăng nhập lại bằng mã qua email.

## Chuyển dự án giữa tài khoản và trình duyệt

Đăng nhập không tự đưa dự án lên máy chủ. **Đổi nơi lưu** cho phép di chuyển một bảng kèm tiến độ và lịch sử gần đây. **Sao chép** giữ nguyên bản gốc và tạo một bảng có tiến độ hiện tại, với lịch sử riêng từ lúc sao chép. **Chép lên tài khoản** trong danh sách dự án vẫn cho chọn nhiều bảng. Ai dùng chung hồ sơ trình duyệt cũng có thể mở các bảng trên máy sau khi người tạo đăng xuất.

Khi chuyển lên tài khoản, `move_from_browser` kiểm tra hạn mức và dữ liệu, rồi tạo bảng và ghi lịch sử trong cùng một giao dịch. Trình duyệt đối chiếu phản hồi với bản đã chọn và kiểm tra xem thẻ khác có sửa bản gốc hay chưa. Nếu hai bản khác nhau, ứng dụng giữ bản trên máy.

Khi chuyển về trình duyệt, `move_check` kiểm tra quyền và phiên bản. Trình duyệt ghi vào một mục mới rồi đọc lại để kiểm tra. Sau đó `move_to_browser` khóa bảng, kiểm tra lại phiên bản, kế hoạch và lịch sử. Chỉ chủ dự án có thể chuyển bảng đang hoạt động khi không còn thành viên khác, lời mời đang chờ hay bình luận. Sau khi chuyển, máy chủ giữ mã yêu cầu và thông tin kiểm toán để nhận ra yêu cầu gửi lại. Dự án không nằm trong mục lưu trữ.

## Lịch sử công việc

Từ 0.13, thành viên dự án có thể bấm vào tiến độ ở thanh bên để xem tối đa 120 thay đổi gần nhất. Mỗi thay đổi lưu mã việc, mã người phụ trách, thời điểm và loại thay đổi. Từ 0.14, khi chỉnh một thanh trượt, lịch sử còn lưu mã việc con, số nấc và giá trị trước và sau khi chỉnh. Các lần chỉnh liên tiếp của cùng một người trong vòng 30 giây có thể gộp thành một dòng. Mỗi lần lưu vẫn có phiên bản riêng. Lịch sử không chứa tên việc, nội dung thảo luận hay thông tin tài khoản. Tên hiển thị lấy từ dự án hiện tại. Khi xóa việc, lịch sử của việc đó cũng được gỡ. Máy chủ không dựng lại các thao tác trước khi nâng cấp.

## Chia sẻ một bảng

Chủ dự án mở **Chia sẻ** và chọn quyền. Lời mời có hiệu lực trong 48 giờ và chỉ dùng một lần. Người nhận xem tên dự án, người mời, quyền và vai trò trước khi tham gia.

- **Liên kết / QR** tạo cùng một mã cho cả hai cách mở. Ai có mã và tài khoản đã xác nhận đều có thể nhận lời. Mặc định là chỉ xem. Cần giới hạn người nhận thì dùng **Kết nối** hoặc **Email**.
- **Kết nối** gửi lời mời vào chuông của một người đã kết nối. **Email** dùng địa chỉ đã xác nhận để tìm đúng tài khoản. Người nhận xem lời mời trong ứng dụng. Purrgress không gửi thư mời ra ngoài.
- Trong **Tài khoản → Kết nối**, đặt tên hiển thị rồi tạo QR cá nhân. Người quét mã có thể gửi yêu cầu kết nối. Hai bên chỉ kết nối khi người nhận bấm chấp nhận. Mỗi bên có thể ngắt kết nối. Việc này hủy những lời mời trực tiếp đang chờ và giữ nguyên quyền trên các bảng đã tham gia.

Máy chủ lưu hàm băm của mã mời dự án. Ứng dụng chỉ hiện liên kết đầy đủ lúc tạo. Có thể thu hồi mã ở danh sách chờ. Mã kết nối cá nhân được lưu riêng để chủ tài khoản mở lại hoặc đổi và tắt. Mã này không cấp quyền dự án. Trình duyệt bỏ mã khỏi thanh địa chỉ khi mở lời mời. Ảnh QR và hình từ camera chỉ được xử lý trên máy.

**Ghép vai trò** liên kết một tài khoản với một người trong kế hoạch. Người dùng có thể giữ nhãn công việc ngay cả khi chưa biết ai sẽ nhận. Chủ dự án có thể tự ghép, chọn người nhận lúc mời hoặc gửi yêu cầu ghép cho người đã có quyền. Lời ghép của thành viên chỉ gắn với mã tài khoản đã chọn. Trong một dự án, một tài khoản nhận tối đa một người trên bảng và ngược lại. Gửi lại cho cùng địa chỉ hoặc cùng người trên bảng thay thế yêu cầu cũ. Đổi tên hoặc vai trò đang chờ nhận làm yêu cầu cũ hết hiệu lực.

Quyền cập nhật việc được giao cần một người trên bảng. Gỡ ghép chuyển quyền này thành chỉ xem. Quyền chủ, biên tập và chỉ xem vẫn như cũ. Cả chủ và người được ghép đều gỡ được liên kết đó. Xóa quyền vào dự án cũng xóa hoạt động riêng của người đó trong dự án này.

| Quyền dự án | Đọc bảng | Đổi trạng thái | Sửa lịch, việc, người và mục tiêu | Mời hoặc gỡ quyền |
| --- | --- | --- | --- | --- |
| `owner` | Có | Mọi việc | Có | Có |
| `editor` | Có | Mọi việc | Có | Không |
| `contributor` | Có | Chỉ việc được giao cho người đã ghép | Không | Không |
| `viewer` | Có | Không | Không | Không |

Dùng **Mở bản mới nhất** để cập nhật sau khi người khác sửa. Phiên cũ không được ghi đè lên bản mới hơn. Khi thử thu hồi, kiểm tra bằng một yêu cầu tải lại từ tài khoản vừa bị gỡ. Những gì người đó đã đọc hoặc tự lưu trước khi bị gỡ vẫn có thể còn trên thiết bị của họ.

Khi chuyển lại cửa sổ hoặc thẻ, ứng dụng hỏi máy chủ về phiên bản và quyền truy cập. Bản mới được báo trên bảng. Nếu người dùng mất quyền, lần kiểm tra thành công kế tiếp sẽ đóng bảng. Khi hai người cùng lưu, người thứ hai thấy cảnh báo và vẫn có thể đọc lại nội dung đang sửa.

## Lưu trữ và khôi phục

Chủ dự án có thể lưu trữ từ danh sách. Bảng chuyển sang chỉ xem và không tính vào hạn mức dự án. Thành viên vẫn giữ chỗ. Chủ dự án có thể gỡ quyền và hủy mã trong thời gian này. Mã chờ không dùng được khi bảng đang lưu trữ và vẫn hết hạn sau 48 giờ. Khôi phục kiểm tra lại số chỗ còn trống. Hai thao tác dùng số phiên bản và mã yêu cầu như khi sửa bảng, có ghi lịch sử và giữ toàn bộ kế hoạch.

## Dữ liệu thực tế

Mỗi tài khoản có một không gian cá nhân. Người được mời có thể tham gia thêm các không gian khác qua dự án được chia sẻ. Quyền của không gian `owner`, `admin`, `member` tách khỏi quyền dự án. Việc đứng tên trong tệp JSON cũng không cấp quyền. Gói của không gian do `subscriptions` trỏ tới một phiên bản của `subscription_plans`.

| Dữ liệu | Nơi lưu trong `tracker_internal` |
| --- | --- |
| Danh tính và nhóm | `profiles`, `workspaces`, `workspace_memberships` |
| Gói và giới hạn | `subscription_plans`, `subscriptions` |
| Liên hệ và mã cá nhân | `contacts`, `contact_cards`, `contact_usage` |
| Kế hoạch và chia sẻ | `projects`, `project_memberships`, `project_invitations` |
| Theo dõi lần ghi và chống lặp | `audit_events`, `mutation_requests` |
| Hạn mức AI | `ai_control`, `ai_runs` |

Kế hoạch nằm trong `projects.plan` theo Project Plan 1.0, 1.1, 1.2 hoặc 1.3, với số phiên bản ở `projects.revision`. Một lần lưu kiểm tra toàn bộ cấu trúc, ngày, tham chiếu, đồ thị phụ thuộc, trạng thái và quyền trước khi cập nhật phiên bản. Mười view đọc cùng một dữ liệu gồm `periods`, `goals`, `project_people`, `tasks`, `subtasks`, `task_dependencies`, `task_assignees`, `task_io`, `milestones` và `milestone_tasks`. Tệp tài liệu gốc không được đính vào kế hoạch.

Các bảng bật RLS. Khách và trình duyệt đăng nhập không có quyền trực tiếp trên bảng và view. Điểm vào Data API là `public.tracker_v1(op, body)`. Hàm bên trong đọc `auth.uid()`, kiểm tra quyền và chỉ nhận các thao tác xác định. Gọi trực tiếp qua API vẫn phải vượt các kiểm tra này. Các thay đổi tạo dự án, lưu, đổi trạng thái, lưu trữ và khôi phục kèm mã yêu cầu. Gửi lại cùng mã với dữ liệu khác sẽ bị từ chối.

### Tiến độ, lời mời và chuông

- `advance` nhận `id`, `revision`, `requestId`, `taskId`, `subtaskId` và `value`. Máy chủ đọc giới hạn và người phụ trách từ bản đã lưu, kiểm tra phụ thuộc và tính trạng thái công việc. `status` chỉ áp dụng với việc không có phần con. Gửi lại cùng thay đổi sau khi mất phản hồi giữ nguyên khóa yêu cầu và không tạo thêm hoạt động.
- `my_contacts` và `contact_card` quản lý mã của chính mình. `inspect_code` chỉ trả thông tin để người dùng nhận ra lời mời. `request_connection` giới hạn 20 yêu cầu mới trong 24 giờ. Yêu cầu chờ 7 ngày. Sau khi hủy hoặc ngắt kết nối, hai bên đợi 24 giờ trước khi gửi lại. `respond_connection` xác nhận, từ chối, rút yêu cầu, đánh dấu đã đọc hoặc ngắt kết nối.
- `invite_link`, `invite_contact`, `invite`, `pair`, `accept`, `join`, `decline`, `revoke` và `unpair` thực hiện trong giao dịch, khóa theo dự án. Việc nhận lời kiểm tra lại thời hạn, danh tính, liên kết và số chỗ. Các trường quyền và người nhận nằm ngoài JSON dự án. `profile` cho phép đổi tên hiển thị riêng.
- `inbox` trả về các yêu cầu kết nối, lời mời còn hiệu lực, hoạt động, số chưa đọc và thời điểm đọc. Mỗi trang mặc định 30 hoạt động. Trang tiếp dùng cả `beforeAt` và `beforeId`. `read_activity` nhận `event` hoặc `through` và chỉ thay đổi hoạt động của phiên hiện tại. Lời mời giữ riêng cho đến khi người nhận trả lời. Chuông kiểm tra khi mở, khi người dùng quay lại và sau mỗi 25 giây nếu trang đang hiện.
- Thay đổi do thành viên thực hiện được ghi cùng giao dịch với dự án. Chủ thấy tiến độ, hoàn tất, mở lại, mốc mới đạt và thay đổi thành viên. Người được ghép nhận thông tin về việc được giao, việc đã hết bị chặn và lưu trữ hoặc khôi phục. Các cập nhật chưa đọc từ cùng một người cho cùng một việc được gộp trong 10 phút. Không tự gửi thông báo cho người vừa thao tác.

Chính sách cấp quyền nằm ở [điểm vào RPC](sql/99-grants.sql). Đối chiếu [hàm cơ sở dữ liệu](https://supabase.com/docs/guides/database/functions) và [Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security) khi kiểm tra trên một dự án Supabase riêng. Xác nhận quyền thực tế và hạn mức tại đó trước khi nhận người dùng bên ngoài.

## Thư viện mẫu

Mẫu đứng riêng với dự án. Một lần dùng sẽ tạo bản sao độc lập. Mẫu có thể lưu trên máy, trong tài khoản, chỉ mở qua liên kết hoặc hiện công khai. Khi người đã đăng nhập dùng mẫu, cặp tài khoản và mẫu chỉ được tính một lần. Mỗi tài khoản có thể sửa hoặc gỡ đánh giá của mình. Tác giả không được tự đánh giá. Dữ liệu trả về không chứa địa chỉ email hay mã tài khoản của tác giả và người đánh giá.

Với ba tài khoản khác nhau báo cùng một nội dung, hệ thống tạm ẩn nội dung đó. Người quản trị xem `hub_flags` trong schema nội bộ, đối chiếu với `hub_templates` hoặc `hub_reviews`, rồi quyết định giữ ẩn hay khôi phục. Mỗi mẫu lưu một phiên bản hiện hành. Để tránh ghi đè, khi sửa cần gửi đúng `revision`.

## Gói và giới hạn

`free`, `pro` và `team` khởi tạo ở phiên bản 1. Giá thử trong Polar Sandbox là 4 USD/tháng cho Pro và 10 USD/tháng cho Team. Bản công khai vẫn khóa thanh toán thật. Khi `valid_until` đã qua, giới hạn trở về `free` phiên bản 1. Giới hạn số dự án và số thành viên để `NULL` nghĩa là chưa đặt trần. Số thành viên tính trên người đã thuộc không gian, gồm cả chủ và người xem. Chấp nhận thêm dự án của cùng không gian không tạo thêm ghế. Tên trong kế hoạch và lời mời chưa nhận không chiếm ghế.

`monthly_ai_limit` để `NULL` hoặc 0 sẽ tắt AI trả phí cho gói. Lượt tạo AI thuộc về không gian cá nhân của người yêu cầu. Được mời vào bảng thuộc gói cao hơn không làm tăng số lượt cá nhân.

## Bật AI của ứng dụng khi đã có ngân sách

Để dùng tài khoản và chia sẻ, chỉ cần cấu hình Supabase ở trên. Phần sau dành cho người vận hành muốn chủ động cho phép gọi nhà cung cấp AI.

- `TRACKER_ORIGIN` là địa chỉ gốc chính xác của ứng dụng dạng `https://ten-mien`, không kèm đường dẫn. Khi thử trên máy, cho phép `http://127.0.0.1:4783`.
- `TRACKER_PLATFORM_MODEL` là mã mô hình có hỗ trợ [Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs/) qua [Responses API](https://developers.openai.com/api/reference/resources/responses/methods/create/).
- `TRACKER_PLATFORM_OPENAI_KEY` là khóa dự án của đơn vị vận hành. Thiết lập ngân sách ở nhà cung cấp và thử trong môi trường tách riêng trước khi cho người dùng thật truy cập.
- `TRACKER_PLANNER_PROOF` là chuỗi ngẫu nhiên 64 ký tự hex thường do máy chủ giữ. Tạo bằng lệnh dưới đây trong shell riêng, lưu giá trị vào kho bí mật phía máy chủ. Lệnh thứ hai chỉ in băm để điền vào SQL. Băm trên chuỗi văn bản đúng 64 ký tự, không kèm xuống dòng.

```sh
export TRACKER_PLANNER_PROOF="$(openssl rand -hex 32)"
printf '%s' "$TRACKER_PLANNER_PROOF" | openssl dgst -sha256
```

Giữ cả bốn biến ở máy chủ. Tránh ghi nội dung yêu cầu, token, mã mời hoặc proof vào log và trình theo dõi lỗi. Bật lượt AI cần cả dòng điều khiển và giới hạn dương của gói. Đoạn SQL bên dưới là mẫu cho **môi trường thử tách riêng**, mặc định vẫn tắt gọi ra ngoài. Thay chuỗi giữ chỗ bằng băm 64 ký tự và chỉ thay hai số 0 khi đã duyệt giới hạn.

```sql
begin;
insert into tracker_internal.ai_control(proof_hash, daily_attempt_limit)
values (decode('<sha256_hex>', 'hex'), 0);
update tracker_internal.subscription_plans
   set monthly_ai_limit = 0
 where code = 'free' and revision = 1;
commit;
```

Lần sau cập nhật dòng duy nhất bằng `update`. Đặt `daily_attempt_limit = 0` để dừng cấp lượt mới. Mỗi lần giữ chỗ tính vào trần số lần thử toàn hệ thống theo ngày UTC. Phần còn lại của người dùng trừ các lần đã tạo thành công và lần đang giữ chỗ hợp lệ trong tháng UTC. Lần lỗi nhả lượt cá nhân. Lần bị ngắt mà máy chủ chưa kịp kết thúc sẽ hết giữ chỗ sau bốn phút. Một người chỉ giữ một lượt cùng lúc. Trần số lần thử chưa phải trần chi phí theo tiền. Xem [cách đọc và kiểm tra đầu ra](../docs/ai/LOCAL.md).

## Kiểm thử độc lập

Chạy `npm run test:db` để tạo cụm PostgreSQL 17 tạm trên Unix socket và thử các migration từ 0.2 tới 0.15. Bộ kiểm thử bao gồm chuyển nơi lưu, quyền truy cập, kết nối, lịch sử công việc, tiến độ, ghép quy trình, biến dùng chung, chia sẻ mẫu và đánh giá. Dùng `node scripts/migration.mjs --check` để đối chiếu các tệp migration với mã nguồn trong `supabase/sql`.

Khi các cổng sandbox đang trống, chạy `python3 -B supabase/tests/upgrade-preview.py /path/to/test-binaries` để thử nâng cấp từ các bản 0.3 đến 0.10 và bản 0.22. Lệnh này dùng dữ liệu tạm. Thay `/path/to/test-binaries` bằng đường dẫn đến thư mục chứa Auth và PostgREST.

Để kiểm tra JWT thật, đặt các tệp thực thi `auth`, `postgrest` và thư mục `migrations/` của Auth ở một thư mục ngoài mã nguồn. Bản kiểm thử dùng [Supabase Auth v2.200.0](https://github.com/supabase/auth/releases/tag/v2.200.0) và [PostgREST v16.8](https://github.com/PostgREST/postgrest/releases/tag/v16.8) trên macOS arm64. Chạy với tài khoản thường và PostgreSQL 17. Có thể đặt `PG17_BIN` khi thư mục công cụ khác Homebrew trên Apple Silicon.

```sh
npm run test:account -- /path/to/test-binaries
npm run test:account -- /path/to/test-binaries --browser
```

Cách thứ hai biên dịch một bản riêng rồi mở tại 4789. Đợi dòng `QA site on http://127.0.0.1:4789` trước khi chạy bài thử. Giữ các cổng 4786 đến 4789 trống trước khi chạy. Nhấn Enter để dừng và dọn dữ liệu thử. Gateway cục bộ và nhà cung cấp mô hình được mô phỏng. PostgreSQL, Auth, JWT và PostgREST chạy thật trên máy. Chưa thử chuyển thư ra ngoài, thanh toán, sao lưu phục hồi hay vận hành trên Supabase hosted.

Để kiểm tra việc khởi động lại, dừng sandbox rồi chạy `python3 -B supabase/tests/restart.py /path/to/test-binaries`. Phép thử dùng các cổng 4790 đến 4792, tạo một tài khoản và bảng trong thư mục tạm, khởi động lại với cùng thư mục rồi so sánh nội dung, phiên bản, quyền và gói dùng thử. Thư mục `.local/team-preview` của bạn được giữ riêng.
