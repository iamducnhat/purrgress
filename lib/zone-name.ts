const local: Record<string, string> = {
  'Asia/Ho_Chi_Minh': 'Việt Nam (UTC+7)',
  'Asia/Saigon': 'Việt Nam (Sài Gòn)',
  UTC: 'UTC',
}
export function zoneName(timeZone: string) {
  if (Object.hasOwn(local, timeZone)) return local[timeZone]
  const names = timeZone.replaceAll('_', ' ').split('/')
  if (names.length === 1 || names[0] === 'Etc') return timeZone
  return names.at(-1) + ' · ' + names.slice(0, -1).join(', ')
}
