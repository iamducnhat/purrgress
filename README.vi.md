<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="./docs/assets/bridge.svg">
  <img src="./docs/assets/bridge.gif" width="100%" alt="Purrgress. Đoàn tàu qua cầu lúc chạng vạng. Tàu vừa đến bờ bên kia, chú mèo cười và dòng chữ đổi thành Purrfect.">
</picture>

# Purrgress

**Lập kế hoạch với AI bạn quen dùng, rồi làm từng việc theo nhịp của mình.**

[Mở Purrgress](https://iamducnhat.github.io/purrgress/) · [Thử tích việc cuối](https://iamducnhat.github.io/purrgress/?theme=calico-cat&mode=dark&show=finish#demo) · [Tự chạy trên máy](./docs/HOSTING.md) · [English](./README.md)

Bạn đang làm một cuốn sách ảnh. Đã chọn được 18 tấm, còn chờ hai người đồng ý cho in. Hôm nay bạn vẫn có thể viết chú thích. Riêng chuyện gửi nhà in thì phải đợi.

Mở Purrgress là thấy việc nào làm được ngay, việc nào còn chờ ai và xong một việc thì làm tiếp được những gì. Thử mở cuốn sách mẫu, tích việc cuối rồi nhìn chú mèo ở góc trái nhé.

<picture>
  <source media="(max-width: 540px)" srcset="./docs/assets/phone.jpg">
  <source media="(prefers-color-scheme: dark)" srcset="./docs/assets/night.jpg">
  <img src="./docs/assets/day.jpg" alt="Bảng Hà Nội sau 10 giờ với bốn kỳ làm sách, cột mục tiêu, nhóm thực hiện và các việc còn chờ nhau.">
</picture>

## Mang kế hoạch từ cuộc trò chuyện với AI sang đây

1. Chép [hướng dẫn tiếng Việt](./docs/ai/EXTERNAL-PROMPT.txt) hoặc [tiếng Anh](./docs/ai/EXTERNAL-PROMPT.en.txt). Điền mô tả dự án ở cuối rồi gửi cho AI bạn đang dùng. Chỉ gửi những tài liệu bạn muốn chia sẻ với dịch vụ đó.
2. Chọn **Nhập JSON**. Thả tệp vào hoặc dán câu trả lời. Purrgress kiểm tra lịch, người phụ trách và các việc phải làm trước.
3. Đọc lại bản nháp. Nếu hai việc chờ nhau thành vòng, mở **Nhờ AI sửa tệp** rồi chép danh sách lỗi về cuộc trò chuyện cũ. Bạn duyệt xong mới tạo dự án.

Bạn cũng có thể chọn **Tạo dự án** và tự chia việc. Nếu đã điền lịch, thành viên và mục tiêu, mục **Nhờ AI lập kế hoạch** sẽ soạn sẵn hướng dẫn theo những gì bạn vừa điền. Không cần nhập khóa API.

## Mỗi việc có cách theo dõi riêng

- **Duyệt bản in thử** thì chỉ cần một ô tích.
- **Chỉnh màu ảnh** thì kéo thanh tiến độ đến tấm thứ 7 trong số 12 tấm.
- **Hoàn thiện cuốn sách** thì vừa đếm số trang, vừa tích từng mục trong hai nhóm in ấn và giao sách.

[Thử việc có cả thanh trượt lẫn ô tích](https://iamducnhat.github.io/purrgress/?theme=tabby-cat&show=progress#demo) hoặc xem [tệp JSON mẫu](./contracts/examples/tracking.json). Cùng một dự án có thể xem theo danh sách, bảng cột hoặc sơ đồ phụ thuộc. Có sáu giao diện mèo. Tabby và Calico có thể tự đổi sáng tối theo thiết bị.

## Giữ một bản sao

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

[Định dạng tệp](./docs/engineering/IMPORT.md) · [Đóng góp](./CONTRIBUTING.md) · [Kiểm thử](./docs/qa/RESULTS.md) · [Bảo mật](./SECURITY.md) · [Các phiên bản](./CHANGELOG.md)

Nguyen Duc Nhat viết và phát triển Purrgress. [Giấy phép MIT](./LICENSE) · [Hình ảnh, phông chữ và thư viện](./THIRD_PARTY.md)
