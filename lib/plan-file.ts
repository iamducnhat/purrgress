export type ImportSource = { text: string; filename?: string }

export async function readPlanFile(files: ArrayLike<File>): Promise<ImportSource> {
  if (files.length !== 1) throw Error('Mỗi lần chỉ nhập một tệp.')
  const file = files[0]
  if (file.size > 2 * 1024 * 1024)
    throw Error('Tệp lớn hơn 2 MiB. Bạn thử bỏ bớt nội dung thừa rồi nhập lại.')
  if (!/\.(json|md|markdown|txt)$/i.test(file.name))
    throw Error('Chọn tệp JSON, Markdown hoặc TXT.')
  let text = ''
  try {
    const data = await file.arrayBuffer()
    text = new TextDecoder('utf-8', { fatal: true }).decode(data)
  } catch {
    throw Error('Không đọc được tệp. Lưu lại dưới dạng UTF-8 rồi thử lại.')
  }
  if (!text.trim()) throw Error('Tệp trống. Chọn tệp khác hoặc dán nội dung.')
  return { text, filename: file.name }
}
