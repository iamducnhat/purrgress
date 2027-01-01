import type { Metadata } from 'next'
import { themeBootScript } from '@/lib/theme-settings'
import { DEFAULT_THEME } from '@/lib/themes'
import './fonts.css'
import './globals.css'
import '../components/board/board-fixes.css'
import './workspace.css'
import './shell.css'
import './arrival.css'
import './library.css'
import './intake.css'
import './review.css'
import './import.css'
import './list-links.css'
import '../components/board/desk.css'
import '../components/board/sheets.css'
import '../components/board/rail.css'
import '../components/board/tracking.css'
import './inbox.css'
import './coats.css'
import './interactions.css'
import './appearance.css'
import './purrgress.css'
import './languages.css'
import './planner-tools.css'
import './workflow.css'
import './hub.css'
import './gantt.css'
import './assist.css'
import './account.css'
import '../components/board/editing.css'
import '../components/board/overview.css'
import './task-feedback.css'
import './tabby.css'
import './white-pearl.css'
import './storage.css'
import './display.css'
import './preferences.css'
import './precision.css'
import './reports.css'
import './guidance.css'
import '../web/tour.css'
import './site.css'
import './product.css'
import './rehearsal.css'
import './demo-film.css'
import './quickstart.css'
import './pickers.css'

export const metadata: Metadata = {
  title: 'Purrgress',
  description: 'Plan projects and track tasks on your own or with a small team.',
  robots: { index: false, follow: false },
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" data-theme={DEFAULT_THEME} data-scheme="light" suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: themeBootScript }} />
        {children}
      </body>
    </html>
  )
}
