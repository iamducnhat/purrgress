'use client'
import { useSyncExternalStore } from 'react'

// Use the same breakpoint as the two-column phone toolbar in desk.css.
// Subscribe to the boundary, not every resize while the keyboard is open.
const phoneBoard = '(max-width: 655px)'
function subscribeToBoardWidth(change: () => void) {
  const size = window.matchMedia(phoneBoard)
  size.addEventListener('change', change)
  return () => size.removeEventListener('change', change)
}
const isPhoneBoard = () => window.matchMedia(phoneBoard).matches
const desktopBoard = () => false

export const usePhoneBoard = () =>
  useSyncExternalStore(subscribeToBoardWidth, isPhoneBoard, desktopBoard)
