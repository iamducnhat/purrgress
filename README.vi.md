<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="./docs/assets/bridge.svg">
  <img src="./docs/assets/bridge.gif" width="100%" alt="Purrgress. Đoàn tàu qua cầu lúc chạng vạng. Tàu vừa đến bờ bên kia, chú mèo cười và dòng chữ đổi thành Purrfect.">
</picture>

# Purrgress

**Lập kế hoạch với AI bạn quen dùng, rồi làm từng việc theo nhịp của mình.**

[Mở Purrgress](https://purrgress.app/?lang=vi) · [Dùng thử](https://purrgress.app/tour?lang=vi) · [Lộ trình](https://purrgress.app/tour?lang=vi#roadmap) · [Tự chạy trên máy](./docs/HOSTING.md) · [Mã nguồn mở](https://github.com/iamducnhat/purrgress/tree/main) · [English](./README.md)

Bạn đã chọn được 18 tấm ảnh cho một cuốn sách. Linh còn chờ hai người đồng ý cho in. Trong lúc đó, [giúp Nam chọn giấy](https://purrgress.app/tour?lang=vi) nhé. Khi cả hai gật đầu, nhóm có thể chốt 12 tấm đưa vào sách.

Muốn xem đoạn kết luôn thì [tích việc cuối cùng](https://purrgress.app/?lang=vi&theme=calico-cat&mode=dark&show=finish#demo) rồi nhìn chú mèo ở góc trái.

<picture>
  <source media="(max-width: 540px)" srcset="./docs/assets/phone.jpg">
  <source media="(prefers-color-scheme: dark)" srcset="./docs/assets/night.jpg">
  <img src="./docs/assets/day.jpg" alt="Bảng Hà Nội sau 10 giờ bằng tiếng Anh. Dự án làm sách kéo dài bốn tuần, có một việc đã xong và hai việc đang chờ người trong ảnh đồng ý cho in.">
</picture>

## Thử làm một cuốn sách ảnh

| Bạn muốn biết gì? | Thử trên bảng mẫu |
| --- | --- |
| Hai loại giấy đã thử đến đâu? | [Kéo thanh tiến độ và tích từng ô](https://purrgress.app/?lang=vi&theme=tabby-cat&mode=light&show=progress#demo) trong cùng một việc. |
| Việc nào còn chờ Linh? | [Lần theo sơ đồ phụ thuộc](https://purrgress.app/?lang=vi&theme=russian-blue&mode=dark&show=map#demo) từ việc xin phép in ảnh. |
| Nam cần gì để dàn trang? | [Xem đầu vào và đầu ra](https://purrgress.app/?lang=vi&theme=ginger-cat&mode=light&show=io#demo) của từng việc. |
| Tuần này ai còn thời gian? | [So số giờ đã giao](https://purrgress.app/?lang=vi&theme=white-pearl&mode=light&show=workload#demo) với số giờ mỗi người có. |
| Nhóm đã có thể gửi ảnh đi in chưa? | [Mở mốc bàn giao đầu tiên](https://purrgress.app/?lang=vi&theme=black-cat&mode=dark&show=milestone#demo) để xem còn thiếu gì. |

[Thử cả sáu giao diện mèo](https://purrgress.app/tour?lang=vi#cats) hoặc [xem tệp JSON của dự án](./contracts/examples/tracking.json). Tabby và Calico có thể tự đổi sáng tối theo thiết bị.

## Nhập kế hoạch từ AI

Gửi [hướng dẫn lập kế hoạch](https://purrgress.app/plan.vi.txt) cho AI. Nếu AI không mở được đường dẫn, hãy đính kèm tệp hoặc dán nội dung vào khung chat. Đường dẫn chỉ chứa hướng dẫn và ví dụ. Dự án của bạn vẫn nằm trong trình duyệt.

1. Mô tả dự án và trả lời những câu hỏi còn thiếu. Bạn cũng có thể lấy hướng dẫn trên trong mục **Nhập JSON** → **Chép hướng dẫn cho AI**.
2. Thả tệp JSON vào Purrgress hoặc dán câu trả lời. Kiểm tra lịch, người phụ trách và những việc cần làm trước. Nếu tệp có lỗi, bấm **Chép yêu cầu sửa** rồi gửi lại cho AI trong cuộc trò chuyện cũ.
3. Bấm **Xem trước dự án**. Chỉnh từng việc ngay trên bảng, rồi bấm **Tạo dự án** khi đã ưng ý.

Bạn cũng có thể bấm **Tạo dự án** ngay từ đầu để tự chia việc. Nếu đã điền lịch, thành viên và mục tiêu, **Nhờ AI lập kế hoạch** sẽ soạn hướng dẫn theo những gì bạn vừa điền. Bản web không cần khóa API. Hãy đọc lại nội dung trước khi gửi cho AI.

### Kết nối ứng dụng AI qua MCP

Vào **Nhập JSON** để chép địa chỉ hoặc thêm `https://www.purrgress.app/mcp` vào ứng dụng AI dưới dạng máy chủ Streamable HTTP. Nhờ AI kiểm tra kế hoạch và gửi đường dẫn để bạn duyệt. AI không xem hay sửa được các bảng đã lưu. Purrgress nhận kế hoạch bạn gửi, mã hóa bản nháp và giữ trong hai giờ. Ai có đường dẫn cũng mở được bản nháp. [Xem cách hoạt động](./docs/REMOTE.md)

## Chọn ngôn ngữ

Bấm biểu tượng quả địa cầu trên thanh trên cùng để đổi tiếng hiển thị. Khi tạo dự án, bạn chọn riêng ngôn ngữ cho tên kỳ mặc định và hướng dẫn gửi cho AI. Đổi tiếng hiển thị vẫn giữ nguyên những việc và ghi chú bạn đã viết.

Bạn cũng có thể lấy sẵn hướng dẫn ở đây.

[English](./docs/ai/EXTERNAL-PROMPT.en.txt) · [Tiếng Việt](./docs/ai/EXTERNAL-PROMPT.txt) · [日本語](./docs/ai/EXTERNAL-PROMPT.ja.txt) · [한국어](./docs/ai/EXTERNAL-PROMPT.ko.txt) · [简体中文](./docs/ai/EXTERNAL-PROMPT.zh-Hans.txt) · [Français](./docs/ai/EXTERNAL-PROMPT.fr.txt) · [Español](./docs/ai/EXTERNAL-PROMPT.es.txt) · [Português](./docs/ai/EXTERNAL-PROMPT.pt.txt)

## Giữ một bản sao

Nếu bạn từng dùng [bản trên GitHub Pages](./docs/HOSTING.md), hãy xuất từng bảng ở đó rồi nhập tệp vào trang mới. Bạn có thể bật thống kê theo ngày trong **Dữ liệu sử dụng**. Mục này mặc định tắt.

Dự án nằm trong trình duyệt bạn đang dùng, trên đúng địa chỉ đã mở. Xóa dữ liệu trang hoặc đóng cửa sổ riêng tư có thể làm mất dự án. Bấm **Tải JSON** để sao lưu hoặc mang sang máy khác. Bảng mẫu trở về ban đầu khi tải lại trang.

Tệp chứa cả tên và mô tả công việc. Hãy cất ở nơi riêng tư. Quyền truy cập tài khoản và lời mời của nhóm được quản lý riêng.

## Chạy trên máy

Cài Node.js 24 và npm. Mở thư mục mã nguồn rồi chạy

```sh
npm ci --ignore-scripts
npm run build:web
npm run preview:web
```

Mở [Purrgress trên máy](http://127.0.0.1:4784/purrgress/). Thư mục `out/` chứa toàn bộ bản web tĩnh. Bạn có thể đưa thư mục này lên máy chủ web mà không cần tạo cơ sở dữ liệu.

Muốn cả nhóm cùng sửa một bảng, xem [hướng dẫn Next.js và Supabase](./docs/HOSTING.md). Khi chạy máy chủ cục bộ, bạn còn có thể nhờ [agent qua MCP](./docs/ai/LOCAL.md) gửi một bản nháp về để duyệt.

<details>
<summary>Xem lời mời và thông báo trên bảng chung</summary>

An mời Linh nhận vai trò biên tập. Linh bấm chuông để nhận lời. Khi Linh hoàn tất một việc, An cũng nhận được thông báo.

<p>
  <img src="./docs/assets/invitation.jpg" width="48%" alt="Lời mời Linh nhận vai trò biên tập, với quyền đóng góp cho cuốn sách.">
  <img src="./docs/assets/notifications.jpg" width="48%" alt="An nhận hai thông báo sau khi Linh nhận vai trò và hoàn thành công việc.">
</p>

</details>

## Lộ trình

Ưu tiên trước mắt là hoàn tác khi xóa việc và xem việc hôm nay trên mọi dự án. Chưa có ngày phát hành cụ thể.

| Ưu tiên | Tính năng |
| --- | --- |
| Làm trước | Hoàn tác khi xóa việc · Việc hôm nay trên mọi dự án |
| Tiếp theo | Mẫu dự án · Công việc lặp lại · Tài khoản tùy chọn |
| Đang cân nhắc | Xuất lịch (.ics) · Bình luận và nhắc tên trên bảng chung |

[Xem chi tiết](https://purrgress.app/tour?lang=vi#roadmap) · [Mở lộ trình thành dự án mẫu](https://purrgress.app/tour?lang=vi&view=roadmap) · [Đề xuất tính năng](https://github.com/iamducnhat/purrgress/issues/new/choose)

[Định dạng tệp](./docs/engineering/IMPORT.md) · [Đóng góp](./CONTRIBUTING.md) · [Kiểm thử](./docs/qa/RESULTS.md) · [Bảo mật](./SECURITY.md) · [Các phiên bản](./CHANGELOG.md)

Nguyen Duc Nhat viết và phát triển Purrgress. [MITNC-1.0](./LICENSE) · [Hình ảnh, phông chữ và thư viện](./THIRD_PARTY.md)
