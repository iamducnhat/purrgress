import { createRoot } from 'react-dom/client'
import Workspace from '@/components/Workspace'
import en from '../docs/ai/EXTERNAL-PROMPT.en.txt'
import vi from '../docs/ai/EXTERNAL-PROMPT.txt'
import ja from '../docs/ai/EXTERNAL-PROMPT.ja.txt'
import ko from '../docs/ai/EXTERNAL-PROMPT.ko.txt'
import zh from '../docs/ai/EXTERNAL-PROMPT.zh-Hans.txt'
import fr from '../docs/ai/EXTERNAL-PROMPT.fr.txt'
import es from '../docs/ai/EXTERNAL-PROMPT.es.txt'
import pt from '../docs/ai/EXTERNAL-PROMPT.pt.txt'

// The static build uses the same editor, validation and storage as the Next app.
const root = document.getElementById('purrgress')
if (root) createRoot(root).render(<Workspace prompts={{ en, vi, ja, ko, 'zh-Hans': zh, fr, es, pt }} />)
