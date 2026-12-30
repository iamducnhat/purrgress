// Decide once per document. A change to the address bar must never switch a
// live form from the isolated store to a previous user's browser library.
export const temporaryTab =
  typeof window !== 'undefined' &&
  (new URLSearchParams(window.location?.search).get('temporary') === '1' ||
    /^\/help(?:-vi)?-tab(?:\.html)?\/?$/.test(window.location?.pathname ?? ''))

// For navigation inside the app only. A fresh document can keep the mode,
// never the session. Copied public links and external URLs stay unchanged.
export function tabHref(path: string, temporary = temporaryTab) {
  if (!temporary || !/^(?:\/(?!\/)|\.\/|\?)/.test(path)) return path
  const marker = path.indexOf('#')
  const base = marker === -1 ? path : path.slice(0, marker)
  const hash = marker === -1 ? '' : path.slice(marker)
  const q = base.indexOf('?')
  const query = new URLSearchParams(q === -1 ? '' : base.slice(q + 1))
  query.set('temporary', '1')
  return (q === -1 ? base : base.slice(0, q)) + '?' + query + hash
}

export function volatileStorage(): Storage {
  const data = new Map<string, string>()
  return {
    get length() {
      return data.size
    },
    key: (i) => [...data.keys()][i] ?? null,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, String(value))
    },
    removeItem: (key) => {
      data.delete(key)
    },
    clear: () => data.clear(),
  }
}

// sessionStorage may survive a reload or be copied from the opener. Store
// neither drafts nor the project library there on a shared machine.
const projects = volatileStorage()
const drafts = volatileStorage()
export const browserStorage = () => (temporaryTab ? projects : localStorage)
export const draftStorage = () => (temporaryTab ? drafts : sessionStorage)
export function hasTemporaryWork() {
  if (!temporaryTab) return false
  if (drafts.length) return true
  for (let i = 0; i < projects.length; i++) {
    if (/^(progress-tracker:boards:|purrgress:(template|values):)/.test(projects.key(i) ?? ''))
      return true
  }
  return false
}
export function clearTemporaryWork() {
  projects.clear()
  drafts.clear()
}

// A separate auth key also prevents a storage event or a BroadcastChannel
// in a regular window from signing the temporary tab in (or out).
export function temporaryAuth() {
  return {
    storageKey: 'purrgress:temporary:' + crypto.randomUUID(),
    persistSession: false,
    detectSessionInUrl: false,
    experimental: { passkey: true },
  }
}
