import { LANGUAGE_NAMES, LANGUAGES } from '../lib/languages.ts'
import { PUBLIC_SITE, REPOSITORY_URL, MCP_ENDPOINT } from '../lib/public-links.ts'
import { THEMES } from '../lib/themes.ts'
import { copy, priorities } from '../web/tour/data.ts'

import { toolLinks } from './tool-pages.mjs'
import { guideLinks, imageLinks, screenshots } from './guide-pages.mjs'
import { picks, catalogue } from './field-guide.mjs'

// This document is useful on its own if a link reader or browser cannot run
// the editor. Its only inputs are public examples and the product tour.
const escape = (text) =>
  text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const t = copy.en
const releaseExample = 'In the release checklist example, set the number of devices to test. Publishing waits for both testing and the announcement.'
const entry = ([name, text]) => name + ' — ' + text
const features = [t.list, t.graph, t.mixed, t.checkpoint, t.finishText]
const assignments = [t.historyText,t.overview, t.load, entry(t.capacity),t.io,t.batch]
const changes = [
  t.details,
  'Eisenhower matrix. ' + t.eisenhower,
  'Try a date in Gantt. Pin it and change the deadline. The comparison keeps your choice about moving dependent tasks and shows both schedules, the total number of tasks moved and the milestones at risk. Nothing moves until you save.',
  'Start with one task. A title like “Film 6 scenes” can become a six-step slider. Add review and delivery later. Your counts stay in place.',
  entry(t.sources),
  entry(t.replan),
]
const everyday = [t.today, t.undo, t.templates, t.calendar, t.repeat].map(
  ([name, tip]) => name + ' — ' + tip,
)
const coats = THEMES.map((cat) => cat.name).join(', ')
const planning = (hosted) => [
  t.quick,
  'Choose Create project to open your board. Press Enter to add a task or paste one task per line. Start a line with [x] to mark it done. Choose Add details for an owner, a deadline or a dependency.',
  'Use View to switch between a list, Eisenhower, Gantt, dependencies, and inputs and outputs. Open Project settings to change your view of one board. Ask AI for ideas lets you preview a suggestion before applying it.',
  ...(hosted
    ? [
        'Your language, theme and default board layout sync across devices. You can override the theme and layout for one project. Local projects and their overrides stay in this browser until you move them.',
        'In shared projects the owner can require proof for task updates. A different teammate checks the work. Share a read-only snapshot, review the visible fields and revoke access when needed. Never paste a private report link into a public prompt.',
        'Template owners can review contributed translations. People who used a template choose which updates to accept.',
        'Choose a template author to see their other public templates. Set a pen name and bio under Account settings. Look under My templates for your private work.',
      ]
    : ['This edition stores board settings and projects in this browser.']),
  t.overview,
  t.details,
  t.load,
  'For a team or a custom schedule, choose Plan dates and assign people. ' + t.brief,
  'To plan with an AI chat, give it the instructions below and your project brief. If it cannot open links, attach the text file or paste its contents.',
  'If the reply is a Markdown checklist, paste it into “Use an AI plan or JSON file” and choose “Create from list”. Checked tasks stay done. You can also drop a .md or .txt file.',
  'For a detailed plan, ask for one UTF-8 JSON object. Import JSON by choosing “Use an AI plan or JSON file”. Drop the file or paste the reply, then check dates, people and dependencies before creating the project.',
  'If a plan fails validation, copy the repair instructions back into the chat and review the revised plan.',
]
const displayGuide =
  'For board settings, call get_display_options, then suggest_display_settings with only the requested display changes. Include the full reviewUrl with its #display= fragment or return settingsJSON. A user reviews the changes and chooses Apply. These tools cannot read the board or change preferences on their own.'
const storage =
  'Local projects stay in this browser profile. Export JSON to keep a backup. Sharing the app link does not share your board. A project export can include names, dates and private notes.'
const format =
  'Use schemaVersion "1.0" for ordinary tasks or "1.1" for a plan with subtasks or recurring work. Use "1.2" for optional task startDate and a workflow. Use "1.4" for weights, estimated minutes on subtasks or a choice that controls later steps. Use "1.3" for exact priority (an integer from 0 to 100) or urgency (urgent or later). P0, P1 and P2 still work and count as 85, 50 and 15. The Eisenhower view treats 50 or more as important. Omit urgency to count only overdue tasks and tasks due today or tomorrow as urgent. A task can mix checkboxes and stepped sliders. Give separate tasks to work with different assignees, deadlines or dependencies.'
