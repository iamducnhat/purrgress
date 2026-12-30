# Purrgress on the web

## 29 December 2026 · Apache 2.0 and Rethink Sans VN 2.0

- Purrgress now uses the [Apache License, Version 2.0](LICENSE). Earlier releases keep their original terms. [Fonts and third-party libraries](THIRD_PARTY.md) keep their own licenses.
- Calico, Ginger, White Pearl and Russian Blue now use [Rethink Sans VN 2.0](https://github.com/iamducnhat/rethink-sans-vn/releases/tag/v2.000). The font has new Vietnamese accents, continuous weights from 400 to 800 and a matching italic. Tabby and Black Cat keep their existing typefaces.

## 28 December 2026 · From a task to a reviewed handoff

- Open **Progress tracking** on a task to change its counter or add a review. The editor keeps your work, explains the new percentage and lets you undo the change before saving. You can weight the steps and skip corrections if the first draft passes.
- Pin a proposed schedule in Gantt, compare another date and review affected dependencies. Recent activity can support a finish estimate without changing the deadline.
- A new photo book workflow in the [tour](https://www.purrgress.app/tour?lang=en&lesson=print#practice) and library combines formula fields with conditional steps. Authors can approve translations. People using an earlier version choose which updates to bring in.
- Shared boards can require proof with each task change. [Read-only reports](docs/REPORTS.md) separate assignments, updates and teammate confirmations. Full and masked reports are free. Newly created reports hide names and task titles until the owner chooses what to share.
- Contribution calendars now use square cells and the same gap in both directions. Short filter labels stay together. Signed-in users reach their settings from the account menu.
- The [terms](https://www.purrgress.app/terms), [privacy notice](https://www.purrgress.app/privacy), [security guide](https://www.purrgress.app/security) and [refund policy](https://www.purrgress.app/refunds) are available in English and Vietnamese.
- Report history counts one save per row. Select a day and a review status together, then expand an update to see every affected task and its reviewers.
- On Free, one project can have up to four people including its owner. The two other projects can each have two people, with four seats in all. Closing the group or shrinking it to two frees the larger slot.
- Pro and Team can keep ten active report links per project. If a payment notification is late, the pricing page can check the original checkout against the subscription.
- Operators using accounts should apply the five [Supabase migrations](supabase/migrations) for December 28 in order after preferences. See [hosted configuration](docs/REMOTE.md) for the optional reporting, support and billing services. The stand-alone build needs none of these services.

## 27 December 2026 · Personal settings and template authors

- **Account settings** syncs your language, theme and board defaults when you sign in. Local projects stay in the browser until you choose to move or copy them.
- **Project settings** brings together your own view, the shared plan and storage. You can give a project its own theme or layout and restore your defaults at any time. Teammates keep their own settings.
- Select a template author to see their public projects, workflows and bundles. Set your pen name and bio in **Author profile**. Private and link-only templates stay off your public page.
- For self-hosted accounts, apply the [preferences migration](supabase/migrations/20261227000600_preferences.sql) after 0.16.

## 27 December 2026 · Choose a view and set priorities

- Use **View → Eisenhower** to sort unfinished work by urgency and importance. Move tasks by dragging or using the arrows. Each move previews the priority and urgency before saving.
- Edit a priority with a slider or type a value from 0 to 100. Older projects open with their original priorities.
- **Board settings** controls the opening view, density, columns and shortcuts. **Ask AI for ideas** supports MCP and pasted suggestions. Review each change before applying it.
- **Sign in** and **Sign up** are separate. Returning users can request an email code without creating an account by mistake.
- For self-hosted accounts, apply the [priority migration](supabase/migrations/20261227000500_priority.sql). The optional metrics Worker uses [aggregate display counters](hosted/migrations/0005_display.sql).

## 27 December 2026 · Change where a project is saved

- Pick a save location when you create a board, or choose **Change storage** later. **Move** takes your progress and recent history with you. **Copy** leaves the original in place and starts a separate history.
- A shared board stays available to its members. If the project has other members, pending invitations or comments, you can keep a personal copy in this browser.
- Self-hosted accounts need the [project storage migration](supabase/migrations/20261227000400_storage.sql). GitHub Pages still saves projects locally.

## 27 December 2026 · Sorting, sign-in and local projects

- Sort the task list by name, status, priority, estimate, assignee or due date. Click the same heading again to reverse it and once more to restore the original order.
- **Today** opens only when it has tasks to show. Each task tells you which copy you’re opening if you also have an account. Workload rows, activity labels and the project calendar have more room around their controls.
- On [purrgress.app](https://www.purrgress.app/), use an email code to sign up or sign in. Passwords still work. You can add, rename and remove passkeys in **Account**.
- Choose where to save a new project. Signing in keeps existing projects in this browser. **Copy to account** creates independent copies of the boards you select, keeping the originals and their history on this device.

## 27 December 2026 · Tabby, White Pearl and the product tour

- Tabby uses a full-width board, a monochrome schedule and the system font in light and dark modes. White Pearl uses frosted controls around a quieter reading surface.
- The [tour](https://www.purrgress.app/tour?lang=en) starts with **Try a cat**. Follow a handoff, take your chosen theme into project setup or open the MCP instructions directly. Mobile widgets are on the roadmap.
- All six cats now have larger portraits in the theme picker. Tabby uses the same photo on the home page and in the tour. The board footer keeps the backup and usage controls together when they fit.
- Extend a project while editing a deadline. A new date takes effect only when you confirm the longer schedule.
- Reload the same tab to recover unfinished lines in Quick add. A broken dependency in a JSON import now names the affected task.
- Read individual slider counts in the list. History groups consecutive adjustments and keeps the original assignee on completed work. Shared boards use the [progress migration](supabase/migrations/20261227000300_progress.sql).

## 27 December 2026

- Start with a project name. Add tasks one at a time, paste a checklist or log finished work. Open a task to add one that depends on it.
- Click the progress ring in the sidebar to switch between the task list and overview. Pick a day to inspect changes, follow a handoff through the history or check who has time to take on another task. Each board keeps up to 120 recent changes outside the project file.
- Edit a task’s owner, deadline or estimate from the list. Use the pencils on the board to change the project, goals, people, schedule or milestones.
- The [roadmap](https://www.purrgress.app/tour?lang=en#roadmap) now separates plans for mobile apps, handoffs and integrations from features you can try today.
- Preview a day with the mouse or arrow keys. History lines stay with their tasks when you save an edit, even when a new entry pushes the original row past the first eight.
- The import preview keeps the Add task button readable in every theme. Long names and time estimates share the space on small screens.
- Share a board by link or QR code. Pick a permission level, preview the invitation and accept once within 48 hours. You can still address an invite to one account.
- Exchange personal QR codes to connect. Accept requests, board roles and invitations from the bell, including on the product tour. The account panel keeps your profile, contacts and plan usage together.
- Tabby now uses quieter surfaces and a compact navigation bar. Gantt charts keep the date axis and dependency arrows aligned when the sidebar or viewport changes size.

## 26 December 2026

- Build a project from the [Template Hub](https://www.purrgress.app/templates?lang=en). Share a copy by link, publish it or keep it on one device. Rate a template after you use it.
- Turn task instructions into steps with checkboxes and sliders. Combine workflows, connect their branches and reuse named sets of values.
- See task dates and dependencies on a Gantt chart. Compare the dates in two briefs or try another assignment before committing it.
- Work with an AI client on a scoped set of tasks. Review proposed changes on the original board.
- Project Plan 1.2 adds task start dates and workflows. Projects using 1.0 and 1.1 still open.

# Purrgress 1.0.0

A plan can start on a blank page, in an AI chat or in a JSON file. Once the board is open, try the photo book. One last task is waiting for you.

[Take the product tour](https://www.purrgress.app/tour?lang=en) · [Try the last task](https://www.purrgress.app/?lang=en&theme=calico-cat&mode=dark&show=finish#demo) · [Open a mixed task](https://www.purrgress.app/?lang=en&theme=tabby-cat&show=progress#demo)

## Included

- A browser edition that saves locally. Choose English, Vietnamese, Japanese, Korean, Simplified Chinese, French, Spanish or Portuguese for the interface, sample boards and planning prompts. Each project keeps its own language.
- A four-step project setup, editable drafts, prompts for your own AI assistant and JSON import by file, drag and drop or paste. Validation catches dependency cycles and flags changes to an agreed brief.
- A list, board and dependency graph. Track work with checkboxes, stepped sliders or groups of both. See what each finished task unlocks.
- Six cat themes. Tabby and Calico support light, dark and system appearance. Finish a project to see the cat smile.
- A self-hosted Next.js option for local MCP proposals, on-device planning on supported Macs and shared boards with Supabase. Owners can invite people, link roles and review activity in the inbox.

## Downloads

Choose `purrgress-1.0.0-web.zip` to serve the browser app or `purrgress-1.0.0-source.zip` to build it yourself. Use `SHA256SUMS` to check the two files. Follow the [hosting guide](./docs/HOSTING.md) for either path.

Back up each project with **Export JSON** before clearing site data or changing addresses. Plans in Project Plan 1.0 still open. Tasks with subtasks use 1.1. JSON files include progress and names, so keep them private.

Found a problem? [Open an issue](https://github.com/iamducnhat/purrgress/issues/new/choose) with a small example you can share. Send [security reports](./SECURITY.md) privately.
