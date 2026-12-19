// Only the main text of ordinary OOXML files is needed. No filesystem paths,
// macros, links, embedded files, annotations or external relationships are opened.
const xmlLimit = 4 * 1024 * 1024
const filename = 'word/document.xml'
const textDecoder = new TextDecoder('utf-8', { fatal: true })

function crc32(bytes: Uint8Array) {
  let sum = -1
  for (const b of bytes) {
    sum ^= b
    for (let bit = 0; bit < 8; bit++) sum = (sum >>> 1) ^ (sum & 1 ? 0xedb88320 : 0)
  }
  return (sum ^ -1) >>> 0
}

function wrong(): never {
  throw new Error('docx')
}

async function inflate(blob: Blob, size: number) {
  const stream = blob.stream().pipeThrough(new DecompressionStream('deflate-raw'))
  const reader = stream.getReader()
  const output = new Uint8Array(size)
  let used = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      if (used + value.length > size) wrong()
      output.set(value, used)
      used += value.length
    }
    if (used !== size) wrong()
    return output
  } finally {
    await reader.cancel().catch(() => {})
  }
}

// Walk the central directory instead of inflating every entry. It contains
// final sizes even when the original writer used data descriptors.
export async function documentXml(buffer: ArrayBuffer) {
  const bytes = new Uint8Array(buffer)
  if (bytes.length < 22 || bytes.length > 8 * 1024 * 1024) wrong()
  const zip = new DataView(buffer)
  const short = (p: number) => zip.getUint16(p, true)
  const int = (p: number) => zip.getUint32(p, true)
  let end = bytes.length - 22
  while (end >= Math.max(0, bytes.length - 65557) && int(end) !== 0x06054b50) end--
  if (
    end < 0 ||
    int(end) !== 0x06054b50 ||
    end + 22 + short(end + 20) !== bytes.length ||
    short(end + 4) ||
    short(end + 6) ||
    short(end + 8) !== short(end + 10)
  )
    wrong()
  let index = int(end + 16)
  const count = short(end + 10)
  if (count > 4096 || index + int(end + 12) !== end) wrong()
  const directory = index
  let xml: Uint8Array | undefined
  for (let i = 0; i < count; i++) {
    const start = index
    if (start + 46 > end || int(start) !== 0x02014b50) wrong()
    const length = short(start + 28)
    index = start + 46 + length + short(start + 30) + short(start + 32)
    if (index > end) wrong()
    if (
      length !== filename.length ||
      textDecoder.decode(bytes.subarray(start + 46, start + 46 + length)) !== filename
    )
      continue
    const offset = int(start + 42)
    const compressed = int(start + 20),
      size = int(start + 24),
      how = short(start + 10)
    if (
      xml ||
      size > xmlLimit ||
      !size ||
      compressed > directory ||
      offset + 30 > directory ||
      int(offset) !== 0x04034b50 ||
      short(start + 8) & 1 ||
      short(offset + 6) & 1 ||
      short(offset + 8) !== how ||
      short(offset + 26) !== length ||
      textDecoder.decode(bytes.subarray(offset + 30, offset + 30 + length)) !== filename
    )
      wrong()
    const body = offset + 30 + length + short(offset + 28)
    if (body + compressed > directory) wrong()
    if (how === 0) xml = bytes.subarray(body, body + compressed)
    else if (how === 8) xml = await inflate(new Blob([bytes.subarray(body, body + compressed)]), size)
    else wrong()
    if (xml.length !== size || crc32(xml) !== int(start + 16)) wrong()
  }
  if (index !== end || !xml) wrong()
  const text = textDecoder.decode(xml)
  if (/<!DOCTYPE|<!ENTITY/i.test(text) || text.includes('\0')) wrong()
  return text
}

export async function docxText(buffer: ArrayBuffer) {
  const text = await documentXml(buffer)
  const doc = new DOMParser().parseFromString(text, 'application/xml')
  const ns = doc.documentElement.namespaceURI
  if (
    doc.documentElement.localName !== 'document' ||
    !ns ||
    ![
      'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
      'http://purl.oclc.org/ooxml/wordprocessingml/main',
    ].includes(ns) ||
    doc.getElementsByTagName('parsererror').length
  )
    wrong()
  const body = doc.getElementsByTagNameNS(ns, 'body')[0]
  if (!body) wrong()
  const cursor = doc.createTreeWalker(body, NodeFilter.SHOW_ELEMENT, {
    acceptNode: (node) => {
      const n = node as Element
      if (
        n.namespaceURI === ns &&
        ['del', 'moveFrom', 'drawing', 'object', 'pict'].includes(n.localName)
      )
        return NodeFilter.FILTER_REJECT
      return n.namespaceURI === ns ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP
    },
  })
  const output: string[] = []
  let node: Node | null
  while ((node = cursor.nextNode())) {
    const el = node as Element
    if (el.localName === 't') output.push(el.textContent ?? '')
    else if (['p', 'br', 'cr'].includes(el.localName)) output.push('\n')
    else if (el.localName === 'tab') output.push('\t')
  }
  return output.join('').trim()
}