const rules = [
  'Project dates use YYYY-MM-DD and an IANA time zone. Periods fit inside the project, in order, without overlap. The project needs a success criterion, a period and a goal.',
  'Use IDs in assigneeIds, dependsOn and taskIds. Dependencies point to earlier tasks or tasks in the same period and cannot form loops. New work starts at todo.',
  'For a repeating task set a dueDate and repeat to "daily" or "weekly". Include only the first occurrence. Completing it adds the next one until the project ends.',
  'In 1.4 a choice has two options, steps 2 and a value of 0 (unanswered), 1 or 2. A conditional node has when.step pointing to a decision node and when.answer equal to 1 or 2. The decision must come first. Put no progress on a skipped or blocked node. Never invent a review, evidence or confirmation.',
  'A template can derive a number from other numeric fields, for example pages * languages. An optional layout is a suggestion for the reader. Template authors cannot change account settings.',
  'Workflow nodes reference those same controls with partIds. In each chain, follow the node order. Use node dependsOn for joins. Every referenced control belongs to exactly one node. Template variables such as {{client}} can change text. A number variable can also set a slider target.',
  'Each subtask has an id, title, kind, steps and value. A check has one step. A slider has 2 to 10000 steps and can have a unit. Use integer values from 0 to steps. A group label is optional.',
]
export const summary =
  'Purrgress is a free project tracker. Paste a checklist, count work in real units and see who has to wait if a deadline moves. Start without an account.'
const resources = [
  ['Product tour', '#features'],
  ['Project Plan 1.0 schema', 'project-plan.v1.schema.json'],
  ['Project Plan 1.1 schema', 'project-plan.v1.1.schema.json'],
  ['Photo book with subtasks', 'tracking.json'],
  ['Project Plan 1.3 schema · priority and urgency', 'project-plan.v1.3.schema.json'],
  ['Project Plan 1.2 schema', 'project-plan.v1.2.schema.json'],
  ['Workflow example', 'workflow.json'],
  ['Project Plan 1.4 schema · weights and decisions', 'project-plan.v1.4.schema.json'],
  ['Conditional review with time estimates', 'decisions.json'],
  ['Template formulas and optional layouts', 'template.v1.1.schema.json'],
  ['Template schema', 'template.v1.schema.json'],
  ['Proposed edits schema', 'changes.v1.schema.json'],
  ['Purrgress license (Apache 2.0)', 'LICENSE.txt'],
]
const prompts = LANGUAGES.map((lang) => [LANGUAGE_NAMES[lang], 'plan.' + lang + '.txt'])
const link = ([label, file]) => '<a href="./' + file + '">' + escape(label) + '</a>'
const mdLink = ([label, file]) => '- [' + label + '](' + PUBLIC_SITE + file + ')'
const list = (items) =>
  '<ul>' + items.map((item) => '<li>' + escape(item) + '</li>').join('') + '</ul>'

const listLinks = (items) =>
  '<ol>' + items.map(([name, url], index) =>
    '<li><a href="' + escape('./' + new URL(url).search + new URL(url).hash) + '">' + (index + 1) + '. ' + escape(name) + '</a></li>'
  ).join('') + '</ol>'

const remote =
  'Connect a Streamable HTTP client to ' +
  MCP_ENDPOINT +
  ' to get the plan schema, validate a proposal or request a private review link. The service receives the proposed plan. Encrypted drafts expire after two hours. Anyone with the link can open it. The agent can only inspect data you share. A snapshot can include dates, assignments and IDs beyond the chosen tasks. Check it before sharing. In AI & tools select tasks to prepare a snapshot. Use inspect_board, simulate_assignment, compare_deadlines, get_change_schema and propose_changes. For templates use list_templates, get_template, get_template_schema, propose_template and instantiate_template. Review any changes on the original board. Workspaces and accounts are never accessible through MCP.'
