# 28 December 2026 · Workflow and project review

## Chrome, local services and invented projects

- A quiz started with 3 of 10 questions written. Adding review kept the 3 answers and changed the total from 30% to 8%. Undo restored the original counter. Switching from the counter to the full editor kept an unsaved change to 12 steps. Canceling that edit left 3/10 on the board.
- The task inspector, counter, review preview and undo result were checked in eight languages at 320, 375, 520, 760 and 1,140 CSS pixels. The label for an optional step shows the answer that triggers it.
- Approving the quiz skipped corrections. Asking for changes blocked handoff until the correction was checked. After delivery, the decision stayed locked until the later steps were reopened. Going back to a single counter required confirmation and kept the saved 3/10 after a reload.
- The print lesson carried 8 pages and 3 languages into a new project. Its first slider began at 0/24. Asking for corrections unlocked the revision step. First-pass approval skipped it.
- Changing a task date on the photo book moved four dependent tasks in the preview. Restoring the pinned dates brought back the earlier schedule. A new board showed no finish forecast.
- The tour exercises were checked in all eight interface languages at five widths between 320 and 1,472 CSS pixels. The home navigation was checked at 20 widths in each language, including 320 and 390 pixels.
- A signed-in owner and a second account used the same local PostgreSQL and authentication stack. The owner enabled proof. A teammate reviewed the update. Replacing its proof suspended old links. Refreshing a report kept its URL. Revoking one report left the other available. Test entitlements and the screening service in this run were simulated.
- A contributor submitted an English translation of a Vietnamese template. Its owner approved it. A visitor could read the credit and both editions. A project created from the English edition kept its language and progress after reload.
- The five report totals fit in 3,328 layout checks across 26 widths, eight languages, eight theme and appearance combinations, and two layouts. The narrowest preview was 215 CSS pixels wide. The largest test count was 2,500.
- The classroom exercise covers all nine pairs of teammate responses in every language. Both report versions agree on the number of confirmed and disputed updates. The masked data leaves out names, titles, proof text and reviewers’ questions.
- The report layout ran in 1,152 combinations of language, theme and available width (215 to 1,892 CSS pixels). In 53 expanded examples, the graph stayed to the left of the receipt text. The second and third tasks opened from the same save. Back restored focus to the chosen task. The status filter worked before and after selecting a day. Resetting both returned five updates.
- Calendar measurements checked square cells and equal horizontal and vertical gaps, including 320 and 1,920 pixels. The shared report calendar and project calendar use the same grid.

The payment panel was tested with simulated pending, unavailable, resumable and settled orders. The Worker tests also cover a lost webhook, an unrelated order, missing read permission and a refund. With an isolated account and sample tasks on the hosted service, we published a full report, refreshed it to include proof, and revoked it. A fresh reader received HTTP 410. No live payments were processed.

These checks cover browser behavior and authorization rules. They do not measure how quickly a new user can learn the product. No classroom records were used.

# Account settings, personal project views and authors

## Local checks on 27 December 2026

- Two Chrome sessions on different local origins signed in to the same disposable account. The second picked up the language, Calico theme and full layout. A shared project kept its own Tabby theme and simple layout across sessions. Resetting that view left the three tasks intact.
- A project with two tasks went from the browser to the account and back. The Ginger theme and both tasks survived a reload. A sample-board change disappeared on reload.
- The author saved four templates. A signed-out visitor saw only the two public ones. A private template and a link-only template stayed out of the author page. A second session could not overwrite a newer pen name. The same public link showed the new name.
- Changing the account theme to Black Cat carried it over to the tour. Trying White Pearl there left the account default intact. Signing out on the other device restored that browser’s Tabby theme and English labels.
- An MCP proposal pasted into a project changed only that project after review. Opening the same suggestion by link showed the account defaults and allowed cancellation. Automated tests compared 20,736 combinations of account, project and preview choices across two optional views.
- The project settings panel fit all six themes at 320 CSS pixels. At 390 pixels the author page, board settings and project settings fit without horizontal scrolling.

# Choosing a view, signing in and setting priorities

## Local checks on 27 December 2026

