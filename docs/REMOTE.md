# Using a remote AI client

[Open Purrgress](https://purrgress.app/?lang=en#import) and copy the MCP address under **Import JSON**. Add `https://www.purrgress.app/mcp` in a client that supports remote MCP over Streamable HTTP. Use the full address including `www` so the client can send a POST directly. The public server needs no key.

Try asking your agent to turn a short plan into a board.

> I want to make a twelve-photo zine by the end of next month. Ask about my schedule first. Get the Purrgress schema and show me the tasks and dependencies. Ask before sending the plan to Purrgress. If it validates, give me a private review link.

| Tool | Result |
| --- | --- |
| `get_display_options` | List presets and allowed fields for the board. The server cannot read your preferences. |
| `suggest_display_settings` | Return a link and JSON for review in the browser. No project or account is needed. |
| `get_plan_schema` | Rules, schemas and sample plans for versions 1.0 through 1.4 |
| `validate_plan` | Validation issues or a summary of the proposed JSON. It saves no draft. |
| `propose_project` | A review link for a valid plan. It expires in two hours. |
| `list_templates` | Search the seven starters or, on the hosted server, the public catalogue. |
| `get_template` | Read a starter, a public template or one shared by ID. |
| `get_template_schema` | Read the template format and a working example with parallel branches. |
| `propose_template` | Draft from template JSON, a reset project, a selected workflow or a bundle of procedures. |
| `instantiate_template` | Fill text and slider variables. Create a proposed project or attach a procedure to a selected task. |
| `inspect_board` | Read a selection with dates, slack, assignees, available steps and skipped branches. Supply `moveTaskId`, `moveStart` and `moveDue` together to preview a schedule change. |
| `get_change_schema` | Read the exact format for edits, new tasks, workflow attachments and progress. |
| `simulate_assignment` | Preview how a reassignment changes people’s hours, by period. |
| `compare_deadlines` | Locate dates and quote the source lines. Ask the person to choose the right date. |
| `propose_changes` | Validate the edits and return them as JSON or a private link for review. |

Open the link, check the dates, people and dependencies, then choose **Create project**. The default is this browser. Sign in on [purrgress.app](https://purrgress.app/) to save to your account and invite a teammate. You can also choose **Project settings → Project data → Change storage** later. Your agent has no account access. It can inspect only the information you decide to share.

## Suggest a layout

Choose **Board settings → Ask AI for ideas**. Write a request such as “Open my projects in Eisenhower and hide the estimate column.” Copy the prompt into your chat. It includes your request and the visible settings, so you can leave names and private project details out.

An agent can call `get_display_options` and then `suggest_display_settings` with `{"start":"eisenhower","estimate":"hide","target":"web"}`. Set `target` to `pages` or `local` for those editions. Leave fields out to keep their current values. A preset supplies every field.

Open the full `reviewUrl`, including its `#display=` fragment, in the browser where you use Purrgress. You can also paste the returned `settingsJSON` into **Ask AI for ideas**. Compare each change and choose **Apply**, **Keep editing** or **Cancel**. The link carries the suggestion itself. It grants no access to your data. A review link edits your defaults, which sync if you are signed in. For one project, open **Project settings → Board settings → Ask AI for ideas** there and paste `settingsJSON`. The project prompt asks for just that JSON. It leaves out project identifiers, tasks and account details.

## Pick a plan version

Use 1.0 for a checklist of tasks, 1.1 for subtasks and repeat schedules and 1.2 for task start dates and step-by-step workflows. Request the smallest version that fits the plan.

Project Plan 1.3 accepts a whole-number `priority` from 0 to 100. The earlier P0, P1 and P2 labels remain valid and correspond to 85, 50 and 15. A score of 50 or more counts as important. Set `urgency` to `urgent` or `later` to override the due date. Omit it to use the project’s local calendar. In a change proposal, `"urgency": null` restores the automatic rule.

[Project Plan 1.4](../contracts/project-plan.v1.4.schema.json) adds weighted progress and decisions. Ask for `get_plan_schema` and read `decisions` for the [worked example](../contracts/examples/decisions.json). Parts count equally by default. If the user gives you minutes or points, use one unit throughout the task. A choice starts at 0. Value 1 or 2 selects a branch. A later step can refer to that choice with `when.step` and `when.answer`. Skipped steps do not count toward progress. Leave the decision to the person doing the work.

A task’s percentage measures work. A workflow choice records the branch someone took. Independent teammate verification requires a [proof record](./REPORTS.md) on a shared board. A JSON import or a workflow choice cannot stand in for that check.

## Work with a saved board

1. Open **AI & tools**. Select the tasks and write what you want to change. Inspect the data before sharing it. The snapshot keeps schedules, IDs, assignments, period and goal names. Tasks outside the selection have generic titles and no notes. Member names and roles are optional. Read the selected text and IDs for any personal details.
2. Copy the request and data into your chat. On the hosted site, you can also create a two-hour code and copy the request with that code. Treat the code like the private review link. It gives access to this snapshot.
3. Ask for a proposal. For example, “Move this deadline one day later. Show which handoffs might slip and leave completed steps alone.”
4. Open the review link or paste the edit JSON into **AI & tools**. Check the before and after values. Only an editor or owner can apply changes. If the board changed since you shared it, make a new selection. Review progress changes separately from schedule changes.

The public MCP endpoint can only read a selection when someone supplies the code or JSON. A code lets the hosted service decrypt the selection for the agent. The browser opens review links locally. The two operations are different. The local stdio server accepts selection JSON and returns template and edit JSON. Keep the code out of client configuration, ticket descriptions and public issues.

For several tasks, call `instantiate_template` with `taskIds` instead of `taskId`. Send the selection and the same values once. Only include eligible tasks in scope. Skip finished tasks and tasks already in progress without tracked items. The entire proposal fails if any ID is out of scope. The preview lists every task. One approval attaches distinct copies without coupling their progress.

## Build a workflow bundle

Ask the agent to get two workflows from the [Template Hub](./TEMPLATES.md) and read each step ID. In `propose_template`, pass `bundleJSON` as a string containing `name`, `description`, `parts` and `joins`. Each part is a complete workflow or bundle template. A join such as `{"from":[0,"compare"],"to":[1,"open"]}` requires the first part’s `compare` step before the second part’s `open` step. Count parts from zero. Copies keep separate controls even when they share a variable.

To build a reusable project template, call `propose_template` with the project in `templateJSON` and an array serialized as `attachmentsJSON`. Each entry has a `template` containing a complete workflow or bundle from `get_template` and either `periodId` or `taskIds`. Each assignment can cover 1–100 tasks and a request can have up to 16 assignments. A bad assignment rejects the draft. Compatible fields are shared and conflicting fields get new keys. Inspect the returned `assignments` before using `instantiate_template`.

> Get the photo-book and proof-pages templates in English. Add a proofreading workflow to the three tasks in the photo book’s second period. Keep the page count as one input for all three. Show me the finished template as JSON so I can try it in the Hub.

To apply a workflow to one task, pass its ID as `taskId` with a selection, template ID, date strings `start` and `today` and stringified `valuesJSON` such as `{"app":"Paper","devices":"7"}`. Use `reviewLink: true` only with permission to upload a temporary preview. The agent cannot publish templates, post reviews or change a saved board.

## Privacy and storage

The remote service receives the JSON your AI sends. Use only content you agree to share with both services. Purrgress encrypts each proposal using a fresh AES-GCM key before writing to Workers KV. The key is in the link fragment. The browser removes it from the address, posts its digest to request the ciphertext, decrypts locally and checks the expiry and plan again. Anyone with the full URL can review the draft until it expires. A copy may remain in your AI conversation. Keep that link private.

If a review link does not work immediately, open the original link again after a minute. If it expires, ask for the JSON file and import it directly. For sensitive work you can use the standalone static edition or the [local MCP server](./HOSTING.md#connect-a-local-mcp-client).

Signing in leaves local boards in the browser. Moving or copying a board to your account sends its plan and progress to Supabase. Only a move includes recent task history. For an account, Supabase handles sign-in and stores the boards you select, project permissions and discussions. Resend delivers confirmation and recovery codes. Never send those codes to an AI client. Invited members can see shared content within the permissions you grant. A JSON export contains the board without account information or comments. Paid checkout is closed.

**Usage data** starts off. If you turn it on, the hosted browser app can send a pair of fixed labels for an action. Turn it off at any time. Global Privacy Control and Do Not Track disable these optional counts. There are no tracking cookies, persistent visitor IDs or third-party analytics scripts. The edge provider still handles normal web traffic, network metadata and rate limits.

Daily totals use UTC. They cover home opens by a broad source group, tour opens, planning and review actions, copy and export requests, saved projects by method, saved JSON imports by format, tracking methods, changes to board views and themes, and failures to read or save. Opt-in counts also include Gantt opens, template use by type, publication and applied planning tools. A project save can also report the referring site group of that browser tab. This is a separate breakdown of the same save. It cannot tell where someone first discovered the app.

After a board changes, the app can count the first edit after creation and edits on a later UTC date. It compares the board’s existing local save times. The app reports one of four gaps in days (1, 2–6, 7–29, or 30 and up). Neither a date from your board nor an identifier is sent. A first edit on a later date counts in both groups. Opening a board without a change counts in neither. The new categories require fresh opt-in.

The service separately counts outcomes of MCP tool calls and draft retrievals to monitor availability. Those operational counters contain only the day, tool, outcome and count. Imported plans also count as created projects. Counting a task again after reopening it is intentional. Previews, sample completions, failed saves and reloads of a saved board do not add completions. Counts can be incomplete and cannot measure unique people, conversion or retention.

## Run the hosted edition locally

Use Node 24. The regular static build and the separate Next.js server do not need the hosted dependencies. No production credentials are needed for these checks.

```sh
npm ci --ignore-scripts
npm ci --prefix hosted --ignore-scripts
npm run build:hosted
npm run test:hosted
cp hosted/wrangler.example.json hosted/wrangler.json
npx wrangler@4.176.2 d1 migrations apply purrgress-metrics -c hosted/wrangler.json --local
npx wrangler@4.176.2 dev -c hosted/wrangler.json --local --infer-origin-from-routes=false --port 49952
```

Open [the local site](http://127.0.0.1:49952/). Run `node --experimental-strip-types hosted/scripts/check-mcp.mjs` in a second terminal to exercise the MCP client on loopback. The six cat themes, editing and direct JSON import work without a server with `npm run build:web`.

Once the hosted Hub is configured, run `node --experimental-strip-types hosted/scripts/check-mcp.mjs https://www.purrgress.app/mcp --catalogue`. This also checks that the community query succeeded, reads a built-in bundle in Vietnamese and verifies a seven-step slider. It also composes and fills a project template with a separate 19-page slider on each of three tasks. It creates no public entries, ratings or review links. These calls count toward the service totals. Omit `--catalogue` for discovery only.

## Deployment notes

For a fork, change the hostname allowlist, site URLs, Worker name, domain routes, rate limit namespaces and canonical metadata to your own settings. Keep `/api/selection` and `/api/review` routed to the Worker. Configure a dedicated KV namespace and D1 database in the ignored Wrangler configuration. Apply the SQL migrations before deploying the Worker. Restrict the apex redirect to that hostname, preserve path and query, and avoid a second redirect in the static files. Keep the admin dashboard on its own origin. The public Worker serves the app, MCP, optional counts and the restricted billing endpoints described below. Review aggregate counts privately in D1 using `hosted/report.sql`. Never put credentials, production configuration or private drafts in a public archive.

## Optional accounts on the hosted build

Skip this section for the standalone edition. It keeps account support out of the build. For the hosted edition, use a dedicated Supabase project, enable confirmed email sign-in and apply each [database migration](../supabase/migrations/) in order. The [self-hosting guide](./HOSTING.md#add-accounts-and-collaboration) explains the client permissions. Keep the internal schema private.

Configure SMTP with a sending domain you control. The hosted form accepts a code typed into the app. Install the [confirmation](../supabase/templates/confirmation.html) and [recovery](../supabase/templates/recovery.html) templates in Supabase Auth. Check that both messages arrive in a mailbox you own. Verify each code once and check that another person cannot read the resulting account’s boards.

For `npm run build:hosted`, provide `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` together or use the ignored file `hosted/identity.local.json` with the keys `url` and `key`. These values are public. The app allows requests to that Supabase origin. The tour needs no such connection. Rebuild when the project changes. Check the contents of `dist/hosted` before deploying.

Open **Project settings → Project data → Change storage** on a board to move it between this browser and your account. A move preserves recent task history. A copy starts a separate history. The account keeps the original if the project has other members, open invitations or comments. Use **Open latest version** for another member’s edits. A stale save cannot overwrite their changes. **Today** checks the date in each project’s time zone. Comments belong to the shared task. Removing a task deletes its thread, even if you use **Undo** to restore the task. JSON and calendar exports do not include discussion threads.

## Optional billing sandbox

Keep billing disabled if you do not need it. The account service works independently. [Hosted quotas](../supabase/hosted/quotas.sql) apply to active projects and members, including the owner. Project permissions are independent of the plan. A reduction in limits keeps existing projects and access intact.

For an isolated [Polar sandbox](https://polar.sh/docs/integrate/sandbox), create private monthly USD products. The Worker expects Pro at 4 USD and Team at 10 USD. Set the server variables `SUPABASE_URL`, `SUPABASE_PUBLIC_KEY`, `POLAR_ENV` (sandbox), `POLAR_ORG`, `POLAR_PRO` and `POLAR_TEAM` in the ignored Worker configuration. Use the publishable Supabase key. A service role key is unnecessary.

Store `POLAR_ACCESS_TOKEN`, `POLAR_WEBHOOK_SECRET` and a separate random `BILLING_PROOF` in Worker secrets. Authorize one test account and the proof digest in the sandbox row of `tracker_internal.billing_access`. Supply the raw secret to the Worker only. Keep sandbox and live credentials separate. Send raw subscription events to `/api/billing/webhook` on the canonical HTTPS host. The Worker verifies the delivery and reads the current subscription from Polar before writing a status. A return URL cannot change a plan.

After signing in as the tester, open `/?billing=sandbox`. Check the sandbox notice and hostname before using a test card. After checkout, compare the account plan and the simulated plan. Confirm the customer portal can stop renewal and that the end date is reflected in the app. Another account must see only the price preview. Run `npm run test:hosted` and `npm run test:db` for the signed delivery, quota, replay and access checks. A live launch requires verified seller details, explicit owner approval, independent live credentials, products and a separate database authorization.

## Schedule previews, proof and reports

A date preview uses the exact selection you provided. Set `moveTaskId`, `moveStart` and `moveDue` together on `inspect_board`, with ISO calendar dates. The result includes changes inside the selection and the count of other tasks you might need to check. The shared format omits milestones. A partial slack value is an upper bound. Use the board to review the full schedule. MCP does not publish a report or confirm a teammate’s work.

Run [all account migrations](../supabase/migrations/) in order. If you use anonymous counters, apply [all metrics migrations](../hosted/migrations/) through [0007](../hosted/migrations/0007_journeys.sql) before serving the new bundle. Optional action counts require a new opt-in. Searches send fixed actions only. The report reader never emits events. The code for the browser edition runs independently.

To enable reports on your own service, generate a new high-entropy secret between 32 and 128 characters. Store its UTF-8 SHA-256 digest as the single row in `tracker_internal.report_access.proof_hash` using an administrator connection. Store the raw secret only in the Worker secret `REPORTS_PROOF`. Use a separate value from the billing credential. Treat rotation as a change to issued URLs and plan to invalidate old links. Report requests need this server credential. Publishing and revoking also require the project owner’s authenticated request. Never include a report fragment in analytics, diagnostics or referrers.

Full and masked reports use the same owner checks and work without a payment provider. Optional title screening needs a dedicated Nace credential in `DREX_REVIEW_KEY`. Use synthetic titles to test. The service checks at most 12 titles per request, up to 120 selected titles at once. A project has 12 requests per day and 60 in total. The service has a separate daily cap. [Report behavior](REPORTS.md)

Apply [0.23](../supabase/migrations/20261228000600_included.sql) before [hosted quotas](../supabase/hosted/quotas.sql). Free includes three active projects with four seats across the workspace. One project can use all four. Each other project can have two people. Archiving a board releases seats for members who have no other active board. Restoring the board checks the limits again. An owner can remove members from an archived board. Invitations, unlinked roles and read-only report links do not reserve seats.

On a live store, verify the product IDs, fixed prices, renewal periods, support and policies first. Use a distinct live authorization with a null tester, separate live secrets and an approved live store. Set `POLAR_ENV=live` and `POLAR_LIVE_APPROVED=owner-approved-after-verification` only with the owner’s approval. The payment Worker uses product, subscription, checkout and order read access, checkout creation and customer portal sessions. It resumes an open checkout and reconciles a delayed delivery against the matching subscription. Neither the return URL nor local expiry grants access. Canceled plans run through the paid period when the provider reports an end date. Check that refunds, cancellation and renewal reach the correct workspace before relying on the integration.

## Optional AI suggestions in Find an action

Apply [migration 0.24](../supabase/migrations/20261228000700_finder.sql) after 0.23 and route `/api/action-suggestions` to the Worker. The endpoint uses the existing Worker proof and dedicated Nace credential described above. Keep both in Worker secrets. No inference key belongs in a browser build.

The setting starts off. A signed-in Pro or Team owner can opt in on any board. An invited Team member can use it on that Team project. The database checks the active subscription, current membership and saved account preference before reserving a request. It receives no query. Reservations include vendor failures and timeouts. Allow 20 calls per minute, 240 per person per UTC day and 2,000 total per UTC day. These counts are separate from report screening.

Only the typed query and a fixed action vocabulary go to the model. The browser resolves the returned IDs against the current board, settings and permissions. Test with invented queries and a disposable database. Confirm that a Free account, an expired plan, a revoked invitation and an opt-out never reach the classifier. Search by keyword must still work with no network.

## Adapt the hosted policies and support route

Before running your own hosted instance, replace the operator, URLs, data practices, retention windows, refund policy, vulnerability contact and effective date in `web/policies`, `scripts/policies.mjs` and `lib/policy.ts`. Update any registration version identifier and review the generated headers. The published policies describe the service at purrgress.app only.

The hosted help form uses an optional private Worker service binding named `HELP`. It is unavailable without a service implementing `create({topic,language,note,actor})` and `lookup(token)`. See [the narrow interface](../hosted/help.mjs) and its [tests](../hosted/tests/help.test.mjs). Keep ticket storage and replies behind owner authentication, separate from analytics. Never put a lookup code in a URL. For a deployment without this binding, replace the form and policy links with your own working private support channel.


### Private sales totals

An optional owner dashboard can bind to the named Worker entrypoint `Revenue` and call `summary()` after authenticating its owner. This is a private service binding with no HTTP endpoint. Restrict access to Workers you control. It returns aggregate counts and USD cents by UTC creation date and plan, never account references or individual charges. Checkout completion means that Polar reports a successful checkout. An open, confirmed or expired session does not count as a sale. The subscription snapshot is current, while a refund applies to the original order cohort. Figures exclude payout reconciliation and processing costs. If a live source is incomplete, the dashboard marks sales unavailable.
