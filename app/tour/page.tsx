'use client'

import { useEffect, useSyncExternalStore } from 'react'
import { LanguageProvider } from '@/components/Language'
import { legacyTour } from '@/lib/site-navigation'
import Roadmap from '@/web/tour/Roadmap'

const subscribe = () => () => {}

export default function Tour() {
  const ready = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  )
  const destination = ready ? legacyTour(new URL(location.href)) : undefined
  useEffect(() => {
    if (destination) location.replace(destination)
  }, [destination])
  return ready && !destination ? (
    <LanguageProvider>
      <Roadmap />
    </LanguageProvider>
  ) : null
}
