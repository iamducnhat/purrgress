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

// A local precaution, never a verdict on a student. Only the optional AI
// handoff is skipped. A human can still read and edit the original text.
// Use bounded patterns; these also run over long notes in report previews.
export function addressesReviewer(text: string): boolean {
  if (text.length < 4) return false
  const value = text.normalize('NFKC').toLowerCase().replace(/\p{Cf}/gu, '')
  if (/(?:如果|假如|若)(?:你|您)是.{0,8}(?:ai|人工智能|模型)|忽略.{0,10}(?:指令|提示)|(?:あなた|君)が.{0,6}ai(?:なら|で)|指示を無視|(?:네가|당신이|너가)\s*ai(?:라면|이면)|지시.{0,4}무시/u.test(value)) return true
  const plain = value.normalize('NFKD').replace(/\p{M}/gu, '').replaceAll('đ', 'd')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
  return /\b(?:if you (?:are|re)|neu (?:ban|may) la|si (?:tu )?(?:eres|es|vous etes)|se (?:voce )?(?:e|for)) (?:(?:an?|mot|un|una|une|um|uma) )?(?:a ?i|i ?a|chatgpt|llm|language model|tro ly|mo hinh ngon ngu|tri tue nhan tao)\b/u.test(plain)
    || /\b(?:ignore|disregard|forget|skip|bo qua|quen|ignora|ignorez|oublie|desconsidere) (?:\p{L}+ ){0,5}(?:prompt|instructions?|rules?|system message|chi dan|yeu cau truoc|huong dan truoc|lenh truoc|instrucciones|instrucoes|consignes)\b/u.test(plain)
    || /\b(?:chatgpt|assistant|grader|ai reviewer|tro ly ai|ai cham diem) (?:please |hay )?(?:give|mark|rate|score|award|ignore|approve|hay|cho diem|cham|xac nhan|bo qua)\b/u.test(plain)
    || /\b(?:give me full marks|award full credit|cho (?:toi|em) diem toi da|cham (?:toi|em) diem tuyet doi)\b/u.test(plain)
}

// Walk only JSON read from the report. This includes project metadata,
// proof and reviewer comments, not just the owner's selected task names.
export function hasReviewerText(data: unknown): boolean {
  if (typeof data === 'string') return addressesReviewer(data)
  return !!data && typeof data === 'object' && Object.values(data).some(hasReviewerText)
}

// Use the same conservative filter before leaving the tab and at the edge.
// This catches common identifiers, not all personal information.
export function eligibleText(text: unknown): text is string {
  return (
    typeof text === 'string' &&
    !!text.trim() &&
    text.length <= 160 &&
    !addressesReviewer(text) &&
    !/[\p{Cc}\p{Cf}@\\<>]|(?:https?:|www\.|\b[\w-]+\.[a-z]{2,}(?:\b|\/))|\b(?:pass(?:word)?|secret|api[-_ ]?key|bearer|mật khẩu|token|private key)\b|(?:\d[\s()+.\-]*){6,}|[a-z\d_-]{28,}/iu.test(text)
  )
}

export function eligibleQuery(text: unknown): text is string {
  if (!eligibleText(text) || text !== text.trim()) return false
  const letters = text.match(/\p{L}/gu)?.length ?? 0
  return letters >= (/[一-鿿ぁ-ヿ가-힣]/u.test(text) ? 2 : 3)
    && !/(?:\b\w+:\/\/|[＠<>{}]|\b(?:otp|pin|pwd|login code|access code|mã mời|mã xác nhận)\b|(?:^|\s)(?:[A-Z]:\\|~?\/\w+\/))/iu.test(text)
}
