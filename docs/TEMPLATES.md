# Reuse a project or a workflow

Open the [Template Hub](https://www.purrgress.app/templates?lang=en). Try [Release checklist](https://www.purrgress.app/templates?lang=en#template=release-check) if you want to see the difference between parallel work and a required handoff.

1. Enter an app name and change the device count to 7. The first slider now runs from 0 to 7.
2. Try the announcement while the tests are still running. You can write it now. To publish, you still need the device tests, the reload check and the link check.
3. Open a locked step to see the instructions and the steps it needs. Select a prerequisite to jump to it.
4. Create a local project or attach the workflow to an unfinished task. Your practice run stays in the preview. The saved copy starts at zero.

## Build your own

| Starting point | Where to go | What carries over |
| --- | --- | --- |
| A project you already have | Open the project tools and choose **Create a template to share** | Periods, tasks, dependencies, milestones and tracking rules. People become fields. |
| One task | Edit the task, then create a workflow or choose a saved one | Its description, inputs, outputs and acceptance criteria can seed the first step. Existing tracked items keep their progress. |
| A workflow you want to reuse | Open the task and choose **Create a template to share** | The workflow steps, controls and conditions. Independent checklist items stay on the task. |
| Several workflows | Choose **Edit a copy** on one of them, then **Combine saved workflows** | Each copy has its own IDs and keeps dependencies within it. Add conditions between branches in the step editor. |
| A file or an AI draft | Open **Import JSON** in the Hub | One [template](../contracts/template.v1.schema.json) or a supported project. Inspect it before saving. |

If someone sends you a template link, paste it in the Hub search box and press Enter. While editing a task, use **Choose a workflow** and paste the link there to preview the steps without leaving the task. A project template opens in the Hub. Only workflows and bundles can be attached to an individual task.

A step can contain checkboxes, sliders or both. Within a branch, finish the previous step first. Across branches, specify which steps must finish before the current one. A dependency cannot lead back to itself. To undo a prerequisite after later work has begun, reset the dependent steps first.

To make a reusable project template, start with [the photo book](https://www.purrgress.app/templates?lang=en#template=photo-book) and select **Edit a copy → Add a workflow to template tasks**. Select a period or individual tasks, then choose the proofreading workflow. The reader enters one page count for the project. Each task has its own progress. **Undo** removes the last addition while the tasks and variables are unchanged.

[Try a whole period](https://www.purrgress.app/?lang=en&show=workflow#demo). Open **AI & tools → Workflow** and select a period or a few tasks. Choose a workflow and enter its values once. Review the new steps and progress totals for each task before applying. Every task gets its own copy. An existing workflow keeps its instructions, and the new branches run alongside it. To connect branches, edit that task.

Batch changes leave completed tasks and manually started tasks without tracked items alone. You can still add steps to a manually started task in its own editor.

Attaching the first tracked steps to an in-progress task with no measured work starts the counter at zero. Reopening a finished task is a separate decision. Removing a workflow keeps the progress controls and their values, and removes the instructions and gates.

## Fill a template

Put `{{client}}` in a title and the same token in its instructions. Choose a readable label such as “Who is this for?” and pick text, number, date or a list of choices. You can also replace a phrase in several places at once. A number connected to a slider controls its maximum, from 2 to 10,000 whole steps.

A template default can be replaced by a named set on this device. The value you type for the current run has the last word. Save a different set for each client. Personal sets stay in this browser. The template file **does include defaults**, so leave personal values out of them. Never put a password or API key in a template.

You can save a set before you know every answer. Leave a date blank and enter it when you run the template. Blanks use the template defaults the next time you load the set. **Restore** returns to your selected set or the original defaults. Updating a set is a separate action.

[Try a release across three branches (Vietnamese JSON)](../docs/examples/ra-mat-ban-cap-nhat.vi.json). Import the file in the Hub and change the device count. Both test sliders follow it. The release waits for the test results and a screen recording.

- `{{today}}` uses the date of the run. `{{start}}` and `{{end}}` follow the new project schedule. A standalone workflow uses the run's start date for both ends.
- Placeholders replace text once. They cannot rewrite task IDs, dependency edges or permission settings.
- When you combine workflows, matching definitions share an input. If the types, defaults, labels, choices or slider bindings differ, the editor gives the incoming variable a distinct name.
- Test values on the preview screen. Only defaults in the editor are part of the saved template.

## Find an author

Select the byline on a public template to see the author’s other projects, workflows and bundles. [Purrgress](https://www.purrgress.app/templates?lang=en#author=purrgress) is the author of the starter set. You can filter by type and share a link to the page.

Open **Account settings → Author profile** to choose a pen name and write a short bio. Your public templates share this byline. A name change keeps your page link intact. Leave the name blank to use a short author code. Your email and team display name stay separate.

Only public templates that are visible in the Hub appear on an author page. If you make your last public template private, the page goes offline. Use [My templates](https://www.purrgress.app/templates?lang=en#my-templates) for the complete collection, including your private and link-only templates. Local copies appear only in the browser where you saved them.

## Share and review

**This device** saves a local copy. **Only me** saves to your account. **Anyone with the link** lets anyone who receives that link open it. **Public** also lists it in the Hub. The last three require a confirmed account. The standalone build supports the starter library, device copies and JSON exchange.

Review the entire template, including IDs, notes, instructions, file references and default values. Project comments, invitations and account pairings stay behind. Changing a template does not rewrite existing projects. Making it private stops others opening the original, but cannot recall copies they already made.

After using a shared template while signed in, open **Used** to leave one to five stars and an optional comment. You can edit or remove your rating. Authors cannot rate their own templates. The distribution counts each account once. Report a template or comment if it exposes personal information, is unsafe or looks like spam.

For an agent-assisted version, see the [MCP examples](./REMOTE.md). For import limits and step references, see the [file guide](./engineering/IMPORT.md).

## Scale the work without editing each task

Open [Approve a photo book for print](https://www.purrgress.app/templates?lang=en#template=print-run). Fill in the page count and the number of languages. A number field named `quantity` calculates `pages * languages` and sets the slider target. Set pages to 8 and languages to 3. Each task you apply it to starts with its own 24 unchecked pages.

Number fields can use arithmetic, parentheses, `ceil`, `floor`, `round`, `abs`, `min` and `max`. Write a hyphenated field name inside double braces. A slider target must be a whole number from 2 to 10,000. Cycles, unknown inputs and division by zero stop the preview. A formula never runs JavaScript.

The example gives the photo check six points, the review one, corrections two and delivery one. When the reviewer approves the first version, the correction step leaves the calculation. Seven of the eight remaining points are complete. Sending the files finishes the task. Choose **Needs changes** instead and correction stays between review and delivery. A decision that already has work downstream stays locked until you undo that work.

Attach a workflow to several tasks at once to give each task an independent copy. If a project template suggests a theme or layout, you choose whether to use it. Existing account defaults stay in place.

## Translate a template

A template owner can write the translation or allow contributions. Open **Translations and versions**, choose a language, translate the text and check the preview. Keep the placeholders in each field. Variables, formulas, connections, progress controls and dates belong to the source. Changing them invalidates the submission.

Choose a credit or submit without a name. The owner reviews the proposal and can publish it or take it down. A source update retires the old edition from the public picker until a matching version is approved. Translators can carry unchanged text forward and review updated passages. Projects created from an earlier edition keep their own text and progress.

If you have already used a template, check for updates in the library. Compare changes and bring in only the parts you need. Check dates, assignments and local edits before confirming. Updating a template never rewrites the projects of everyone who previously used it.
