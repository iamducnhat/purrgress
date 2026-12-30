import { createRoot } from 'react-dom/client'
import Workspace from '@/components/Workspace'
import { prompts } from './prompts'

// The static build uses the same editor, validation and storage as the Next app.
const root = document.getElementById('purrgress')
// An apex visit must never open a second local workspace if navigation is delayed.
if (root && !(process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1' && location.hostname === 'purrgress.app'))
  createRoot(root).render(<Workspace prompts={prompts} />)
