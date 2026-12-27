import { parseProjectPlanJson } from '../plan-validation.ts'
import type { ProjectPlan } from '../types.ts'

// Only the digest crosses the network when a browser opens a review.
// The 256-bit decryption key stays in a fragment, out of HTTP request URLs.
function bytesToUrl(bytes: Uint8Array) {
  return btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .slice(0, 43)
}
function decodeTicket(ticket: string) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(ticket)) throw Error('Invalid review key')
  const bytes = Uint8Array.from(atob(ticket.replaceAll('-', '+').replaceAll('_', '/') + '='), (c) =>
    c.charCodeAt(0),
  )
  if (bytes.length !== 32 || bytesToUrl(bytes) !== ticket) throw Error('Invalid review key')
  return bytes
}

export async function reviewId(ticket: string) {
  return bytesToUrl(new Uint8Array(await crypto.subtle.digest('SHA-256', decodeTicket(ticket))))
}

export type ReviewKind = 'plan' | 'selection' | 'changes' | 'template'
export function sealDraft(plan: ProjectPlan, expiresAt: number) {
  return sealItem('plan', plan, expiresAt)
}
export async function sealItem(kind: ReviewKind, value: unknown, expiresAt: number) {
  const secret = crypto.getRandomValues(new Uint8Array(32))
  const ticket = bytesToUrl(secret)
  const nonce = crypto.getRandomValues(new Uint8Array(12))
  const key = await crypto.subtle.importKey('raw', secret, 'AES-GCM', false, ['encrypt'])
  const bytes = new TextEncoder().encode(JSON.stringify({ expiresAt, [kind]: value }))
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, bytes)
  const envelope = new Uint8Array(12 + ciphertext.byteLength)
  envelope.set(nonce)
  envelope.set(new Uint8Array(ciphertext), 12)
  return { ticket, id: await reviewId(ticket), envelope: envelope.buffer }
}

export async function openItem(
  kind: ReviewKind,
  ticket: string,
  envelope: ArrayBuffer,
  now = Date.now(),
): Promise<unknown> {
  if (envelope.byteLength < 29 || envelope.byteLength > 3 * 1024 * 1024)
    throw Error('Invalid draft')
  const key = await crypto.subtle.importKey('raw', decodeTicket(ticket), 'AES-GCM', false, [
    'decrypt',
  ])
  const bytes = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: envelope.slice(0, 12) },
    key,
    envelope.slice(12),
  )
  const data = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
  if (!Number.isSafeInteger(data?.expiresAt) || data.expiresAt <= now) throw Error('Expired draft')
  if (!Object.hasOwn(data, kind)) throw Error('Wrong review kind')
  return data[kind]
}
export async function openDraft(ticket: string, envelope: ArrayBuffer, now = Date.now()) {
  const { plan } = parseProjectPlanJson(
    JSON.stringify(await openItem('plan', ticket, envelope, now)),
  )
  if (!plan) throw Error('Invalid proposal')
  return plan
}

async function getEnvelope(ticket: string, signal: AbortSignal) {
  const id = await reviewId(ticket)
  const response = await fetch('/api/review', {
    method: 'POST',
    credentials: 'omit',
    redirect: 'error',
    referrerPolicy: 'no-referrer',
    cache: 'no-store',
    signal,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id }),
  })
  if (!response.ok) throw Error('Unavailable draft')
  return response.arrayBuffer()
}
export async function fetchReview(ticket: string, signal: AbortSignal) {
  return openDraft(ticket, await getEnvelope(ticket, signal))
}
export async function fetchItem(kind: ReviewKind, ticket: string, signal: AbortSignal) {
  return openItem(kind, ticket, await getEnvelope(ticket, signal))
}