- In Chrome, a guest created a class fair project from a name and four lines of text. Priorities 94, 72, 36 and 14 plus two urgency choices put one task in each quadrant. Changing urgency in the photo-book demo kept a precise score of 95. The editor rejected 101. A separate task stayed at 99 after a keyboard edit and reload.
- The test used a school scenario. No children took part. It checks the interface and the outcome of each action, not how quickly a first-time student would find it.
- Checked the list and matrix at 20 widths each, from 320 to 1,600 CSS pixels. The view control and search stayed above the first task in a single-period project. At 320 px, eight language and appearance combinations covered all six themes, the move dialog, view picker, board settings and AI form.
- A local mail sink, Supabase Auth, PostgREST and PostgreSQL exercised both email paths. Signing in with a new address did not enroll it. Sign-up, code verification, sign-out and sign-in left the local board available. After copying the board into the test account, its priority edit to 43 survived a reload. The browser copy still had 25.
- A display suggestion containing a storage change was refused. Canceling a preview left preferences alone. Applying, reloading and restoring worked. The older of two settings windows could not overwrite a change made in the other.
- In desktop Chrome, dropping a card quickly over a title or divider could miss the confirmation dialog. After the fix, all 12 directed moves between quadrants opened the right task and destination. Canceling left the board unchanged. A drop over the source cell, in the gutter or outside the matrix opened no dialog. Keep these cases in the manual checks, especially when changing the row markup or hover styles.
- Regression tests cover read-only access, non-drag controls, old plans, numeric sorting, all quadrant transitions, the due-date rule across calendar boundaries, template import, MCP suggestions and patch review.

# Changing where a project is saved

## Local checks on 27 December 2026

- In Chrome, the guest started a board with three tasks and signed in with a code from a local mail server. The name and all three tasks survived. Signing in left the browser selected.
- After one completion, moving to the test account opened a board at 1/3. After a second completion, moving back and reloading showed 2/3. **Project overview** showed both changes. The account had no remaining copy.
- Copying a board in both directions preserved its progress. A duplicate name received “(2)”. Editing that copy to 1/3 left the original at 2/3.
- The transfer dialog fit five viewport sizes from 320 to 1,350 px in each direction with all eight appearances. The create and transfer dialogs were also checked in eight languages. These were resized desktop Chrome windows and synthetic projects.
- Nine client tests exercise storage failures, concurrent edits, permission changes and retries. The isolated PostgreSQL suite passed 416 assertions. The Auth and REST suite moved a workflow with a recorded slider change and recovered the same receipt on retry.

# Tabby, White Pearl and the product tour

## Local checks on 27 December 2026

- The app passed 207 tests, the static site 9, the hosted worker 26 and the Python project format suite 17. Lint, type checking, the browser builds and the production Next.js build passed.
- PostgreSQL 17 passed 378 assertions. The Auth and REST suite used four disposable accounts. A second account saw two separate project revisions as one slider adjustment in history. Shared boards need the [progress migration](../../supabase/migrations/20261227000300_progress.sql).
- Chrome rendered the tour in eight languages and six themes at 25 widths from 320 to 1,440 px. All six photos and names fit. Switching themes kept the first exercise in place. The six 224 px menu images totalled 64,338 bytes in the local build.
- On a Vietnamese board, the backup and usage controls fit in a 40 px footer across all eight appearances at nine viewport sizes. Each button was 32 px tall. Check a long translation at 320 px too. The buttons should wrap onto two lines before they overlap.
- A second set of 912 checks covered the sample list at 19 widths from 655 to 1,810 px. The visible period names, column headings, statuses and short dates fit. A separate pass covered the overview, Gantt chart and paper task in English and Vietnamese at five widths across eight appearances. The detail sheet fit at 320 px once its opening transition finished.
- The measurements used desktop Chrome with resized viewports, sample data and local services. They do not establish usability on a physical phone, translation quality or whether new users will find the controls on their own.

## Replay the fixes

1. Start a board with just a name. Type three tasks, reload the same tab and add the restored lines. Reload again. There should be three tasks and no draft. Check **Discard draft** on a second batch.
2. Set a due date one week beyond the project. Decline the extension, check that the other edits survived and then accept it. Repeat in Gantt. The project and its last period should end on the new date. A deadline before the start should point to the date conflict.
3. Give one task a 12-step photo slider and a checkbox for sending the photos to print. Advance seven steps with the keyboard. Look for 7/12, five photos left on the project card, an unchecked print step and a single 0 → 7 entry in history. The task should still be open.
4. Complete a task assigned to An, then reassign it to Mai. Check Mai’s current count and An’s mark on the day of completion. Preview reassignment of an unestimated task and check that the missing estimate is explicit.
5. On the tour, check the permission task. Change the paper test, switch cats and open the list. The next instruction should match the checked state. Return with Back and confirm the choices survived. Follow the MCP link to its instructions. From the sample, start a project. The chosen cat should carry over. Reload to return to the saved preference, or choose **Save theme** first to keep the new one.
6. Change a dependency ID in the tracking example to a nonexistent ID. Select the import error to reach the affected line. The file should stay editable until you fix the reference.

