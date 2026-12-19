import { docxText } from './docx.ts'

export const documentLimit = 100 * 1024
const pdfPageLimit = 60

async function readPdf(data: ArrayBuffer) {
  // Only load the decoder after a PDF was selected. Ship the matching worker
  // with the application and pass it bytes. No user-provided URL is opened.
  const { getDocument, GlobalWorkerOptions } = await import('pdfjs-dist')
  GlobalWorkerOptions.workerSrc = process.env.NEXT_PUBLIC_PURRGRESS_STATIC === '1'
    ? new URL('./pdf.worker.min.mjs', document.baseURI).toString()
    : new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString()
  const job = getDocument({
    data: new Uint8Array(data),
    disableFontFace: true,
    enableXfa: false,
    useSystemFonts: false,
    useWorkerFetch: false,
    useWasm: false,
    stopAtErrors: true,
    disableAutoFetch: true,
    disableRange: true,
    disableStream: true,
    isOffscreenCanvasSupported: false,
  })
  let expired = false
  const timer = setTimeout(() => {
    expired = true
    void job.destroy().catch(() => {})
  }, 20000)
  try {
    const doc = await job.promise
    let text = ''
    for (let n = 1; n <= Math.min(doc.numPages, pdfPageLimit); n++) {
      const page = await doc.getPage(n)
      const reader = page.streamTextContent().getReader()
      try {
        while (text.length <= documentLimit) {
          const { value, done } = await reader.read()
          if (done) break
          for (const run of value.items) {
            if (typeof run.str !== 'string') continue
            text += run.str + (run.hasEOL ? '\n' : ' ')
            if (text.length > documentLimit) break
          }
        }
      } finally {
        await reader.cancel().catch(() => {})
        page.cleanup()
      }
      text += '\n\n'
      if (text.length > documentLimit) break
    }
    if (expired) throw new Error('timeout')
    return { text, shortened: doc.numPages > pdfPageLimit }
  } finally {
    clearTimeout(timer)
    await job.destroy().catch(() => {})
  }
}

export async function readTextSource(file: File) {
  const ext = file.name.split('.').at(-1)?.toLowerCase()
  if (!ext || !['txt', 'md', 'pdf', 'docx'].includes(ext))
    throw new Error('Chọn tệp PDF, DOCX, TXT hoặc Markdown.')
  if (file.size > 8 * 1024 * 1024)
    throw new Error('Tệp lớn hơn 8 MiB. Bạn có thể dán riêng đoạn cần đọc.')
  let result: { text: string; shortened: boolean }
  try {
    const bytes = await file.arrayBuffer()
    if (ext === 'pdf') result = await readPdf(bytes)
    else if (ext === 'docx') result = { text: await docxText(bytes), shortened: false }
    else result = { text: new TextDecoder('utf-8', { fatal: true }).decode(bytes), shortened: false }
    if (result.text.includes('\0')) throw new Error('invalid')
  } catch {
    throw new Error(
      ext === 'txt' || ext === 'md'
        ? 'Hãy lưu văn bản dưới dạng UTF-8 rồi thử lại.'
        : 'Chưa đọc được tệp này. Thử bản không có mật khẩu hoặc dán đoạn cần dùng.',
    )
  }
  const text = result.text
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  if (!text)
    throw new Error(
      ext === 'pdf'
        ? 'Không tìm thấy chữ trong PDF. Nếu đây là bản quét, hãy dán phần chữ bạn cần.'
        : 'Tài liệu chưa có phần chữ đọc được.',
    )
  return {
    text: text.slice(0, documentLimit).replace(/[\uD800-\uDBFF]$/u, ''),
    shortened: result.shortened || text.length > documentLimit,
  }
}
