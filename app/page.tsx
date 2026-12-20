import { readFileSync } from 'node:fs'
import path from 'node:path'
import Workspace from '@/components/Workspace'

import { LANGUAGES, type Language } from '@/lib/languages'

export default function Page() {
  const prompts = Object.fromEntries(
    LANGUAGES.map((tag) => {
      const suffix = tag === 'vi' ? '' : '.' + tag
      return [
        tag,
        readFileSync(path.join(process.cwd(), 'docs/ai/EXTERNAL-PROMPT' + suffix + '.txt'), 'utf8'),
      ]
    }),
  ) as Record<Language, string>
  return <Workspace prompts={prompts} />
}
