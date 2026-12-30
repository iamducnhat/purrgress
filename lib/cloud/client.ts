import { measure } from '../hosted/usage.ts'
import { temporaryAuth, temporaryTab } from '../browser-storage.ts'
import type { Evidence,Policy } from '../evidence.ts'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { ProjectPlan, TaskStatus } from '../types'
import { parseProjectPlanJson } from '../plan-validation.ts'
import { keepHistory, type TaskEvent } from '../task-history.ts'

export const hostedCodes = process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1'
const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const publicKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
export const enabled =
  (process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1' ||
    process.env.NEXT_PUBLIC_PURRGRESS_STATIC !== '1') &&
  !!url &&
  !!publicKey?.startsWith('sb_publishable_') &&
  (/^https:\/\/[A-Za-z0-9.-]+(?::\d+)?\/?$/.test(url) ||
    /^http:\/\/(127\.0\.0\.1|localhost):\d+\/?$/.test(url))

export const sandbox =
  enabled &&
  process.env.NEXT_PUBLIC_TRACKER_SANDBOX === '1' &&
  url === 'http://127.0.0.1:4792' &&
  publicKey === 'sb_publishable_progress_tracker_local_sandbox'
// A copy on a preview domain must never ask the device for a production passkey.
// Local development uses its own loopback auth server and credentials.
export function passkeysAvailable() {
  if (!enabled || !hostedCodes || typeof window === 'undefined') return false
  const origin = window.location.origin
  const allowed =
    origin === 'https://www.purrgress.app' ||
    (/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(url ?? '') &&
      /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin))
  return (
    allowed &&
    window.isSecureContext &&
    !!window.PublicKeyCredential &&
    !!navigator.credentials?.create &&
    !!navigator.credentials?.get
  )
}
let pending: Promise<SupabaseClient> | undefined
function loadSdk() {
  // Keep all Supabase code out of the account-free static distribution.
  if (
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY &&
    (process.env.NEXT_PUBLIC_PURRGRESS_STATIC !== '1' ||
      process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1')
  )
    return import('@supabase/supabase-js')
  throw new Error('unavailable')
}
export function database() {
  if (!enabled || !url || !publicKey) throw new Error('unavailable')
  if ((hostedCodes || process.env.NEXT_PUBLIC_PURRGRESS_STATIC !== '1') && !pending)
    pending = loadSdk().then(({ createClient }) =>
      createClient(
        url,
        publicKey,
        temporaryTab
          ? { auth: temporaryAuth() }
          : sandbox
          ? { auth: { storageKey: 'progress-tracker:sandbox:auth' } }
          : hostedCodes
            ? { auth: { detectSessionInUrl: false, experimental: { passkey: true } } }
            : undefined,
      ),
    )
  if (!pending) throw new Error('unavailable')
  return pending
}
// A recovery code must not sign the user into the board before a new password
// has been accepted. Keep that short-lived session out of persistent storage.
export async function recoverPassword(email: string, token: string, password: string) {
  if (!enabled || !hostedCodes || !url || !publicKey) throw new Error('unavailable')
  const { createClient } = await loadSdk()
  const temp = createClient(url, publicKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      storageKey: 'pg-recovery',
    },
  })
  const result = await temp.auth.verifyOtp({ email, token, type: 'recovery' })
  if (result.error || !result.data.session) return 'invalid'
  let changed = false
  try {
    const { error } = await temp.auth.updateUser({ password })
    changed = !error
    return changed ? 'done' : 'password'
  } finally {
    // An unsuccessful reset must only discard this temporary recovery session.
    await temp.auth.signOut({ scope: changed ? 'global' : 'local' }).catch(() => {})
  }
}
export type Role = 'owner' | 'editor' | 'contributor' | 'viewer'
export const roleText: Record<Role, string> = {
  owner: 'Chủ dự án',
  editor: 'Biên tập',
  contributor: 'Người đóng góp',
  viewer: 'Chỉ xem',
}
type Header = {
  id: string
  workspaceId: string
  role: Role
  person: string | null
  revision: number
  archived: boolean
  updatedAt: string
}
export type SharedBoard = Header & { plan: ProjectPlan; history?: TaskEvent[];proof?:Policy }
type CloudWorkspace = {
  id: string
  name: string
  tier: 'free' | 'pro' | 'team'
  role: 'owner' | 'admin' | 'member'
  canCreate: boolean
}
export type SharedEntry = Header & {
  name: string
  total: number
  done: number
  progressUnits?: number
  startDate: string
  endDate: string
  next: {
    parts?: import('../progress-label.ts').PartCount
    id: string
    title: string
    period: string
    state: 'ready' | 'in_progress' | 'blocked'
  } | null
}
export type Overview = {
  displayName: string | null
  personal: string
  workspaces: CloudWorkspace[]
  usage?: {
    projects: number
    seats: number
    projectLimit: number | null
    seatLimit: number | null
    regularSeats?: number | null
    groupProjects?: string[]
    monthlyAiLimit: number
    aiUsed: number
  }
  projects: SharedEntry[]
}
export type ProjectAccess = {
  regularSeats?: number | null
  seatLimit?: number | null
  groupElsewhere?: boolean
  members: Array<{ userId: string; name: string; role: Role; person: string | null }>
  pending: Array<{
    id: string
    recipient: string
    pairUser: string | null
    linkOnly?: boolean
    direct?: boolean
    role: Role
    person: string | null
    expiresAt: string
  }>
}
export type InboxInvitation = {
  id: string
  project: string
  role: Role
  person: string | null
  title: string | null
  pair: boolean
  sender: string
  expiresAt: string
}
export type Activity = {
  id: string
  projectId: string
  project: string
  at: string
  subject: string | null
  detail: string | null
  read: boolean
  taskId: string | null
  author: string | null
  kind:
    | 'joined'
    | 'paired'
    | 'declined'
    | 'unpaired'
    | 'assigned'
    | 'ready'
    | 'updated'
    | 'progress'
    | 'completed'
    | 'reopened'
    | 'archived'
    | 'restored'
    | 'milestone'
    | 'mention' | 'proof' | 'questioned' | 'confirmed' | 'proof_on' | 'proof_off'
}
export type InboxData = {
  connections?: import('./links').Contact[]
  invitations: InboxInvitation[]
  events: Activity[]
  unread: number
  through: string
  more: boolean
}
export type Invitation = { id: string; code: string; expiresAt: string }
export type Change =
  { taskId: string; status: TaskStatus } | { taskId: string; subtaskId: string; value: number }
