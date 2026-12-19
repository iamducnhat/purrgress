import { createRoot } from 'react-dom/client'
import Workspace from '@/components/Workspace'
import externalPrompt from '../docs/ai/EXTERNAL-PROMPT.txt'

// The static build uses the same editor, validation and storage as the Next app.
const root = document.getElementById('purrgress')
if (root) createRoot(root).render(<Workspace externalPrompt={externalPrompt} />)
