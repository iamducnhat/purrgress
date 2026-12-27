import { displayText, type Display } from './display.ts'
import { MCP_ENDPOINT } from './public-links.ts'
import type { Language } from './languages'

// A deliberately narrow export. Nothing from a board, account or device is
// needed to propose a different layout.
export function displayRequest(
  settings: Display,
  goal: string,
  language: Language,
  target: 'web' | 'pages' | 'local',
  forProject = false,
) {
  return [
    goal.trim(),
    'Help me adjust the Purrgress board display. Respond in ' +
      language +
      '. Use only the display fields below. Ask one question if you need more context.',
    'Current layout: ' + displayText(settings),
    'If you have Purrgress MCP (' +
      MCP_ENDPOINT +
      '), call get_display_options and suggest_display_settings with target "' +
      target +
      (forProject
        ? '". Return only settingsJSON so I can paste it back into this project. Keep my project and request text out of tool calls.'
        : '". Return the complete reviewUrl, including #display=. Do not send the project or my request text to a tool.'),
    'Otherwise return a single raw JSON object like {"format":"purrgress.display/1","settings":{"owner":"hide"}}. No Markdown fences or commentary inside the JSON.',
    'Include only changed fields. For start choose auto (simple list where possible), list, eisenhower (importance vs urgency), gantt, map (dependencies) or io (inputs/outputs). For density choose regular or compact. Set compactSidebar to true for an icon-only sidebar or false for labels. Columns priority, due, owner, estimate accept auto (only if filled), show or hide. Available views eisenhower, gantt, map, io and shortcuts assistant and workflows take true or false. The starting view must be available. No other fields. Never claim you have applied settings.',
  ].join('\n')
}