type RpcName =
  | 'work_log' | 'require_proof' | 'submit_proof' | 'check_proof'
  | 'overview'
  | 'today'
  | 'discussion'
  | 'comment'
  | 'delete_comment'
  | 'archive'
  | 'restore'
  | 'get'
  | 'save'
  | 'status'
  | 'advance'
  | 'accept'
  | 'move_check'
  | 'move_from_browser'
  | 'move_to_browser'
  | 'create'
  | 'join'
  | 'invite'
  | 'invite_link'
  | 'invite_contact'
  | 'request_connection'
  | 'respond_connection'
  | 'contact_card'
  | 'my_contacts'
  | 'inspect_code'
  | 'inbox'
  | 'read_activity'
  | 'pair'
  | 'unpair'
  | 'decline'
  | 'profile'
  | 'preferences'
  | 'save_preferences'
  | 'members'
  | 'remove'
  | 'revoke'
const errors: Record<string, string> = {
  proof_required: 'Dự án yêu cầu minh chứng. Mở bản mới nhất rồi lưu lại kèm minh chứng.',
  stale_proof: 'Minh chứng hoặc ý kiến vừa thay đổi. Hãy xem lại trước khi xác nhận.',
  invalid_proof: 'Kiểm tra phần mô tả và đường dẫn HTTPS.',
  already_submitted: 'Minh chứng này đã được lưu.',
  already_checked: 'Bạn đã đánh giá bản này rồi.',
  transfer_mismatch: 'Hai bản chưa khớp. Bản gốc vẫn còn. Hãy mở lại dự án để kiểm tra.',
  invalid_history: 'Chưa chuyển được lịch sử. Bản gốc vẫn còn trên trình duyệt.',
  browser_changed: 'Bản trên máy vừa thay đổi. Đóng cửa sổ này và chọn lại dự án.',
  browser_write: 'Không thể lưu trên trình duyệt này. Hãy kiểm tra dung lượng hoặc quyền lưu dữ liệu. Bạn vẫn có thể tải bản JSON.',
  move_blocked: 'Dự án này chỉ có thể sao chép. Mở lại để xem lý do.',
  unconfirmed: 'Hãy xác nhận email trước khi tiếp tục.',
  inactive_link:
    'Lời mời đã hết hạn, đã dùng hoặc dành cho tài khoản khác. Kiểm tra email đăng nhập hoặc xin liên kết mới.',
  inactive_card: 'Mã kết nối này không còn hiệu lực. Hãy xin mã mới.',
  own_card: 'Đây là mã của bạn. Hãy quét mã của người bạn muốn kết nối.',
  name_required: 'Đặt tên hiển thị để người khác nhận ra bạn.',
  contact_changed: 'Kết nối đã thay đổi. Hãy tải lại danh sách.',
  changed_invite: 'Dự án vừa đổi tên. Hãy mở lại lời mời để kiểm tra.',
  contact_limit: 'Đã đạt giới hạn lời mời kết nối. Thử lại vào ngày mai.',
  stale_card: 'Mã hoặc tên hiển thị đã thay đổi. Hãy mở lại để kiểm tra.',
  unauthorized: 'Hãy đăng nhập lại để tiếp tục.',
  forbidden: 'Tài khoản của bạn không có quyền thực hiện thao tác này.',
  stale: 'Bảng vừa thay đổi. Hãy mở bản mới nhất trước khi sửa tiếp.',
  linked_person: 'Thành viên này đã được gắn với một tài khoản. Hãy kiểm tra quyền truy cập trước.',
  invalid_person: 'Không còn người này trên bảng. Hãy chọn lại người được giao việc.',
  invite_limit: 'Dự án đã có 200 lời mời đang chờ. Hãy hủy lời mời cũ trước.',
  already_member: 'Người này đã có quyền. Chọn “Ghép vai trò” cạnh tên của họ bên dưới.',
  invalid_profile: 'Dùng tên tối đa 60 ký tự, không có ký tự điều khiển.',
  invalid_progress: 'Kiểm tra lại số nấc và mở phiên bản mới nhất của công việc.',
  blocked: 'Kiểm tra lại những việc cần hoàn thành trước.',
  comment_rate: 'Bạn gửi hơi nhanh. Thử lại sau một phút.',
  invalid_mention: 'Danh sách thành viên đã thay đổi. Làm mới rồi chọn lại.',
  invalid_invitation:
    'Kiểm tra mã mời và đăng nhập đúng email đã được mời. Mã chỉ dùng được một lần trong 48 giờ.',
  project_limit:
    'Đã đủ số dự án đang theo dõi. Lưu trữ một dự án trước khi thêm hoặc khôi phục dự án khác.',
  archived: 'Dự án đã được lưu trữ. Chủ dự án có thể khôi phục từ danh sách dự án.',
  seat_limit: 'Nhóm đã hết chỗ cho thành viên mới.',
  group_limit: 'Đã có một dự án trên 2 người. Chủ dự án có thể giảm nhóm đó còn 2 người, lưu trữ dự án hoặc nâng gói.',
  idempotency_conflict: 'Yêu cầu trước có nội dung khác. Hãy mở lại danh sách dự án.',
}
export const UNCONFIRMED = 'Chưa nhận được xác nhận từ máy chủ. Hãy kiểm tra kết nối và thử lại.'
export function cloudMessage(error: unknown) {
  const code = error instanceof Error ? error.message : ''
  return Object.hasOwn(errors, code) ? errors[code] : UNCONFIRMED
}
export async function rpc<T>(op: RpcName, body: object = {}): Promise<T> {
  const db = await database()
  const { data, error } = await db
    .rpc('tracker_v1', { op, body })
    .abortSignal(AbortSignal.timeout(20000))
  if (error) {
    if (process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1') {
      if (error.message === 'seat_limit') measure('limit_hit', 'seats')
      if (error.message === 'group_limit') measure('limit_hit', 'group')
      if (error.message === 'project_limit') measure('limit_hit', 'projects')
    }
    throw new Error(error.message)
  }
  if (!data || typeof data !== 'object') throw new Error('invalid')
  if (process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1') {
    if (op === 'invite' || op === 'invite_link' || op === 'invite_contact') measure('collaboration', 'invited')
    if (op === 'accept' || op === 'join') measure('collaboration', data.person ? 'paired' : 'joined')
  }
  return data as T
}
export async function fetchBoard(
  op: 'advance' | 'accept' | 'get' | 'join' | 'save' | 'status' | 'create' | 'move_from_browser' | 'archive' | 'restore',
  body: object,
) {
  const response = await rpc<SharedBoard>(op, body)
  const { plan } = parseProjectPlanJson(JSON.stringify(response.plan))
  if (
    !plan ||
    !response.id ||
    !Number.isSafeInteger(response.revision) ||
    !Object.hasOwn(roleText, response.role)
  )
    throw new Error('invalid')
  return {
    ...response,
    plan,
    // Older self-hosted servers omit this field. The board can still record
    // successful edits during the open session without writing them to disk.
    history: Array.isArray(response.history) ? keepHistory(response.history, plan) : undefined,
  }
}
export function writeBoard(
  board: SharedBoard,
  requestId: string,
  plan: ProjectPlan,
  change?: Change,
  proof?: Evidence,
) {
  const request = { id: board.id, revision: board.revision, requestId, ...(proof && {proof}) }
  return change
    ? fetchBoard('subtaskId' in change ? 'advance' : 'status', { ...request, ...change })
    : fetchBoard('save', { ...request, plan })
}