const privacy =
  'Optional usage counts are off by default. Change them in Usage data. Counts exclude board text, files and personal identifiers. On purrgress.app you can sign in with an email code, password or registered passkey. Signing in leaves local projects in the browser. Open Project settings → Project data → Change storage to move a personal board between this browser and your account with its progress and recent history. Copy keeps the original and creates a separate board with the current progress. History stays on the original. Shared boards, open invitations and comments stay in the account. Choose which projects, templates or task snapshots you share. Check descriptions and template defaults before publishing.'
export function guideText(example, hosted = false) {
  return [
    '# Purrgress',
    '> ' + summary,
    storage,
    '## Five things to try first (editor’s picks on purrgress.app)',
    picks.map(([name, url], i) => (i + 1) + '. [' + name + '](' + url + ')').join('\n'),
    hosted ? 'Choose a browser project for local storage or sign in for shared boards.' : 'This standalone build keeps your boards in this browser. The five walkthroughs above open on purrgress.app.',
    '## Guides in English and Vietnamese',
    guideLinks,
    '## Free tools and project templates',
    toolLinks,
    '## Purrgress screenshots',
    imageLinks,
    '## ' + t.everyday,
    ...everyday.map((item) => '- ' + item),
    '## Plan a project',
    ...planning(hosted),
    ...(hosted ? ['## Remote MCP', remote, displayGuide, '## Storage and privacy', privacy] : []),
    '## Project Plan JSON',
    format,
    '## Feature guide',
    ...catalogue(hosted).map(([title, rows]) => '### ' + title + '\n\n' + rows.map(row => '- ' + row).join('\n')),
    '## Planning prompts',
    prompts.map(mdLink).join('\n'),
    '## Public resources',
    '- [The marketing department](./humans.txt)',
    '- [Count work and add a review](./?lang=en&lesson=captions#practice)',
    '- [Try a date change](./?lang=en&lesson=dates&shift=08#practice)',
    'On a board, open Find an action or press Ctrl K or Command K. Try “count pages”, “move dates” or a task name. A workflow decision does not verify a teammate’s work.',

    '- [Pricing and availability]('+(hosted ? 'pricing' : 'pricing.html')+')',
    ...(hosted?['- [Report and proof walkthrough](./?lang=en&lesson=proof#practice)\n- [Try a conditional review](./?lang=en&lesson=print#practice)\n- [Terms](terms) · [Privacy](privacy) · [Security](security) · [Refunds](refunds) · [Contact support](help)']:[]),
    '- [Purrgress on GitHub](' + REPOSITORY_URL + ')',
    resources.map(mdLink).join('\n'),
    '## JSON example',
    ...rules,
    '```json\n' + example.trim() + '\n```',
    '## ' + t.host,
    'Team features below require a configured account service. The on-device planner requires a separate local installation.',
    t.hostedTeam,
    t.accounts[1],
    t.comments[1],
    t.teamText,
    t.rolePair,
    t.contactText,
    t.agentText,
    '## ' + t.roadmap,
    t.roadmapIntro,
    ...priorities.map(
      ({ id, items }) =>
        '### ' +
        t[id] +
        '\n\n' +
        items.map((key) => '- ' + t[key][0] + ' — ' + t[key][1]).join('\n'),
    ),
    '',
  ].join('\n\n')
}

