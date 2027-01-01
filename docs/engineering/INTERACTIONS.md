# Purrgress interaction guide

The [first public board](https://github.com/iamducnhat/purrgress/tree/a0e8df6) used a photo book to answer three questions. What can I start? Who is waiting? What will finishing this unlock? Keep the example playable, let people try one action before asking them for a plan, and make changes reversible.

## Reuse an existing control

Start with the closest task or setting in the app. Add a component here only if it solves a different interaction problem. Include its entry point, exit, keyboard behavior and the state it owns.

| Component | Use it when | Behavior to keep |
| --- | --- | --- |
| [BackButton](../../components/Navigation.tsx) | A child screen has a real destination, such as Board settings, Edit project, Edit task or a template translation. | Pass the destination as a callback. It is a button, never a form submitter. The name survives when the text is hidden. Use `nested` for a shared header that can also open directly. |
| [BoardDialog](../../components/board/BoardDialog.tsx) | A board, theme, account or setup action needs a modal or sheet. | Use the existing header. Keep the opener mounted where possible. Only the front layer responds to Tab and Escape. Inactive layers are inert. Closing restores focus and releases page scrolling after the last layer. |
| [SheetHeader](../../components/board/SheetHeader.tsx) | A board sheet needs a title, Back and Close. | Pass a separate return callback if the parent is a screen inside the sheet. Otherwise the nested header follows the dialog stack. |
| [DiscardChanges](../../components/board/BoardDialog.tsx) | Leaving an editor would destroy unsaved changes. | Ask only after a change. Keep editing gets focus. Escape returns to the draft. Never save or discard on a failed request. |
| [PriorityGuide](../../components/board/PriorityControls.tsx) | A person opens the ranking key from a task or the Eisenhower view. | Reuse FocusPanel and the same four labels and icons. Closing the guide returns focus to its opener and preserves any unsaved priority. |
| [FocusPanel](../../components/board/FocusPanel.tsx) | A menu, a short example or an optional setting needs its own space. | Reuse BoardDialog and SheetHeader. Escape and Back follow the same return path. Use `leavePanel` only when navigating away from a read-only sheet. |
| [PageTurn](../../components/board/PageTurn.tsx) and [readingPages](../../lib/reading-pages.ts) | A collection has long names, uneven page sizes or a server window, as in the [template gallery](../../components/templates/Gallery.tsx). | Keep whole items together and the current item in view when resizing. Announce the visible range. Leave the arrows focusable at either end. |
| [EntryList](../../components/setup/EntryList.tsx) | Creating or editing a person, goal, period or milestone in setup. | Edit one draft at a time. Back offers to keep changes. Return to the saved row, a neighbor after removal, or Add if the list is empty. Enter from the board by ID. |
| [ImportPlan](../../components/setup/ImportPlan.tsx) | Someone pastes a list or a plan. | Keep the same box for both. Show a preview before saving. Put repair, file examples and agent settings behind explicit actions. Preserve the original input on return. |
| [GanttDates](../../components/board/GanttDates.tsx) | Compare a delay with or without moving dependent work. | Preserve the policy during date edits. Show the policy, the count affected and the late milestones for each choice. Pinning or inspecting a date does not apply it. |
| [Rehearsal and Stage](../../components/product/Rehearsal.tsx) | A first-time visitor wants to see a real decision before creating a project. | Offer the same film on Home, in an empty library and at `#watch`. Pause on input, when the tab leaves the foreground and when the visitor takes over. Keyboard users can seek with the range control. Escape closes the film. |
| [PhotoPrint](../../components/product/PhotoPrint.tsx) and [trialFrame](../../lib/rehearsal.ts) | The demonstration needs to reflect a seek or a visitor changing a choice. | Render the current choice and the actual board from the same sample. The illustration carries no extra instructions. The controls remain available with reduced motion. |
| [SettingsRow](../../components/board/SettingsRow.tsx) | A setting takes you to another screen or sheet. | Include the current value when useful. Restore focus to the same setting after Back. Make the entire row a button. |
| [ActivityRails](../../components/board/ActivityRails.tsx) | A project history or a shared report needs to connect related events. | Keep the event IDs, attribution and text with the caller. Draw the connectors from the measured centers as rows wrap. |
| [QuickStart](../../components/QuickStart.tsx) | Someone chooses Create project from Home, Projects, a sample board or Pricing. | Open the same form. Keep the draft on a failed save. A list can also enter through Import. Preserve checked items and review before saving. |
| [TrackingEditor](../../components/board/TrackingEditor.tsx) | A task needs a single check, measured steps, a list or a mix. | Use the existing four choices with a visible selection and a text label. Allow two rows on a narrow sheet. Leave workflow details below the main choice. |
| [TemporaryOption](../../components/TemporarySession.tsx) | A guest is about to enter a project or credentials on a shared device. | Offer a separate tab before the action. Carry language and intent only. Do not transfer a name, session, project, invite or draft. |
| [TemporaryBar](../../components/TemporarySession.tsx) | A temporary tab is active, including inside a project. | Keep the loss warning and exit within reach. A refresh or a new document loses tab-only work. The previous tab stays open. |
| [ReceiptCard](../../components/evidence/Receipt.tsx) in [WorkPanel](../../components/evidence/WorkPanel.tsx) | A teammate sends proof, checks a revision or asks the contributor for clarification. | Focus the first field on entry. Keep a typed message until the user sends or discards it. After saving, return to the revision or its list if the filter removed it. Show edits with their own timestamp. |
| [SharePanel](../../components/evidence/SharePanel.tsx) | An owner prepares a read-only report. | Begin with content hidden. Preview the reader’s view before sharing. Creating an account copy or reviewing a draft never publishes a link. Keep invitation controls separate. |
| [EndSession](../../components/TemporarySession.tsx) | A person ends a temporary session from the bar or account menu. | Explain the effect before clearing. Focus Back. End only this session, clear its memory and return to a fresh temporary tab. Keep the work available if sign-out fails. |

The browser's native privacy dialog is self-contained. It has no nested editors and uses `showModal()`. The [template hub](../../components/templates/TemplateHub.tsx) changes pages in place. Its `useHubFocus` hook returns to the initiating card, even if a community template arrives after the heading. If the user has moved focus, let them continue.

## Navigation and forms

- Home offers a few actions and a working sample. Returning visitors also see their projects or draft. Typing the first line in an import must never change where Back leads.
- Put Back at the start of an editor or child header. Close belongs at its end. Leave the lower Cancel action available on long forms. In a multi-step form the previous step and the exit from editing have different destinations.
- Guard Back, Close, backdrop, Escape and in-app history with the same pending and dirty checks. Do not make a harmless open and close ask for confirmation.
- Use [the shared picker rules](../../app/pickers.css) for native single-selects, including standalone support pages. A 16 px chevron sits 11 px from the edge. Reserve 36 px for the control. Keep the menu native. Only the inset, artwork and space reserved for text override theme shorthands. Preserve forced colors, multi-selects and list boxes.
- Language, sort, overview, period and status have an invisible native select over a visible trigger. Keep one affordance on that trigger and padding on both sides. Test a long translation and a short value in the same space. Keep the visible theme menu arrow at least 8 px from its edge, including when the account button is present on a phone.

- After an action removes its own trigger, return focus to a usable control in the remaining dialog. A list refresh must not put focus on the page underneath it.
- The inventory checks visible picker arrows, adjacent labels and button names. Run `node --experimental-strip-types --test tests/picker-guard.test.mjs` before changing a shared form. Also check a translated menu at 320 px, the focus ring and the menu in system colours.

## Keep the controls aligned

Use the measurements in [shell.css](../../app/shell.css) for shared controls. The theme supplies the corner radius. A square theme keeps its square controls. Give a selected segment a smaller inner radius so its curve follows the outer edge.

- A sheet uses the same 16–24 px side inset for its title, fields and actions. Back and Close share a 40 px target and an 18 px icon. One header owns the divider.
- Give adjacent actions an 8 px gap. Keep both buttons the same height, usually 40 px on desktop and 44 px in phone forms. Leave room for a translated label to wrap.
- Use an 18 px icon for a standalone action or the start of a settings row. Use 16 px for a label companion, a disclosure arrow or a small inline edit. Align the next line with the label above it.
- At 320 px, expand the task filters. Search, status and sort line up under period, view and filter. If the view has no sort button, status uses the remaining space. At 656 px, check the labels again as the controls move onto one row.
- Compare a task in the list, Eisenhower, dependencies, handoffs and Gantt. Use the calendar for its due date. Check long input and output notes and unequal column heights. On Gantt inspect a row, then move the pointer off the chart to check the legend.
- Open and close a section next to its neighbors. Check the divider and hover background on the first and last row. Leave space between a focus ring and the edge of its scroll area.

Run [measure-ui.mjs](../../scripts/measure-ui.mjs) in a local browser as a development module. `measureInterface()` checks visible copy and likely double dividers. `measureControls()` compares all four corners and icon sizes, checks action gaps and overlaps, flags arrows within 8 px of an edge and catches mid-word breaks in the view picker and its neighboring progress label. On a narrow phone, compare the period picker and its filter at 320, 375 and 376 px. Try Portuguese with Black Cat at 376 px. The filter and sort icons should share the trailing track. Try Eisenhower at 480, 520 and 521 px. At 655 px, check both open and closed filters with the demo banner visible. Check that the progress fraction still has a full description for assistive technology. Check each finding in the actual theme, including pressed and disabled states. The app ships neither check.

## When a review changes mid-edit

Open the same save as its author and as a reviewer. Confirm version 1, then start a clarification. Have the author replace the proof. Try sending the old question. The reviewer should see the new proof without the old confirmation. Keep the unsent text. Press **Keep editing** with a pointer, then repeat with Enter. Both should focus the editor without submitting. Refresh the author's sheet to verify that no question arrived. Edit and submit the new question explicitly. Only that version should appear. Try the same flow in two author tabs.

Keep the review button separate from the submit button. A click that changes the same DOM element to a submit button before its default action runs can send the form. Never let a failed refresh present an old vote as a current check.

## Data boundaries

The temporary option isolates Purrgress state for this document. Its [storage adapter](../../lib/browser-storage.ts) holds browser projects, drafts and local preferences in memory. Its separate Supabase client has no persisted session. Usage analytics stay off. Local app links carry the temporary mode only. Public share URLs omit it. Static policy pages use equivalent `-tab` pages so that even a path through Privacy → Help → Home keeps the isolated mode without adding scripts to a reading page. The setting does not erase the regular tab, browser history, autofill, downloads, external AI chats or changes already saved to an account.

Explain a transfer at the action that sends it. A user can still choose to share a report, copy to an account or hand a draft to an AI. A masked report can reveal a person's identity through dates or workload. See [the report guide](../REPORTS.md) for limits.

## Fit the current decision

Use **200 characters on phones and 350 on larger screens** as review thresholds. Count the whole viewport, including navigation, placeholder text, examples, selected options, controls, units and spaces. Record both the first view and the busiest scroll position. Check open dialogs separately. Only exclude the reader’s own data and the body of a document opened for detailed reading.

First check what someone can do without scrolling or guessing.

- A familiar action needs a clear label. A short worked example can replace instructions. Paste three lines with one checked item and compare the preview with the input.
- A decision needs context. Keep the situation, the control and the consequence together. Try changing the day permission arrives from 8 to 10 March. The test print should move from 17 to 18 March. Open the schedule and check the proposed date there too.
- For a screen above the threshold, remove repetition first. Keep a sentence if removing it makes the action, outcome or risk unclear. Record why in the review. Check wide translations, larger text and a short landscape viewport. Trade decorative space for room before shortening a meaningful label.
- Keep controls reachable while paused. Step into the example, then resume. The visible title and the accessible name must identify the same example. Verify that the choice survives the handoff and no project was saved without permission.

The word counts locate screens worth reading. They cannot test comprehension. See [W3C’s guidance on manageable amounts of content](https://www.w3.org/WAI/WCAG2/supplemental/patterns/o5p03-manageable-quantity/) and [NN/g’s study on separating related information](https://www.nngroup.com/articles/content-dispersion/).

Let one neighbor own the divider. Check the narrow and wide layout with hover and focus, including the boundary between a card and the section after it. A second line can come from a different component with a different width.

## Check a change

Run `node scripts/ui-inventory.mjs` from the repository root to list TSX files, component owners, render sites, direct parent and child pairs, dynamic slots, dialogs, buttons and picker labels. The review section flags candidates for manual inspection. It cannot establish runtime accessibility, the behavior of a slot or coverage of every state.

1. Open a board and visit Settings → Board settings → Back. Try the same action from View. Each route must restore its own opener. Also open the controls directly.
2. Change one field in each editor. Try Back, Escape, Keep editing, then discard. Check the original value and focus. Repeat without editing. Tab and Shift+Tab must stay in the active dialog.
3. Check the time zone, language, sort, period and status at 320 px, phone and desktop widths. Try every coat and both appearances where available. Use a long template name and a long translation.
4. From both Home and an empty Projects library, open Import and go back. Paste a four-line checklist with two checks. Return, reopen the draft, preview and save. The board should show 2/4.
5. In a separate temporary tab create a project, save template values and end the session. Reopen both tabs. Check that the temporary tab is empty and the original library is unchanged. Use a disposable local account for cross-tab sign-in tests.
6. Render a full report containing a synthetic instruction to a reviewer. Compare the masked version and a normal report. Confirm that progress and review records are unchanged. Use a fake transport for AI tests.
7. On Home, open the film, change the caption count and add a review. Continue on the board. Verify the count, then edit it. Try another scene. Return to the work you just edited. Repeat with the dates of March 8 and 9. Expect four and five affected tasks, respectively. Neither preview changes the schedule by itself.
8. In the last scene select 24 deposits. The next action asks for quotes on 25 and 50 books. Open the sample and choose Save. Keeping the sample preserves its progress. Starting from a template resets progress. Closing the dialog creates nothing. Exercise each option on a phone and a desktop.

Run `npm run typecheck`, `npm run lint`, `npm test`, `npm run test:hosted`, `npm run build:hosted`, `npm run build:web`, `npm run test:web` and `npm run build`. Verify the static build under its subpath and the hosted build from its root.
