// Every accepted property can only describe a public feature. Keep the
// browser and Worker on this single list. Never ship identifiers or text.
export const labels = {
  product_open: ['direct_or_other', 'portfolio', 'product_hunt', 'github', 'x', 'internal'],
  docs_open: ['tour'],
  project_created: ['manual', 'json', 'mcp'],
  plan_imported: ['1.0', '1.1'],
  task_completed: ['simple', 'check', 'slider', 'mixed'],
} as const

export type EventName = keyof typeof labels
export type EventLabel<N extends EventName> = (typeof labels)[N][number]
export type Measure = <N extends EventName>(name: N, label: EventLabel<N>) => boolean

export function accepts(name: unknown, label: unknown): name is EventName {
  return (
    typeof name === 'string' &&
    typeof label === 'string' &&
    Object.hasOwn(labels, name) &&
    (labels[name as EventName] as readonly string[]).includes(label)
  )
}

export function createMeasure(
  allowed: () => boolean,
  send: (name: EventName, label: string) => unknown,
): Measure {
  return (name, label) => {
    try {
      if (allowed() !== true || !accepts(name, label)) return false
      Promise.resolve(send(name, label)).catch(() => {})
      return true
    } catch {
      return false
    }
  }
}

export function referrerGroup(referrer: string): EventLabel<'product_open'> {
  try {
    const { hostname, protocol } = new URL(referrer)
    if (protocol !== 'https:') return 'direct_or_other'
    const site = hostname.replace(/^www\./, '')
    if (site === 'producthunt.com') return 'product_hunt'
    if (site === 'github.com' || site === 'iamducnhat.github.io') return 'github'
    if (site === 'ducnhatnguyen.id.vn') return 'portfolio'
    if (site === 'x.com' || site === 'twitter.com' || site === 't.co') return 'x'
    if (site === 'purrgress.app') return 'internal'
  } catch {
    // A missing or restricted referrer is normal.
  }
  return 'direct_or_other'
}
