// Every accepted property can only describe a public feature. Keep the
// browser and Worker on this single list. Never ship identifiers or text.
export const featureLabels = {
  template_action: ['project', 'workflow', 'bundle', 'published'],
  planning_action: ['replan', 'assign', 'deadline'],
  plan_reviewed: ['manual', 'json', 'mcp'],
  tool_used: ['prompt_copy', 'mcp_copy', 'repair_copy', 'github'],
  planning_started: ['manual', 'json'],
  board_action: ['add', 'edit', 'remove', 'progress', 'export', 'complete', 'dependency'],
  view_changed: ['list', 'io', 'map', 'gantt', 'eisenhower', 'workload', 'milestone', 'task'],
  problem: ['read', 'save', 'draft'],
  theme_saved: [
    'black-cat',
    'tabby-cat',
    'ginger-cat',
    'white-pearl',
    'calico-cat',
    'russian-blue',
  ],
} as const

const referrals = [
  'direct_or_other',
  'portfolio',
  'product_hunt',
  'github',
  'x',
  'internal',
] as const

export const followupLabels = {
  project_source: referrals,
  board_edited: ['first_edit'],
  board_resumed: ['next_day', 'days_2_6', 'days_7_29', 'days_30_plus'],
} as const

// Counts describe discrete actions only. There are no queries, identifiers,
// project attributes, financial payloads or attempts to link two people.
export const journeyLabels = {
  finder_action: ['button', 'shortcut', 'browse', 'empty', 'suggestion', 'search', 'goal', 'task'],
  report_action: ['opened', 'preview_full', 'preview_masked', 'publish_full', 'publish_masked', 'refreshed', 'copied', 'revoked', 'ai_checked'],
  collaboration: ['invited', 'joined', 'paired'],
  limit_hit: ['projects', 'seats', 'group', 'links', 'suggestions'],
  billing_action: ['pricing', 'choose_pro', 'choose_team', 'open_pro', 'open_team', 'resume', 'portal', 'failure', 'from_report'],
} as const

export const labels = {
  ...journeyLabels,
  ...followupLabels,
  ...featureLabels,
  product_open: referrals,
  docs_open: ['tour'],
  project_created: ['manual', 'json', 'mcp'],
  plan_imported: ['1.0', '1.1', '1.2', '1.3', '1.4'],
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
