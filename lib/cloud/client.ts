import type { SupabaseClient } from '@supabase/supabase-js'
import type { ProjectPlan, TaskStatus } from '../types'
import { parseProjectPlanJson } from '../plan-validation'

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const publicKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
export const enabled =
  process.env.NEXT_PUBLIC_PURRGRESS_STATIC !== '1' &&
  !!url &&
  !!publicKey?.startsWith('sb_publishable_') &&
  (/^https:\/\/[A-Za-z0-9.-]+(?::\d+)?\/?$/.test(url) ||
    /^http:\/\/(127\.0\.0\.1|localhost):\d+\/?$/.test(url))

export const sandbox =
  enabled &&
  process.env.NEXT_PUBLIC_TRACKER_SANDBOX === '1' &&
  url === 'http://127.0.0.1:4792' &&
  publicKey === 'sb_publishable_progress_tracker_local_sandbox'
let pending: Promise<SupabaseClient> | undefined
export function database() {
  if (!enabled || !url || !publicKey) throw new Error('unavailable')
  if (process.env.NEXT_PUBLIC_PURRGRESS_STATIC !== '1' && !pending)
    pending = import('@supabase/supabase-js').then(({ createClient }) =>
      createClient(
        url,
        publicKey,
        sandbox ? { auth: { storageKey: 'progress-tracker:sandbox:auth' } } : undefined,
      ),
    )
  if (!pending) throw new Error('unavailable')
  return pending
}
export type Role = 'owner' | 'editor' | 'contributor' | 'viewer'
export const roleText: Record<Role, string> = {
  owner: 'Chủ dự án',
  editor: 'Biên tập',
  contributor: 'Thành viên',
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
export type SharedBoard = Header & { plan: ProjectPlan }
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
  startDate: string
  endDate: string
  next: { id: string; title: string; period: string; state: 'ready' | 'in_progress' | 'blocked' } | null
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
    monthlyAiLimit: number
    aiUsed: number
  }
  projects: SharedEntry[]
}
export type ProjectAccess = {
  members: Array<{ userId: string; name: string; role: Role; person: string | null }>
  pending: Array<{
    id: string
    recipient: string
    pairUser: string | null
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
}
export type InboxData = {
  invitations: InboxInvitation[]
  events: Activity[]
  unread: number
  through: string
  more: boolean
}
export type Invitation = { code: string; expiresAt: string }
export type Change =
  | { taskId: string; status: TaskStatus }
  | { taskId: string; subtaskId: string; value: number }
type RpcName =
  | 'overview'
  | 'archive'
  | 'restore'
  | 'get'
  | 'save'
  | 'status'
  | 'advance'
  | 'accept'
  | 'create'
  | 'join'
  | 'invite'
  | 'inbox'
  | 'read_activity'
  | 'pair'
  | 'unpair'
  | 'decline'
  | 'profile'
  | 'members'
  | 'remove'
  | 'revoke'
const errors: Record<string, string> = {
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
  invalid_invitation:
    'Kiểm tra mã mời và đăng nhập đúng email đã được mời. Mã chỉ dùng được một lần trong 48 giờ.',
  project_limit:
    'Đã đủ số dự án đang theo dõi. Lưu trữ một dự án trước khi thêm hoặc khôi phục dự án khác.',
  archived: 'Dự án đã được lưu trữ. Chủ dự án có thể khôi phục từ danh sách dự án.',
  seat_limit: 'Nhóm đã hết chỗ cho thành viên mới.',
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
  if (error) throw new Error(error.message)
  if (!data || typeof data !== 'object') throw new Error('invalid')
  return data as T
}
export async function fetchBoard(
  op: 'advance' | 'accept' | 'get' | 'join' | 'save' | 'status' | 'create' | 'archive' | 'restore',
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
  return { ...response, plan }
}
export function writeBoard(board: SharedBoard, requestId: string, plan: ProjectPlan, change?: Change) {
  const request = { id: board.id, revision: board.revision, requestId }
  return change
    ? fetchBoard('subtaskId' in change ? 'advance' : 'status', { ...request, ...change })
    : fetchBoard('save', { ...request, plan })
}
