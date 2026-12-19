import { readFileSync } from 'node:fs'
import path from 'node:path'
import Workspace from '@/components/Workspace'

export default function Page() {
  const externalPrompt = readFileSync(path.join(process.cwd(), 'docs/ai/EXTERNAL-PROMPT.txt'), 'utf8')
  return <Workspace externalPrompt={externalPrompt} />
}
