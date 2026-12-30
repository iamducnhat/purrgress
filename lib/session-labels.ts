import type { Message } from './i18n'

// Only messages owned by the app change in a temporary tab. Never replace
// substrings of user data or change template values, project names or JSON.
// Features that handle data differently still guard their own actions.
export const temporaryLabels: ReadonlyMap<Message, Message> = new Map<Message, Message>([
  ['Trên máy này', 'Trong tab này'],
  ['Trình duyệt này', 'Phiên tạm'],
  ['Trên trình duyệt này', 'Phiên tạm'],
  ['Trình duyệt', 'Phiên tạm'],
  ['Sẽ lưu trên trình duyệt', 'Sẽ lưu trong tab tạm'],
  ['Giữ trên máy', 'Giữ trong tab này'],
  ['Tạo dự án mới trên máy', 'Tạo trong tab tạm'],
  ['Tạo dự án trên máy', 'Tạo trong tab tạm'],
  ['Tạo bản mới trên máy', 'Tạo trong tab tạm'],
  ['Chưa có dự án trên trình duyệt này.', 'Chưa có dự án nào trong tab này.'],
  ['Xóa khỏi máy', 'Xóa khỏi tab này'],
  [
    'Xóa bản lưu trên trình duyệt này? Hãy tải JSON trước nếu bạn muốn giữ một bản.',
    'Xóa bản trong tab này? Nếu muốn giữ lại, hãy xuất JSON trước.',
  ],
  ['Lưu bộ giá trị trên máy', 'Lưu bộ giá trị trong tab này'],
  ['Đã lưu bộ giá trị trên máy này.', 'Đã lưu bộ giá trị trong tab này.'],
  [
    'Chỉ lưu trong trình duyệt này. Đừng nhập mật khẩu hoặc khóa API.',
    'Các giá trị sẽ mất khi tải lại hoặc đóng tab. Đừng nhập mật khẩu hay khóa API.',
  ],
  ['Đã lưu vào Mẫu của tôi trên máy này.', 'Đã lưu mẫu trong tab này.'],
  ['Xóa dữ liệu trình duyệt sẽ xóa mẫu này.', 'Tải lại hoặc đóng tab sẽ xóa mẫu này.'],
  [
    'Đã đủ số dự án trên tài khoản. Hãy lưu trữ bớt dự án hoặc chọn “Trình duyệt này”.',
    'Tài khoản đã đủ số dự án. Hãy lưu trữ bớt dự án hoặc chọn “Phiên tạm”.',
  ],
  [
    'Mở bản trong mục “Trên tài khoản” để dùng trên thiết bị khác. Bản gốc vẫn ở trình duyệt này.',
    'Bản trong tab này sẽ mất khi tải lại hoặc đóng tab. Bản trên tài khoản vẫn còn.',
  ],
  [
    'Purrgress chép kế hoạch và tiến độ hiện tại. Lịch sử chỉ có ở bản gốc trên máy. Hai bản không tự đồng bộ.',
    'Bản sao giữ kế hoạch và tiến độ. Lịch sử chỉ còn trong tab tạm và sẽ mất khi tải lại hoặc đóng tab.',
  ],
  [
    'Giữ tiến độ, lịch sử và cách bạn xem bảng. Khi lưu xong, Purrgress sẽ xóa bản trên trình duyệt.',
    'Chuyển cả tiến độ, lịch sử và bố cục lên tài khoản rồi xóa bản trong tab này.',
  ],
])
