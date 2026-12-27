// Tickets travel only in the fragment. The workspace takes a ticket out of
// the address bar at entry and holds it only while the dialog is open.
export type Ticket = { kind: 'join' | 'connect'; code: string }
export type Contact = {
  id: string
  name: string
  at: string
  state: 'connected' | 'sent' | 'received'
}
export type Contacts = {
  code: string | null
  contacts: Contact[]
}
export type Response = 'accept' | 'decline' | 'withdraw' | 'remove' | 'read'
export type PersonPreview = {
  kind: 'connect'
  id: string | null
  name: string
  state: Contact['state'] | 'new' | 'paused'
}
export type Preview =
  | PersonPreview
  | {
      kind: 'join'
      name: string
      role: 'viewer' | 'editor' | 'contributor'
      person: string | null
      title: string | null
      sender: string
      linkOnly: boolean
      expiresAt: string
    }

export function fragment(hash: string): Ticket | null {
  const match = /^#(join|connect)=([a-f0-9]{64})$/.exec(hash)
  return match ? { kind: match[1] as Ticket['kind'], code: match[2] } : null
}

export function ticketURL(ticket: Ticket, origin: string) {
  const hash = '#' + ticket.kind + '=' + ticket.code
  if (!fragment(hash)) throw new Error('inactive_link')
  return new URL('/' + hash, origin).href
}

export function parseTicket(text: string, origin: string): Ticket | null {
  const value = text.trim()
  if (/^[a-f0-9]{64}$/.test(value)) return { kind: 'join', code: value }
  if (!/^https?:\/\/[^\s\\]+$/.test(value) || value.length > 600) return null
  try {
    const url = new URL(value)
    const sameSite =
      origin === 'https://www.purrgress.app' && url.origin === 'https://purrgress.app'
    if (
      url.username ||
      url.password ||
      url.pathname !== '/' ||
      (!sameSite && url.origin !== origin)
    )
      return null
    return fragment(url.hash)
  } catch {
    return null
  }
}