For a first-time user session, give the person the photo book board and ask “What can the team do now, and what will become possible once Linh finishes?” Record what they open first and whether they can answer without a hint. This session has yet to run.

---

# Project overview and quick entry

## Checks on 27 December 2026

- The app passed 188 tests, the browser build passed 7 and the hosted worker passed 26. The Python suite passed 17. Lint, type checks, the production build and the project format checks passed.
- PostgreSQL 17 passed 372 assertions. The four-account Auth and REST run covered role limits and existing sessions. A new project or JSON import starts without an activity record. A saved change survives reopening the project. The portable project file excludes the activity log.
- In Chrome, a 576-task import with 36 members exposed 609 controls in its contribution grid at desktop width. One Tab entered the grid. Arrow keys navigated it, Ctrl+End reached the last populated date and Tab left it. At 320 px a long participant name and the time estimate used separate lines.
- The import preview kept both Add task and Create project readable before and during hover at 320 and 1366 px in all eight theme and appearance combinations. The confirmation message had a single divider at nine widths in each appearance.

## Replay the history regression

1. Open the [photo book overview](https://www.purrgress.app/?lang=en&show=overview#demo) in a narrow window. Check that the sidebar and board still share the page.
2. Open the permissions task from the first history row. Mark it done. The newest event should join the main line and every dot should still line up with a row.
3. Reopen that task from the new event. Start it again from the handoff near the bottom of the list. The original button should keep focus even when the newest entry pushes it down to ninth place.
4. Change the assignee to Nam. Choose **Handoffs** and check both transfers, An to Linh and Linh to Nam. Clear the filter, show more entries and resize the window. Each line should stay with its task.
5. Choose **Tasks**. The previous period, search and filters should still be in place.

These checks use sample data and desktop Chrome at different viewport sizes. They do not measure how quickly a first-time user discovers a control or how the app behaves on a physical phone.

---

# Accounts, connections and sharing

## Checks on 27 December 2026

- The app passed 168 tests, the static build passed 7 and the hosted worker passed 26. The Python suite passed 17. Lint, type checks and the production build passed.
- PostgreSQL 17 passed 351 assertions. The Auth and REST suite used four disposable accounts to check requests, invitations, role limits and a race for the same one-use code. One account joined with view-only access. The second claim failed.
- In Chrome, the top bar fit at 17 viewport widths from 320 to 1500 px across eight languages on the project list, tour, Hub and sample board, signed in and signed out. This checks geometry, not translation quality.
- A phone-width screenshot yielded a valid invitation on a second local account. Revoking the invitation invalidated it. The image picker also identified the account owner’s own QR. The camera was not exercised on a physical phone.
- The test account accepted a contributor role through the bell on the tour and opened that board. The Gantt axis, bars and links had matching widths across six screen sizes. Switching between daily and fit modes kept scrolling inside the chart.
- The README shows English sample data. The screenshots contain no active QR codes or links. Payments stayed in sandbox mode.

---

# Template Hub, workflows and scheduling

## Checks on 26 December 2026

- All 195 JavaScript and TypeScript tests passed across the app (162), hosted worker (26) and static build (7). Lint, type checks and the browser schema checks passed. The Python suite passed 17 tests.
- PostgreSQL 17 passed 303 assertions. Isolated upgrade tests covered each version from 0.3 through 0.10, plus a restart with a saved board. Two sandbox accounts published, opened and used a template, changed a four-star review to five and removed it.
- In Chrome, the Hub fit at 360 px in eight languages. The Vietnamese tour opened at 390 px. In the release example, writing the announcement did not unlock publishing while device testing was at 5/7. Finishing the tests and the remaining checks unlocked it.
- On the hosted app, a private test template was saved, checked from outside the account, then removed. The public MCP endpoint listed 13 tools, built a project template with three independent 19-page sliders and proposed three 12-page task workflows. No public test reviews were posted.
- The Gantt checks covered dragging, resizing, conflicting dates and undo. For a manual walkthrough, see [the workflow examples](../TEMPLATES.md) and [the board demo](https://www.purrgress.app/?lang=en&show=gantt#demo).

Payments remained in sandbox mode. These checks do not cover real charges or payouts.

---

# Checking Purrgress 1.0

These checks use sample projects on a local machine. Before inviting people, test your own host, email delivery and provider settings.

## Browser and server builds

From a fresh source directory with Node.js 24, run

```sh
npm ci --ignore-scripts
npm run lint
npm run typecheck
npm test
npm run build:web
npm run test:web
npm run build
```

The tests cover file parsing, schedules, workload, blockers, progress, editing, roles, planning, local MCP, appearance and the brand. They also check the translations and placeholders, then export and reopen three examples in each of the eight languages. The browser validator and generated migration checks run at the end of `npm test`. Static tests read the built files, check relative references at the root and under two prefixes, and look for server code or credentials in the bundle.

### Browser walkthrough

- Opened the sample in all eight languages in Black Cat, Ginger, White Pearl, Russian Blue and both light and dark modes of Tabby and Calico. The board fit at 320, 390, 1024 and 1440 CSS pixels in all 256 combinations.
- Checked the product tour and editable roadmap in the same eight languages and eight color settings at 320, 390, 768 and 1440 CSS pixels. Neither page scrolled sideways in those 512 layouts.
- Tried the paper test, switched languages and reopened its JSON at 50%. The automated tests cover all 36 combinations of its two sliders and two checkboxes. Going back from the sample board kept the tour’s progress and theme.
- Checked off one task in the sample roadmap. The download kept that change, and reloading the practice board returned it to six open tasks.
- Checked the toolbar in all eight languages at 29 widths from 320 to 1440 CSS pixels. The controls stayed apart. After completing a task, switched languages while the notice was visible. The newly available task had the same title in the notice and the list.
- Opened a Japanese project in French, saved it to a local test account and reloaded it in Portuguese. The project text stayed in Japanese.
- Entered a brief, copied the external prompt, pasted invalid JSON with circular dependencies, jumped to the flagged field, then opened the corrected draft. Checked the mobile repair text with sample data.
- Saved a guest project and reloaded it. A checked item and a slider at 2 of 12 produced 58% in a two-part task. Finishing it unlocked the next task.
- Opened the last-task sample at 91%, checked the final task and saw 100% and the Purrfect wordmark. Reopening the task restored the normal wordmark.
- Checked both Vietnamese font weights with HarfBuzz. Each covered 146 Vietnamese letter forms and shaped the same sample in NFC and NFD. See [the font checks](../../scripts/fonts/README.md).

Those widths simulate screen sizes in a browser. They do not establish compatibility with every device, assistive technology or browser engine.

## File format

Use a separate Python environment with Python 3.11 or later.

```sh
python3 -m venv .local/checks
.local/checks/bin/python -m pip install -r contracts/requirements.txt
.local/checks/bin/python -B -m unittest discover -s contracts -p 'test_*.py'
.local/checks/bin/python contracts/validate.py contracts/examples/tracking.json
```

The contract tests check the schema, example plans, dependency errors, prompts and response fixtures. They make no model calls. The browser and Python validators share the [fixture list](../../contracts/fixtures/cases.json).

## Optional local services

| Command | Environment | What passed locally |
| --- | --- | --- |
| `npm run test:db` | Non-root user, PostgreSQL 17 | 215 checks on a temporary cluster, including access rules, quotas, links, stale revisions and overlapping writes. |
| `npm run test:account` | PostgreSQL 17, local Auth and PostgREST binaries | Four local sessions, shared updates, revoked access, stale writes, simulated model requests and replay protection. |
| `npm run test:ai` | Supported Mac with English and Vietnamese available and `npm run local` running in another terminal | The on-device model returned valid drafts for the solo, photo book and studio briefs. The checks cover milestones, dependencies, goal coverage and retained facts. |

To test every language available to the on-device model, run `npm run test:ai -- --languages`. Both sample projects passed in all eight languages on the test Mac. The checks compare the project, people, periods and goals with the original brief, validate the task graph and trace each milestone to its deliverable. Read the task titles and assumptions yourself. A valid file can still contain a bad suggestion.

In the disposable browser build, the owner imported a four-task project, saved it to their account, reloaded it and invited a second user into the design role. That user accepted from the bell and completed an assigned task. The owner saw 50% and three notifications covering the role, task and milestone. The restart test retained the account, project, revision and owner after a shutdown. Upgrades from local sandbox versions 0.3 and 0.4 to 0.5 kept the saved data and recovered from an interrupted upgrade.

Run `npm run test:account -- /path/to/test-binaries --browser` for the temporary UI. The test ports (4786 through 4789) are separate from the static preview. Run `python3 -B supabase/tests/restart.py /path/to/test-binaries` with the local sandbox stopped to exercise persistence.

The PostgreSQL test uses an isolated Unix socket. The account setup and binary versions are in [the database guide](../../supabase/README.md). On-device generation can vary between runs. Review each proposed plan.

The hosted model path uses simulated responses in these tests. The checks do not contact a paid provider, send real email, test a managed Supabase deployment or publish a site.

[Hosting](../HOSTING.md) · [Contributing](../../CONTRIBUTING.md)
