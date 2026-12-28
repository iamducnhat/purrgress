import type { Goal } from './find-actions.ts'
import type { Overview, SharedBoard } from './cloud/client.ts'

// Anything without an existing goal maps to one specific, local Finder entry.
// The classifier cannot provide links, labels, arguments or executable commands.
export const directActions = [
  'links', 'due', 'priority', 'assignee', 'editTask', 'gantt', 'io', 'list', 'compact',
  'projectName', 'projectDates', 'team', 'milestones', 'templates', 'account',
  'theme', 'backup', 'projectSettings',
] as const
export type DirectAction = (typeof directActions)[number]
export type Suggestion = Goal | DirectAction
export type FinderAccess = { account: string; project?: string }

export function finderAccess(
  account?: string,
  info?: Overview | null,
  board?: Pick<SharedBoard, 'workspaceId' | 'id' | 'archived'> | null,
): FinderAccess | undefined {
  if (!account || !info) return
  const tier = info.workspaces.find((w) => w.id === info.personal)?.tier
  if (tier === 'pro' || tier === 'team') return { account }
  if (board && !board.archived &&
    info.workspaces.some((w) => w.id === board.workspaceId && w.tier === 'team'))
    return { account, project: board.id }
}

// Use the same conservative filter before leaving the tab and at the edge.
// This catches common identifiers, not all personal information.
export function eligibleText(text: unknown): text is string {
  return (
    typeof text === 'string' &&
    !!text.trim() &&
    text.length <= 160 &&
    !/[\p{Cc}\p{Cf}@\\<>]|(?:https?:|www\.|\b[\w-]+\.[a-z]{2,}(?:\b|\/))|\b(?:pass(?:word)?|secret|api[-_ ]?key|bearer|mật khẩu|token|private key)\b|(?:\d[\s()+.\-]*){6,}|[a-z\d_-]{28,}/iu.test(text)
  )
}

export function eligibleQuery(text: unknown): text is string {
  if (!eligibleText(text) || text !== text.trim()) return false
  const letters = text.match(/\p{L}/gu)?.length ?? 0
  return letters >= (/[一-鿿ぁ-ヿ가-힣]/u.test(text) ? 2 : 3)
    && !/(?:\b\w+:\/\/|[＠<>{}]|\b(?:otp|pin|pwd|login code|access code|mã mời|mã xác nhận)\b|(?:^|\s)(?:[A-Z]:\\|~?\/\w+\/))/iu.test(text)
}