export function publicGuide(tour, example, hosted = false) {
  const details = '<section id="features"><h2>' +
      t.tryIt +
      '</h2><p>' +
      escape(t.intro) +
      '</p>' +
      list(features) +
      '<h3>' + escape(t.who) + '</h3>' + list(assignments) +
      '<h3>' + escape(t.changes) + '</h3>' + list(changes) +
      '<h3>' + escape(t.start) + '</h3>' + list([t.quick, t.hub, releaseExample, t.brief]) +
      '<h3>' +
      escape(t.everyday) +
      '</h3>' +
      list(everyday) +
      '<p>Six themes — ' +
      escape(coats) +
      '. Tabby and Calico support light and dark mode.</p></section>'
  const roadmap = '<section id="roadmap"><h2>' +
      t.roadmap +
      '</h2><p>' +
      escape(t.roadmapIntro) +
      '</p>' +
      priorities
        .map(
          ({ id, items }) =>
            '<h3>' +
            escape(t[id]) +
            '</h3>' +
            list(items.map((key) => t[key].slice(0, 2).join(' — '))),
        )
        .join('') +
      '</section>'
  return [
    '<main class="public-guide">',
    '<h1>Purrgress' + (tour ? ' · Product tour' : '') + '</h1>',
    '<p>' + summary + '</p>',
    '<p>' + storage + '</p>',
    '<p><a href="' +
      (hosted ? './templates' : './#templates') +
      '">Template Hub</a> · ' +
      escape(t.hub) +
      '</p>',
    tour ? '<a href="./index.html">Open Purrgress</a>' : '<a href="./#features">Explore Purrgress</a>',
    ' · <a href="./' + (hosted ? 'pricing' : 'pricing.html') + '">Pricing</a>',
    tour
      ? ''
      : ' · <a href="' +
        REPOSITORY_URL +
        '" target="_blank" rel="noopener noreferrer">GitHub ↗</a>',
    ' · <a href="./guides' + (hosted ? '' : '.html') + '">Guides</a>',
    ' · <a lang="vi" href="./vi/guides' + (hosted ? '' : '.html') + '">Hướng dẫn</a>',
    ' · <a href="./tools' + (hosted ? '' : '.html') + '">Free tools</a>',
    ' · <a lang="vi" href="./vi/tools' + (hosted ? '' : '.html') + '">Công cụ miễn phí</a>',
    ' · <a href="./llms.txt">Plain text overview</a>',
    hosted ? '<nav aria-label="Policies and help"><p>' + [
      ['help','Help','Trợ giúp'],['privacy','Privacy','Quyền riêng tư'],['security','Security','Bảo mật'],
      ['terms','Terms','Điều khoản'],['refunds','Refunds','Hoàn tiền'],
    ].map(([path,en,vi])=>'<a href="./'+path+'">'+en+'</a> · <a lang="vi" href="./'+path+'-vi">'+vi+'</a>').join(' · ') +
    '</p></nav>' : '',
    '<section id="screens"><h2>Purrgress screenshots</h2><p>The Hanoi After 10 PM sample project in the browser.</p><ul>' +
      screenshots.map(item => '<li><a href="./' + item.name + '">' + escape(item.en[0]) + '</a> · ' + escape(item.en[1]) + '</li>').join('') +
      '</ul></section>',
    '<noscript><p>Enable JavaScript to edit a board. You can read this guide and download files without it.</p></noscript>',
    '<section id="first-five"><h2>Five things to try first</h2><p>Our picks from the sample board and practice exercises.</p>' +
      listLinks(picks) + '</section>',
    details,
    '<section id="field-guide"><h2>Feature guide</h2>' +
      catalogue(hosted).map(([title, rows]) =>
        '<details><summary>' + escape(title) + '</summary>' + list(rows) + '</details>'
      ).join('') + '</section>',
    '<section id="planning"><h2>Start a project</h2>',
    list(planning(hosted)),
    ...(hosted
      ? [
          '<h3>Remote MCP</h3><p>' +
            escape(remote) +
            '</p><p>' +
            escape(displayGuide) +
            '</p><h3>Storage and privacy</h3><p>' +
            escape(privacy) +
            '</p>',
        ]
      : []),
    '<p>Planning instructions (.txt)</p>',
    '<nav aria-label="Planning instructions">' + prompts.map(link).join(' · ') + '</nav>',
    '<h3>Project Plan JSON</h3><p>' + format + '</p>',
    list(rules),
    '<p>' + resources.slice(1).map(link).join(' · ') + '</p>',
    '<details><summary>Example with two dependent tasks</summary><pre><code>' +
      escape(example.trim()) +
      '</code></pre></details>',
    '</section>',
    '<section id="hosting"><h2>' + t.host + '</h2><p>Team features require an account service. On-device planning requires a separate local installation.</p>',
    '<p>' +
      escape(t.hostedTeam) +
      '</p><p>' +
      escape(t.accounts[1]) +
      '</p><p>' +
      escape(t.comments[1]) +
      '</p>',
    '<p>' +
      [t.teamText, t.rolePair, t.contactText, t.agentText].map(escape).join('</p><p>') +
      '</p></section>',
    '<section id="plans"><h2>Plans</h2><p>Projects saved in this browser are free. Account plans include Free, Pro ($4 USD a month) and Team ($10 USD a month). See pricing for availability and limits.</p></section>',
    roadmap,
    '<footer><a href="./humans.txt">The marketing department</a></footer>',
    '</main>',
  ].join('\n')
}
