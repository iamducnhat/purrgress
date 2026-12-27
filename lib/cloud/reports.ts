import { database, enabled } from './client'
import { validReportCode } from '../reports'
import type { Translator } from '../i18n'

export const hasReports = process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1' && enabled
export const paymentKey = 'purrgress:report-return'
export function reportURL(code: string) {
  if (!validReportCode(code)) throw Error('invalid')
  return location.origin + '/report#' + code
}
export async function requestReport<T>(
  op: 'list' | 'screen' | 'publish' | 'revoke' | 'preview' | 'redaction' | 'redaction-state',
  data: object,
  account: string,
) {
  // Leave hosted paths out of public offline builds even when the shared
  // components import this module for its error labels.
  if (process.env.NEXT_PUBLIC_PURRGRESS_HOSTED !== '1' || !enabled) throw Error('unavailable')
  const db = await database()
  const {
    data: { session },
  } = await db.auth.getSession()
  if (!session || session.user.id !== account) throw Error('session')
  const res = await fetch(
    (op === 'redaction' || op === 'redaction-state' ? '/api/billing/' : '/api/reports/') + op,
    {
      method: 'POST',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      redirect: 'error',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + session.access_token,
      },
      body: JSON.stringify(data),
      signal: AbortSignal.timeout(op === 'screen' ? 132000 : 30000),
    },
  )
  if (!res.ok) {
    const error = await res.json().catch(() => ({}))
    if (error.pending || error.purchased) throw Error('pending')
    throw Error(error.error || String(res.status))
  }
  return (await res.json()) as T
}
export function reportProblem(t: Translator, err: unknown) {
  const code = err instanceof Error ? err.message : ''
  switch (code) {
    case 'session':
    case '401':
    case '403':
    case 'forbidden':
      return t('Chỉ chủ dự án đã đăng nhập mới chia sẻ được báo cáo.')
    case '409':
    case 'stale':
      return t('Dự án hoặc minh chứng vừa thay đổi. Mở lại dự án và xem trước bản mới.')
    case '402':
    case 'payment_required':
      return t('Dự án này chưa mở khóa tính năng ẩn nội dung.')
    case 'report_limit':
      return t('Bạn đã dùng hết số liên kết. Hãy cập nhật hoặc thu hồi một liên kết cũ.')
    case '413':
    case 'report_size':
      return t('Báo cáo quá lớn. Thử bỏ nội dung minh chứng.')
    case 'report_quota':
      return t('Đã hết lượt gợi ý. Bạn vẫn có thể tự chọn tên công việc.')
    case '429':
      return t('Bạn thao tác hơi nhanh. Thử lại sau một phút.')
    case 'order_unavailable':
      return t('Tạm thời chưa thể thanh toán. Hãy thử lại sau.')
    case 'pending':
      return t('Đang chờ Polar xác nhận. Tải lại sau ít phút, đừng thanh toán lần nữa.')
    default:
      return t('Chưa nhận được xác nhận từ máy chủ. Hãy kiểm tra kết nối và thử lại.')
  }
}
