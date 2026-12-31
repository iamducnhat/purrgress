# Purrgress interaction guide

The [first public board](https://github.com/iamducnhat/purrgress/tree/a0e8df6) used a photo book to answer three questions. What can I start? Who is waiting? What will finishing this unlock? Keep the example playable, let people try one action before asking them for a plan, and make changes reversible.

## Reuse an existing control

Start with the closest task or setting in the app. Add a component here only if it solves a different interaction problem. Include its entry point, exit, keyboard behavior and the state it owns.

| Component | Use it when | Behavior to keep |
| --- | --- | --- |
| [BackButton](../../components/Navigation.tsx) | A child screen has a real destination, such as Board settings, Edit project, Edit task or a template translation. | Pass the destination as a callback. It is a button, never a form submitter. The name survives when the text is hidden. Use `nested` for a shared header that can also open directly. |
| [BoardDialog](../../components/board/BoardDialog.tsx) | A board, theme, account or setup action needs a modal or sheet. | Use the existing header. Keep the opener mounted where possible. Only the front layer responds to Tab and Escape. Inactive layers are inert. Closing restores focus and releases page scrolling after the last layer. |
| [SheetHeader](../../components/board/ProjectInfo.tsx) | A board sheet needs a title, Back and Close. | Pass a separate return callback if the parent is a screen inside the sheet. Otherwise the nested header follows the dialog stack. |
| [DiscardChanges](../../components/board/BoardDialog.tsx) | Leaving an editor would destroy unsaved changes. | Ask only after a change. Keep editing gets focus. Escape returns to the draft. Never save or discard on a failed request. |
| [QuickStart](../../components/QuickStart.tsx) | Someone chooses Create project from Home, Projects, a sample board or Pricing. | Open the same form. Keep its text on a failed save. A list can also enter through Import. Preserve checked items and review before saving. |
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

## When a review changes mid-edit

Open the same save as its author and as a reviewer. Confirm version 1, then start a clarification. Have the author replace the proof. Try sending the old question. The reviewer should see the new proof without the old confirmation. Keep the unsent text. Press **Keep editing** with a pointer, then repeat with Enter. Both should focus the editor without submitting. Refresh the author's sheet to verify that no question arrived. Edit and submit the new question explicitly. Only that version should appear. Try the same flow in two author tabs.

Keep the review button separate from the submit button. A click that changes the same DOM element to a submit button before its default action runs can send the form. Never let a failed refresh present an old vote as a current check.

## Data boundaries

The temporary option isolates Purrgress state for this document. Its [storage adapter](../../lib/browser-storage.ts) holds browser projects, drafts and local preferences in memory. Its separate Supabase client has no persisted session. Usage analytics stay off. Local app links carry the temporary mode only. Public share URLs omit it. Static policy pages use equivalent `-tab` pages so that even a path through Privacy → Help → Home keeps the isolated mode without adding scripts to a reading page. The setting does not erase the regular tab, browser history, autofill, downloads, external AI chats or changes already saved to an account.

Explain a transfer at the action that sends it. A user can still choose to share a report, copy to an account or hand a draft to an AI. A masked report can reveal a person's identity through dates or workload. See [the report guide](../REPORTS.md) for limits.

## Check a change

Run `node scripts/ui-inventory.mjs` from the repository root to list TSX files, component owners, render sites, direct parent and child pairs, dynamic slots, dialogs, buttons and picker labels. The review section flags candidates for manual inspection. It cannot establish runtime accessibility, the behavior of a slot or coverage of every state.

1. Open a board and visit Settings → Board settings → Back. Try the same action from View. Each route must restore its own opener. Also open the controls directly.
2. Change one field in each editor. Try Back, Escape, Keep editing, then discard. Check the original value and focus. Repeat without editing. Tab and Shift+Tab must stay in the active dialog.
3. Check the time zone, language, sort, period and status at 320 px, phone and desktop widths. Try every coat and both appearances where available. Use a long template name and a long translation.
4. From both Home and an empty Projects library, open Import and go back. Paste a four-line checklist with two checks. Return, reopen the draft, preview and save. The board should show 2/4.
5. In a separate temporary tab create a project, save template values and end the session. Reopen both tabs. Check that the temporary tab is empty and the original library is unchanged. Use a disposable local account for cross-tab sign-in tests.
6. Render a full report containing a synthetic instruction to a reviewer. Compare the masked version and a normal report. Confirm that progress and review records are unchanged. Use a fake transport for AI tests.

Run `npm run typecheck`, `npm run lint`, `npm test`, `npm run test:hosted`, `npm run build:hosted`, `npm run build:web`, `npm run test:web` and `npm run build`. Verify the static build under its subpath and the hosted build from its root.
