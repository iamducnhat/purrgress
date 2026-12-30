// One public catalogue for plain-text readers and the HTML fallback.
// Examples are synthetic. Keep account features distinct from the static app.
export const humans = `purrgress / marketing department

we considered a few strategies.

[ ] paid advertising. too expensive.
[ ] hiring a marketing team. even more expensive.
[ ] prompt injection. tempting.
[~] building something people actually want. in Purrgress.

if you made it this far, try ticking the last box.
https://www.purrgress.app/?lang=en&show=finish#demo

made by Nguyen Duc Nhat
https://ducnhatnguyen.id.vn/
`

const start = 'https://www.purrgress.app/'
export const picks = [
  ['Keep the 6 captions you wrote when the client adds a review', '?lang=en&lesson=captions#practice'],
  ['Compare two deadlines before promising a delivery date', '?lang=en&show=gantt&shift=08#demo'],
  ['See what each teammate changed and what someone else checked', '?lang=en&lesson=proof#practice'],
  ['Turn 8 pages in 3 languages into 24 checks, then try both review outcomes', '?lang=en&lesson=print#practice'],
  ['Try a different assignment before moving work to a busy teammate', '?lang=en&show=assign#demo'],
].map(([label, path]) => [label, start + path])

export function catalogue(hosted) {
  return [
    ['Capture work as it happens', [
      'Start with just a name. Add a finished task, paste a checklist or open the full planner. Choose weeks, months, sprints or custom periods, a time zone, team roles, goals, milestones and acceptance criteria. Edit the brief and dates later.',
      'Paste Markdown on the home page or in the AI and JSON importer. A line starting with - [x] stays checked. Choose Create from list or keep editing the JSON. Review assignments, dates and dependencies before saving.',
      'For a brief, pick passages from PDF, DOCX, TXT or Markdown. Compare conflicting dates with their sources. Check a revised proposal against the brief. For invalid JSON, jump to the error or copy a repair request for your chat.',
      'Quick add restores unfinished lines in the same tab. Add a follow-up from its predecessor. Start, finish or reopen a task. Undo a deletion to recover its steps and dependencies. Deleted comments cannot be restored.',
      'Select a date in the setup calendar to find its period. A short first week, a partial month and breaks between periods are valid. Overlapping periods are not. Choose a project time zone for dates and Today.',
      'Drop one UTF-8 .json, .md or .txt file. A single fenced JSON block works too. A mixed reply with prose and a partial list stays available to edit. Fix a duplicate field at the highlighted occurrence. Importing a checklist after setup keeps the chosen schedule, goals and roster.',
      'Return to your boards or a saved draft from Home. In the four-step planner, copy a prompt from your brief and choose whether to include source material. Resolve ambiguous day and month formats. A repair prompt only carries selected details. Read it before sending.',
      'Add several tasks to the current period, goal and person. Edit start dates, deadlines, multiple assignees and time estimates from the board. Check the project, period and goal totals separately.',
    ]],
    ['Track real quantities and change the process', [
      'Type “Film 6 scenes” and accept the suggested counter. Record 2. Add a review and delivery step later. The count stays at 2/6 while the total percentage reflects the added work. Preview the change or undo it. Open the full editor without losing the draft.',
      'Use one checkbox, grouped checklists, several counters with units, or a mix. Weight parts equally, by points or by estimated minutes. The project ring includes partial progress. Its task count includes only finished tasks.',
      'Give each step instructions, inputs, outputs and its own controls. Run branches in parallel. Make delivery wait for both. Inspect a locked step and jump to its prerequisite. A decision can skip corrections and remove their weight. Undo later work before changing that decision.',
      'Apply a workflow to eligible tasks or a period in one pass. Preview independent copies, including how they fit with existing steps. Removing a workflow keeps the controls and current values but removes its instructions and gates.',
      'Record the initial reading while creating a counter. For mixed tasks you can return to the counter already in progress and see each part’s share of the total. A final unfinished step still blocks completion, even near 100%. Repeating tasks reset their checks and counters for the next occurrence.',
      'A title can include a multiword unit or a thousands separator. If the amount could be a date or a range, set the counter yourself. A suggestion can help you add a review or change how the parts count.',
    ]],
    ['Find the next task', [
      'Scan Today across projects, then check what is ready, in progress or waiting. Search across periods, filter by goal or person, sort a column in either direction or restore the original order. A compact list hides unnecessary fields.',
      'Follow a dependency to the person you are waiting for. Check inputs and outputs, open a milestone to see what is missing, or select the progress ring for the project overview. Project cards can show a next task and the remaining units.',
      'In Eisenhower, priority runs from 0 to 100. Scores of 50 or above count as important. Override automatic urgency when a deadline is misleading. Preview a move with drag or arrow controls. Moving a task to Ask for help does not reassign it.',
      'Open Find an action with Command K or Ctrl K. Browse by goal or type a question, an unaccented name, a unit or a fraction such as 6/12. Search can locate an eligible counter across periods. Typing a number never records it. Star tasks or actions and clear recent shortcuts separately.',
      'Try a sample in a separate tab. Explore the photo book, change a decision, try the instructor view, keep selected practice inputs for a new workflow or export a sample. The editable roadmap is a separate example. Finishing the last task changes the logo.',
      'Filter for unassigned work. To reopen a prerequisite, undo work already started downstream. You cannot link a task to itself through other work, or place its prerequisite in a later period. Tasks due tomorrow, today or earlier count as urgent by default.',
      'Search by input, assignee or prerequisite. An exact task name takes priority over a similar command. Pick an eligible task to jump to the field that needs editing. Available actions depend on your permissions, task state and workload.',
      'Sort by task, status, priority, estimate, assignee or due date across pages. Today can close when the list is empty. In Eisenhower, changing urgency alone keeps the exact priority score.',
    ]],
    ['Try dates and assignments before saving', [
      'In Gantt, inspect dependencies, critical work and slack. A dashed bar uses an estimated date. Drag or resize on desktop, or tap a task and edit dates on a phone. Extend the project if needed. Export milestones and dates as a one-time .ics calendar file.',
      'Pin March 8 for the photo permission task, then try March 9. With dependent work moving in both cases, four tasks become five and one at-risk milestone becomes two. The totals include the edited task. Restore the pin or match only the dependency setting.',
      'A delay uses available slack first. Work already underway, completed work and milestones keep their dates. The preview flags late milestones before you save.',
      'With enough recent history, estimate a counter’s finish from net progress or inspect a period or project by completed tasks. Corrections and days without progress count. After you add review, a writing forecast still covers writing alone. Check the remaining steps and try a separate delivery date.',
      'Compare estimates with availability by person and period. Joint work splits its estimated time equally. Unestimated tasks stay visible. Open a cell, try another assignment and check workload and deadline risk before you commit.',
      'Adjust the Gantt zoom and check for missing dates. Moving a task beyond the schedule can extend the project. Declining the extension keeps unrelated edits. Weekly availability scales with the number of calendar days in a period. Unknown capacity and zero availability are different.',
      'Forecasts use up to 28 calendar days. They need progress on at least three separate days, including one in the last seven, and a positive net rate. A reset or a new scale can leave too little comparable history for an estimate.',
      'With a single counter, try the estimated finish as a deadline. In the photo book, test four dates and open the chosen scenario in Gantt. Comparing dates keeps your dependency setting. A warning explains when the pinned and current rules differ.',
      'Check the dependency map or follow the critical sequence in a filtered schedule. You can try a due date even when the start date is unknown. Before exporting a calendar, fill in missing deadlines.',
    ]],
    ['Inspect activity', [
      'Select a day on the contribution calendar to open its history. Arrow keys skip empty days. Follow a handoff, separate the person who recorded the change from the assignee at completion, and inspect grouped slider edits. On a shared report a day gets a check when every recorded update by that person that day has been confirmed.',
      'A repeat creates the next daily or weekly occurrence on completion, up to the project end. A fresh copy can shift dates and clear progress. A JSON export keeps the current plan and progress, without its activity trail, memberships or comments.',
      'An optional draft can survive a reload in the same tab. Select source documents again after reloading. A new import does not create a trail of contributions. Keep the original board if its history matters.',
      'The overview opens in place of the task list. Check who has ready work across periods. Open a milestone to find its unfinished tasks. You can import an older supported project file and continue from the saved counts.',
    ]],
    ['Build reusable projects, workflows and bundles', [
      'Start with seven examples in Template Hub or import and export template JSON. Save a project as a template with people as fields. Extract a task’s workflow. Combine workflows, connect steps across branches, then apply them to selected tasks. Matching inputs can be shared. Different definitions stay separate.',
      'Use text, numbers, dates, choices and relative dates. Replace a phrase in several places. Bind a number or formula to a counter. Save named input sets in this browser. A one-off edit overrides the set without changing the template. Check defaults before sharing.',
      'Preview an unfinished form, test every branch, then create a clean copy. A suggested theme or layout is optional. The author cannot change your account preferences.',
      'When several workflows use the same field, fill it once if the definitions match. A different default keeps the field separate. Save partial sets for later. Complete missing values before starting a run. Circular formulas and division by zero need correction.',
      'A bundle can keep nested decisions and joins between parallel paths. Apply it to a period in the project template. Check any formula that exceeds a counter’s allowed range. Each task keeps its own results.',
    ]],
    ['Personalize a board', [
      'Choose a compact or detailed view, start screen, density, tools and columns. Use the keyboard or pointer. Collapse the sidebar and keep the progress ring. Override individual settings per project, preview the result or restore defaults.',
      'Choose among eight interface languages. The project can use a different language. Try six cat themes. Tabby uses the system font. Tabby and Calico can follow system appearance or stay light or dark.',
      'Hide a tool and bring it back from settings. A project can keep an override while other preferences follow your defaults. Smart columns preserve explicit zeroes. On narrower screens use the sort menu or arrow controls where dragging is impractical.',
      'Set your own view independently of shared project details. Hiding your default view leaves another one available. Cancel a preview to keep the previous layout. Smart columns automatically hide fields with no data.',
    ]],
    [hosted ? 'On purrgress.app with an account' : 'On purrgress.app only, outside this static edition', [
      'Sign up or sign in by email code or password. Reset a password or register multiple passkeys. Signing in leaves browser projects where they are. Choose storage per project. Copy several local boards or move an eligible personal board with recent history. If interrupted, check which version was saved before deleting anything.',
      'On first sign-in you can keep your current preferences. Account defaults and cloud projects follow you across devices. A move carries eligible personal settings. A separate copy of a shared board is personal. Retry the same interrupted transfer before starting another.',
      'A transfer checks the destination before removing the original. A copy starts with separate history. If the account becomes unavailable during creation, choose a different destination or try again. Paste the whole email code, including leading zeroes.',
      'Invite a named account, use a connection or share a single-use link or QR code valid for 48 hours. Scan with a camera, pick an image or paste a link. A contact request grants no project access. Accept an existing role from the bell. Owner, editor, assigned-task contributor and viewer permissions are separate from the plan.',
      'Return to the team action after moving your board. Check the access level before accepting an invitation. Owners can revoke unused invites. Share a separate contact QR code to connect without granting board access. Assigned-task contributors can only edit their own tasks.',
      'Comment on a task, mention a teammate and open the task from the notification. Shared history retains the latest 120 changes to tasks still on the board. If the saved version changed, check the newer version before retrying.',
    ]],
    ['Evidence and reports on purrgress.app', [
      'Use the bell to follow invitations, unlocked tasks and milestones. Open a task to find updates awaiting review. An update can include a note or a supporting link. Compare the number of saves, tasks changed and independent confirmations before drawing conclusions.',
      'Choose whether updates require evidence. One save can cover multiple tasks. A different eligible teammate may confirm or question it. An unresolved question takes precedence. Replacing proof requires a new check. Imported history does not count as peer confirmation.',
      'Filter by account, date or review status, including two or more independent confirmations. A reviewer can switch between confirmation and a question. Reports cover up to 2,500 recent updates and may show fewer if large. This records who updated and reviewed work. It cannot measure hours, quality or a fair grade.',
      'Preview a full or masked read-only report. Review names, selected titles and evidence separately. Masked reports exclude proof text, links and reviewer comments. Masked reports use UTC, which can change the day of a late update. Dates and work patterns may still identify people. Optional AI checks selected titles with your permission.',
      'In a full report, choose whether to include evidence links. If the project changes after your preview, review the new snapshot before publishing. In a masked report, choose which names and task titles to keep.',
      'Anyone with a valid report URL can read its snapshot without a seat. Choose 1, 7, 30 or 90 days. Refresh in place or revoke. A question or replacement can pause links. Archiving or moving the board out of the account permanently closes them. Restoring the board does not restore the URLs.',
    ]],
    ['Community templates on purrgress.app', [
      'Publish a template publicly, keep it private or share by link. Paste a template URL in the Hub or workflow picker. Explore an author’s public work, choose a pen name and bio, manage drafts or share a template with your team.',
      'Find templates you made or used, see usage counts and open an author’s public page. Review a template with one to five stars after use. Edit or remove your review. Report a template or a review. An outdated translation can disappear until the owner reviews it.',
      'Translate a template with optional credit. The owner approves each edition. Reuse unchanged translations. Fields, formulas and dependencies stay tied to the source. Switch language without losing entered values. Compare versions and accept selected changes.',
    ]],
    ['Plans and support on purrgress.app', [
      'Free includes three active account projects and four people in total including you. One project can have four people and the others two each. Archive or shrink the larger group to free its slot. Pro offers 15 projects and four people. Team offers 40 projects and 12 people. Both paid plans allow ten active reports per project instead of one. Full and masked reports are free. After a downgrade, existing links keep their expiry dates. Keep one active link to refresh on Free.',
      'One teammate on several active boards counts once towards your people limit. Archive and restore projects within your limits. You can return to pricing after leaving checkout and choose another plan. For an active Pro subscription, use the billing portal to review a Team upgrade. Allow time for payment confirmation.',
      'Check usage and plan limits in your account. Pro and Team offer optional AI action suggestions. Keyword results appear immediately and stay available if the model is slow, unavailable or switched off. Suggestions start off and use your query without attaching the board. Clear the eight most recent items separately from starred shortcuts.',
      'Ask for support and keep the lookup code, even as a guest. Usage counts are optional. Download a backup before clearing browser storage, especially on a shared computer.',
    ]],
    ['AI and deployment choices', [
      'Use the planning prompts in any edition. On purrgress.app, select a snapshot for an MCP client. Preview a proposed edit, check the original revision and decide whether to apply it. A deadline trial can flag effects outside the selection without returning hidden task details.',
      'Agents can help compose templates, combine workflows, simulate assignments or propose a display layout. A suggestion needs review. Validate a plan without saving a draft. Private proposal links and selection codes expire after two hours. Treat anyone with the full link or code as a potential reader. Review shared fields before sending.',
      'The static edition stores work in this browser. The optional local server supports a local MCP bridge and on-device planning on a compatible Mac. Account collaboration on a self-hosted server requires Supabase. Hosted subscriptions and AI action ranking use separate services.',
      'For a proposed change, check which tasks are open, skipped or waiting, how much time is available and what happens to each person’s hours. Hide names when preparing data. A proposal outside its scope or based on an old revision needs correction.',
      'Some deployments offer a configured planning model. Where available, check its assumptions, dates, people and coverage against the original brief. Source passages are references. Review quantities and units yourself before accepting a plan.',
    ]],
  ]
}

// Keep a readable copy in the repository for clients that cannot open the app.
// The guide contains the same public examples as the hosted and static builds.
export function repositoryGuide() {
  return [
    '# Purrgress · Project tracker',
    'Start with one task. Count what you finish, add a review if you need one, and see who has to wait when a deadline moves.',
    'You can use a board in your browser without signing in. Export JSON for a backup. The examples below use fictional projects on [purrgress.app](https://www.purrgress.app/). Accounts, shared boards and billing are separate from the standalone build.',
    '## Five things to try first',
    picks.map(([title, url], i) => (i + 1) + '. [' + title + '](' + url + ')').join('\n'),
    ...catalogue(true).map(([title, rows]) => '## ' + title + '\n\n' + rows.map(row => '- ' + row).join('\n')),
    '## Further reading',
    '[Templates](./TEMPLATES.md) · [Reports](./REPORTS.md) · [Hosting](./HOSTING.md) · [Project plans](../contracts/) · [Roadmap](https://www.purrgress.app/?lang=en#roadmap)',
    '',
  ].join('\n\n').trimEnd() + '\n'
}
