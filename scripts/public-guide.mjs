import { LANGUAGE_NAMES, LANGUAGES } from '../lib/languages.ts'
import { PUBLIC_SITE, REPOSITORY_URL, MCP_ENDPOINT } from '../lib/public-links.ts'
import { THEMES } from '../lib/themes.ts'
import { copy, priorities } from '../web/tour/data.ts'

// This document is useful on its own if a link reader or browser cannot run
// the editor. Its only inputs are public examples and the product tour.
const escape = (text) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const t = copy.en
const features = [t.list, t.graph, t.mixed, t.io, t.load, t.checkpoint, t.details, t.finishText]
const coats = THEMES.map((cat) => cat.name).join(', ')
const planning = [
  t.brief,
  'To plan with an AI chat, give it the instructions below and your project brief. If it cannot open links, attach the text file or paste its contents.',
  'Ask for one UTF-8 JSON object. In Purrgress, choose Import JSON, drop the file or paste the reply, then check dates, people and dependencies before creating the project.',
  'If a plan fails validation, copy the repair instructions back into the chat and review the revised plan.',
]
const storage = 'Projects stay in this browser profile. Export JSON to keep a backup. Sharing the app link does not share your board. A project export can include names, dates and private notes.'
const format = 'Use schemaVersion "1.0" for ordinary tasks or "1.1" for a plan with subtasks. A task can mix checkboxes and stepped sliders. Give separate tasks to work with different assignees, deadlines or dependencies.'
const rules = [
  'Project dates use YYYY-MM-DD and an IANA time zone. Periods fit inside the project, in order, without overlap. The project needs a success criterion, a period and a goal.',
  'Use IDs in assigneeIds, dependsOn and taskIds. Dependencies point to earlier tasks or tasks in the same period and cannot form loops. New work starts at todo.',
  'Each subtask has an id, title, kind, steps and value. A check has one step. A slider has 2 to 10000 steps and can have a unit. Use integer values from 0 to steps. A group label is optional.',
]
export const summary = 'Purrgress is a free project tracker. Build a plan or import JSON from an AI chat. Track tasks, dependencies and milestones in your browser without an account.'
const resources = [
  ['Product tour', 'tour.html'],
  ['Project Plan 1.0 schema', 'project-plan.v1.schema.json'],
  ['Project Plan 1.1 schema', 'project-plan.v1.1.schema.json'],
  ['Photo book with subtasks', 'tracking.json'],
  ['Purrgress license (MITNC-1.0)', 'LICENSE.txt'],
]
const prompts = LANGUAGES.map((lang) => [LANGUAGE_NAMES[lang], 'plan.' + lang + '.txt'])
const link = ([label, file]) => '<a href="./' + file + '">' + escape(label) + '</a>'
const mdLink = ([label, file]) => '- [' + label + '](' + PUBLIC_SITE + file + ')'
const list = (items) => '<ul>' + items.map((item) => '<li>' + escape(item) + '</li>').join('') + '</ul>'

const remote = 'Connect a Streamable HTTP client to ' + MCP_ENDPOINT + ' to get the plan schema, validate a proposal or request a private review link. The service receives the proposed plan. Encrypted drafts expire after two hours. Anyone with the link can open it. The agent cannot read saved boards.'
const privacy = 'Optional usage counts are off by default. Change them in Usage data. Counts exclude board text, files and personal identifiers. Registration and sign-in are planned for a later release.'
export function guideText(example, hosted = false) {
  return [
    '# Purrgress',
    '> ' + summary,
    storage,
    '## Plan a project',
    ...planning,
    ...(hosted ? ['## Remote MCP', remote, privacy] : []),
    format,
    '## Planning prompts',
    prompts.map(mdLink).join('\n'),
    '## Public resources',
    '- [Purrgress on GitHub](' + REPOSITORY_URL + ')',
    resources.map(mdLink).join('\n').replace('tour.html)', hosted ? 'tour)' : 'tour.html)'),
    '## JSON example',
    ...rules,
    '```json\n' + example.trim() + '\n```',
    '## On your own server',
    t.teamText,
    t.agentText,
    '## Roadmap',
    t.roadmapIntro,
    ...priorities.map(({ id, items }) => t[id] + ' — ' + items.map((key) => t[key][0]).join(', ')),
    '',
  ].join('\n\n')
}

export function publicGuide(tour, example, hosted = false) {
  const details = tour
    ? '<section id="features"><h2>' + t.tryIt + '</h2><p>' + escape(t.intro) + '</p>' +
      list(features) + '<p>Six themes — ' + escape(coats) + '. Tabby and Calico support light and dark mode.</p></section>'
    : '<p>Track work in a list, on a board or in a dependency graph. Check off subtasks, count progress with sliders and compare assignments with each person’s available time.</p>'
  const roadmap = tour
    ? '<section id="roadmap"><h2>' + t.roadmap + '</h2><p>' + escape(t.roadmapIntro) + '</p>' +
      priorities.map(({ id, items }) =>
        '<h3>' + escape(t[id]) + '</h3>' + list(items.map((key) => t[key].slice(0, 2).join(' — '))),
      ).join('') + '</section>'
    : ''
  return [
    '<main class="public-guide">',
    '<h1>Purrgress' + (tour ? ' · Product tour' : '') + '</h1>',
    '<p>' + summary + '</p>',
    '<p>' + storage + '</p>',
    tour ? '<a href="./index.html">Open Purrgress</a>' : link(resources[0]),
    tour ? '' : ' · <a href="' + REPOSITORY_URL + '" target="_blank" rel="noopener noreferrer">GitHub ↗</a>',
    ' · <a href="./llms.txt">Plain text overview</a>',
    '<noscript><p>Enable JavaScript to edit a board. You can read this guide and download files without it.</p></noscript>',
    details,
    '<section id="planning"><h2>Plan with an AI chat</h2>',
    list(planning),
    ...(hosted ? ['<h3>Remote MCP</h3><p>' + escape(remote) + '</p><p>' + escape(privacy) + '</p>'] : []),
    '<p>Planning instructions (.txt)</p>',
    '<nav aria-label="Planning instructions">' + prompts.map(link).join(' · ') + '</nav>',
    '<h3>Project Plan JSON</h3><p>' + format + '</p>',
    list(rules),
    '<p>' + resources.slice(1).map(link).join(' · ') + '</p>',
    '<details><summary>Example with two dependent tasks</summary><pre><code>' + escape(example.trim()) + '</code></pre></details>',
    '</section>',
    '<section id="hosting"><h2>' + t.host + '</h2>',
    '<p>' + escape(t.teamText) + '</p><p>' + escape(t.agentText) + '</p></section>',
    roadmap,
    '</main>',
  ].join('\n')
}
