import type { Language } from '../../lib/languages.ts'
import type { ProjectPlan } from '../../lib/types.ts'
import en from './en.json' with { type: 'json' }
import vi from './vi.json' with { type: 'json' }
import fr from './fr.json' with { type: 'json' }
import es from './es.json' with { type: 'json' }
import pt from './pt.json' with { type: 'json' }
import ja from './ja.json' with { type: 'json' }
import ko from './ko.json' with { type: 'json' }
import zh from './zh-Hans.json' with { type: 'json' }

export const copy: Record<Language, typeof en> = {
  en,
  vi,
  ja,
  ko,
  'zh-Hans': zh,
  fr,
  es,
  pt,
}

// The table and editable copy share the same priorities and order.
export const priorities = [
  { id: 'next', priority: 'P0', items: ['undo', 'today'] },
  { id: 'later', priority: 'P1', items: ['templates', 'repeat', 'accounts'] },
  { id: 'exploring', priority: 'P2', items: ['calendar', 'comments'] },
] as const

// The plan format requires a calendar. Give the practice copy one example
// planning period, without assigning a due date to any release or task.
export function roadmapPlan(language: Language, now = new Date()): ProjectPlan {
  const t = copy[language]
  const startDate = now.toISOString().slice(0, 10)
  const endDate = new Date(now.getTime() + 27 * 86400000).toISOString().slice(0, 10)
  return {
    schemaVersion: '1.0',
    project: {
      name: 'Purrgress · ' + t.roadmap,
      objective: t.sandbox,
      successCriteria: [t.roadmapIntro],
      language,
      timeZone: 'UTC',
      cadence: 'custom',
      startDate,
      endDate,
    },
    people: [],
    periods: [{ id: 'ideas', label: t.roadmap, startDate, endDate }],
    goals: priorities.map(({ id, items }) => ({
      id,
      name: t[id],
      successCriteria: items.map((key) => t[key][1]).join(' '),
    })),
    milestones: [],
    tasks: priorities.flatMap(({ id: goalId, priority, items }) =>
      items.map((id) => ({
        id,
        title: t[id][0],
        description: t[id][1],
        periodId: 'ideas',
        goalId,
        priority,
        status: 'todo' as const,
        assigneeIds: [],
        dependsOn: [],
        inputs: [],
        outputs: [],
        dueDate: null,
        definitionOfDone: t[id][2],
        effortMinutes: null,
      })),
    ),
  }
}
