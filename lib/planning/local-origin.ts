// The development bridge is available only to a page served directly on loopback.
export function isLocalRequest(headers: Headers, post = false) {
  const host = headers.get('host')?.toLowerCase() ?? ''
  if (!/^(127\.0\.0\.1|localhost|\[::1\])(:[0-9]{1,5})?$/.test(host)) return false
  const origin = headers.get('origin')
  if ((post || origin) && origin !== 'http://' + host && origin !== 'https://' + host) return false
  const fetchSite = headers.get('sec-fetch-site')
  if (fetchSite && fetchSite !== 'same-origin' && fetchSite !== 'none') return false
  const forwarded = headers.get('x-forwarded-host')
  if (forwarded && forwarded.toLowerCase() !== host) return false
  const client = headers.get('x-forwarded-for')
  if (client && !['::1', '127.0.0.1', '::ffff:127.0.0.1'].includes(client.trim())) return false
  if (
    post &&
    (headers.get('content-type')?.split(';')[0].trim() !== 'application/json' ||
      headers.get('x-tracker-action') !== 'draft')
  )
    return false
  return true
}

export async function boundedJson(request: Request | Response, max: number): Promise<unknown> {
  if (Number(request.headers.get('content-length')) > max) throw new Error('too_long')
  const reader = request.body?.getReader()
  if (!reader) throw new Error('invalid')
  let length = 0
  let result = ''
  const decoder = new TextDecoder('utf-8', { fatal: true })
  while (true) {
    const { value, done } = await reader.read()
    if (done) break
    length += value.byteLength
    if (length > max) {
      await reader.cancel()
      throw new Error('too_long')
    }
    result += decoder.decode(value, { stream: true })
  }
  return JSON.parse(result + decoder.decode())
}
