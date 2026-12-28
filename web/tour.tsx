import { createRoot } from 'react-dom/client'
import { LanguageProvider } from '@/components/Language'
import { legacyTour } from '@/lib/site-navigation'
import Roadmap from './tour/Roadmap'

// Keep public links to the old tour. Never forward account or invite parameters.
const destination = legacyTour(new URL(location.href))
if (destination) location.replace(destination)
else
  createRoot(document.getElementById('purrgress')!).render(
    <LanguageProvider>
      <Roadmap />
    </LanguageProvider>,
  )
