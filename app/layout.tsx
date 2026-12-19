import type { Metadata } from 'next'
import { themeBootScript } from '@/lib/theme-settings'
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
import '../components/board/desk.css'
import '../components/board/sheets.css'
import '../components/board/rail.css'
import '../components/board/tracking.css'
import './inbox.css'
import './coats.css'
import './interactions.css'
import './appearance.css'
import './purrgress.css'

export const metadata: Metadata = {
  title: 'Purrgress',
  description: 'Lên kế hoạch và theo dõi công việc cho cá nhân và nhóm nhỏ.',
  robots: { index: false, follow: false },
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="vi" data-theme="tabby-cat" data-scheme="light" suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: themeBootScript }} />
        {children}
      </body>
    </html>
  )
}
