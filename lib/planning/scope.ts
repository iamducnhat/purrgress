import type { PlanRequest } from './proposal.ts'

// A conservative check for literal prohibitions in the user's own answers.
// References are deliberately excluded. This cannot infer paraphrases or intent.
const normalized = (s: string) =>
  s
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}']+/gu, ' ')
    .trim()
const forbidden =
  /^(?:(?:tuyệt đối )?(?:chưa|đừng|không|không được|không cần|tránh|cấm)|do not|don't|don't ever|never|avoid|ne pas|ne jamais|no|nunca|não)\s+(.+)$/u
const conditional =
  /\s(?:nếu|khi|trừ khi|trước khi|cho tới|unless|until|before|if|without|avant|si|sauf|hasta|antes|salvo|se|até|exceto)\s/u

// Only recognize explicit, unconditional clauses. Preserve the action in the
// same form a planner would use for a task title, including its verb ending.
function excludedAction(part: string) {
  const clause = normalized(part)
  const words = forbidden.exec(clause)?.[1]?.replace(/^(?:được|cần)\s+/u, '')
  if (words) return words
  const chinese = /^(?:请勿|不要|不得|禁止)\s*(.+)$/u.exec(clause)?.[1]
  if (chinese && !/如果|除非|之前|以后|直到|时再|但是/u.test(chinese)) return chinese
  const japanese = /^(.+?)しない(?:でください|こと)?$/u.exec(clause)?.[1]
  if (japanese && !/場合|まで|なら|たら|とき|前に|後に/u.test(japanese)) return japanese + 'する'
  const korean = /^(.+?)하지 (?:마세요|말 것|않기)$/u.exec(clause)?.[1]
  if (korean && !/경우|때|전에|까지|다면|후에/u.test(korean)) return korean + '하기'
  return undefined
}
export function exclusions(input: PlanRequest) {
  const { project } = input.base
  const parts = [project.objective, ...project.successCriteria, input.constraints]
    .join('\n')
    .toLowerCase()
    .split(/[\n\r,.;!?，。；！？]+|\s+(?:và|nhưng|and|but)\s+/u)
  const out = new Set<string>()
  for (const part of parts) {
    const phrase = excludedAction(part)
    if (!phrase || phrase.length < 4 || phrase.length > 135 || conditional.test(phrase)) continue
    if (
      /^(?:kể|tính|có|quá|vượt|hơn|exceed|more than|later than|dépasser|plus de|superar|más de|mais de|ultrapassar)\s/u.test(
        phrase,
      )
    )
      continue
    out.add(phrase)
  }
  return [...out].slice(0, 32)
}
export function outOfScope(title: string, limits: string[]) {
  const words = ' ' + normalized(title) + ' '
  return limits.some((phrase) => {
    const i = words.indexOf(' ' + phrase + ' ')
    if (i < 0) return false
    return !/(?:^| )(?:không|đừng|tránh|ngăn|chưa|do not|never|avoid|prevent|no|ne pas|ne jamais|não|nunca|请勿|不要|不得|禁止)$/.test(
      words.slice(0, i),
    )
  })
}

// Capture an exclusive delivery audience separately from the audience of the
// product. Restrict this to explicit statements by the author. An excerpt may
// describe several possible launches or contain unrelated quoted instructions.
export function deliveryLimit(input: PlanRequest) {
  const lines = [input.constraints, ...input.base.project.successCriteria, input.base.project.objective]
  for (const line of lines) {
    for (const raw of line.normalize('NFC').split(/[.,;!?\n\r]/u)) {
      const phrase = raw.trim()
      if (phrase.length > 200 || conditional.test(normalized(phrase))) continue
      const vi =
        /^(?:chỉ|chỉ được) (?:gửi|gởi|chuyển|chia sẻ|phát hành)(?: .{1,110}?)? (?:cho|tới|đến|với) (.+)$/iu.exec(
          phrase,
        ) ??
        /^(?:gửi|gởi|chuyển|chia sẻ)(?: .{1,110}?)? (?:chỉ (?:cho|tới|đến|với)|(?:cho|tới|đến|với) duy nhất) (.+)$/iu.exec(
          phrase,
        )
      const en =
        /^(?:only (?:send|share|email|distribute|deliver)|(?:send|share|email|distribute|deliver)(?: .{1,100}?)? only)(?: .{1,100}?)? (?:to|with) (.+)$/iu.exec(
          phrase,
        ) ??
        /^(?:send|share|email|distribute|deliver)(?: .{1,100}?)? (?:to|with) (.+?) only$/iu.exec(phrase)
      const found = (vi ?? en)?.[1]?.trim()
      if (
        !found ||
        !normalized(found) ||
        found.length > 95 ||
        /(?:^| )(?:và|hay|hoặc|trừ|sau khi|rồi|or|and|except|then|after) /iu.test(found)
      )
        continue
      return { phrase, recipient: found }
    }
  }
  return null
}

export function audienceConflict(text: string, limit: ReturnType<typeof deliveryLimit>) {
  if (!limit) return false
  const target = normalized(limit.recipient).replace(/^the /u, '')
  return text.split(/[.!?;,\n\r]/u).some((part) => {
    const sentence = normalized(part)
    const send =
      /(?:^| )(?:gửi|gởi|chuyển|chia sẻ|phát hành|send|sent|share|shared|email|emailed|distribute|distributed|deliver|delivered) /u.exec(
        sentence,
      )
    if (
      !send ||
      /(?:^| )(?:không|đừng|chưa|tránh|never|not|avoid)$/u.test(sentence.slice(0, send.index))
    )
      return false
    const tail = sentence.slice(send.index + send[0].length)
    const marker = /(?:^| )(?:cho|tới|đến|với|to|with) /u.exec(tail)
    if (!marker) return false
    const named = tail
      .slice(marker.index + marker[0].length)
      .replace(/^(?:riêng |duy nhất |the |only )/u, '')
    if (!(' ' + named + ' ').includes(' ' + target + ' ')) return true
    const extra = named.slice(named.indexOf(target) + target.length)
    return (
      /^(?: và | cùng | and | or )/u.test(extra) &&
      !/^(?: và | and )(?:kiểm tra|xác nhận|đợi|chờ|lưu|ghi nhận|yêu cầu|verify|check|wait|confirm|save|ask) /u.test(
        extra,
      )
    )
  })
}
