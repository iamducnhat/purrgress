import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { LANGUAGES } from '@/lib/languages'

// The static build copies just these files. Use the same fixed public list
// when serving the local edition without a prior static build.
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ resource: string }> },
) {
  const { resource } = await params
  const language = LANGUAGES.find((tag) => resource === 'plan.' + tag + '.txt')
  if (language) {
    const suffix = language === 'vi' ? '' : '.' + language
    return new Response(
      await readFile(path.join(process.cwd(), 'docs/ai/EXTERNAL-PROMPT' + suffix + '.txt'), 'utf8'),
      {
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      },
    )
  }
  if (resource === 'invitation.jpg' || resource === 'notifications.jpg') {
    return new Response(
      new Uint8Array(await readFile(path.join(process.cwd(), 'docs/assets', resource))),
      {
        headers: { 'Content-Type': 'image/jpeg' },
      },
    )
  }
  return new Response(null, { status: 404 })
}
