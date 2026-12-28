// Only stable references are kept. Resolve current labels and access from the
// open board, even if an item has been renamed or the language has changed.
export const starLimit = 40
export const recentLimit = 8
export const actionRef = (id: string) => 'a:' + id
export const taskRef = (id: string) => 't:' + id

const action = /^a:[a-z][a-zA-Z0-9]{0,31}$/
const task = /^t:[a-z][a-z0-9_-]{0,63}$/
export const validStar = (ref: string, personal: boolean) =>
  typeof ref === 'string' && (personal ? action : task).test(ref)

export function readRefs(raw: string | null, limit = starLimit): string[] {
  if (!raw || raw.length > 4096) return []
  try {
    const refs = JSON.parse(raw)
    if (Array.isArray(refs))
      return [...new Set<string>(refs.filter((ref) => validStar(ref, true) || validStar(ref, false)))].slice(0, limit)
  } catch {
    // The Finder can still work with damaged or unavailable browser data.
  }
  return []
}
export function remember(ref: string, previous: readonly string[]) {
  if (!validStar(ref, true) && !validStar(ref, false)) return previous
  return [ref, ...previous.filter((other) => other !== ref)].slice(0, recentLimit)
}
export function changeStar(ref: string, list: readonly string[]) {
  if (list.includes(ref)) return list.filter((item) => item !== ref)
  if (list.length >= starLimit) return null
  return [ref, ...list]
}

const prefix = 'purrgress:finder:1:'
const localPrefix = (id: string) => prefix + JSON.stringify(['local', id]) + ':'
export function finderKeys(account: string | undefined, board?: { id: string; cloud: boolean; sample?: boolean }) {
  const scope = !board ? null : !board.cloud && !board.sample
    ? localPrefix(board.id)
    : prefix + JSON.stringify([board.cloud ? 'cloud' : 'sample', board.id]) + ':'
  const identity = account || 'guest'
  return {
    actions: prefix + 'guest-actions',
    tasks: scope && scope + identity + ':tasks',
    recent: scope && scope + identity + ':recent',
  }
}

export function forgetLocalFinder(storage: Storage, board: string) {
  const match = localPrefix(board)
  for (let i = storage.length - 1; i >= 0; i--) {
    const key = storage.key(i)
    if (key?.startsWith(match)) storage.removeItem(key)
  }
}
