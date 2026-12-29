// Check streamed bytes too. A content length may be absent or inaccurate.
export async function raw(request, limit) {
  if (!request.body || Number(request.headers.get('Content-Length')) > limit) throw 413
  const stream = request.body.getReader()
  const bytes = []
  let size = 0
  while (true) {
    const { done, value } = await stream.read()
    if (done) break
    size += value.byteLength
    if (size > limit) {
      void stream.cancel().catch(() => {})
      throw 413
    }
    bytes.push(value)
  }
  return new Uint8Array(await new Blob(bytes).arrayBuffer())
}
