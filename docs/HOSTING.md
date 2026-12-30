# Running Purrgress

[Purrgress.app](https://www.purrgress.app/) stores local boards in your browser. A free account lets you save selected boards online, invite a teammate and discuss work on each task. It also accepts [temporary proposals from MCP clients](./REMOTE.md). You can keep using the standalone static build without a server. Choose Next.js for a local agent or add Supabase for shared boards.

If your projects are still on [the original GitHub Pages site](https://iamducnhat.github.io/purrgress/), open that address in the browser profile you used, export each board as JSON and import it at [purrgress.app](https://www.purrgress.app/?lang=en#import). The two origins have separate browser storage. Check the new copy before removing anything.

| Feature | Static site | Next.js on your machine | Next.js with Supabase |
| --- | --- | --- | --- |
| Guest projects, eight languages, six themes, JSON import and export | Yes | Yes | Yes |
| Starter templates, device copies, workflow bundles, Gantt and JSON review | Yes | Yes | Yes |
| Community publishing, language contributions, link sharing and ratings | — | — | Yes |
| Weighted progress, review decisions and formula fields | Yes | Yes | Yes |
| Account-backed proof records and teammate checks | — | — | Yes |
| Finding actions by keyboard and keyword | Yes | Yes | Yes |
| [Optional AI action suggestions](REMOTE.md#optional-ai-suggestions-in-find-an-action) | — | — | Requires a separate server adapter and user opt-in |
| Read-only reports and optional masking | — | — | Hosted Worker with report credentials |
| Plan in an external AI chat | Yes | Yes | Yes |
| Local MCP proposals and the optional Mac planner | — | Loopback only | Loopback only |
| Shared boards, account pairing, invitations and activity | — | — | Yes |

You can run the browser edition or host shared boards using this repository alone. The payment integration, private sales dashboard connection and AI ranking for paid action suggestions on purrgress.app are maintained separately. [How the public Worker handles those requests](REMOTE.md#running-without-subscription-services)

Choose Node.js 24 for the build. The package supports Node.js 22.13 and later. Run commands from the root of a clean source checkout. Keep the lockfile.

## Serve the browser edition

```sh
npm ci --ignore-scripts
npm run build:web
npm run test:web
npm run preview:web
```

Open [the local site](http://127.0.0.1:4784/purrgress/). To use another port, run `npm run preview:web -- 8080`. The preview server listens on 127.0.0.1.

The [home page](http://127.0.0.1:4784/purrgress/) includes the [hands-on examples](http://127.0.0.1:4784/purrgress/?lang=en#practice) even if this browser already has data. Use [projects.html](http://127.0.0.1:4784/purrgress/projects.html) for saved boards and [pricing.html](http://127.0.0.1:4784/purrgress/pricing.html) to compare hosted plans. This build saves boards on the device. It never opens a checkout. Keep `tour.html` for existing links and the [editable roadmap](http://127.0.0.1:4784/purrgress/tour.html?lang=en&view=roadmap). Serve the whole `out/` directory under one path.

If you have a prebuilt web archive, unzip it into an empty directory and run `python3 -m http.server 8080 --bind 127.0.0.1` there. Open [the server root](http://127.0.0.1:8080/). Opening `index.html` directly from the disk can block scripts and workers.

For a public site, upload only the contents of `out/` to an HTTPS host. Serve JavaScript and `.mjs` as JavaScript, `.woff2` as fonts and `.webp` as images. Keep the trailing slash on directory URLs and serve `index.html` at that location. Relative URLs let the same build run at the root or under a prefix such as `/purrgress/`. Revalidate the HTML on each visit.

The static build uses no environment files, authentication SDK or model endpoint. The app can read a file you select, prepare text for you to copy and validate the JSON you bring back. Your host may keep ordinary request logs. A chat service sees the text you decide to send it.

**Back up before switching hosts.** A saved project belongs to a browser profile and origin. Changing the host, protocol or port gives you a different store. Two paths on the same origin share storage. Give private work a dedicated origin. Use **Export JSON** for each project and **Import JSON** to restore it on the destination. Check the restored board before clearing anything.

Use the globe to switch languages. To open a demo in a particular language, add `?lang=ja` before `#demo`. Links accept `en`, `vi`, `ja`, `ko`, `zh-Hans`, `fr`, `es` and `pt`. Without a link preference, Purrgress tries the language you last picked, then your browser’s languages, then English.

### GitHub Pages

1. Put the source on the `main` branch of your repository. In **Settings → Pages**, choose **GitHub Actions** as the build source.
2. In **Actions → Publish browser app**, choose **Run workflow** on `main`. The [workflow](../.github/workflows/pages.yml) rebuilds the site, runs its checks and uploads only `out/`. Publishing is manual.
3. Open the deployment URL reported by the workflow. Check a direct link ending in `/?theme=calico-cat&show=finish#demo` and import the [example project](../contracts/examples/tracking.json). For a fork, update the public links in both README files to your own address.

See [GitHub’s guide to custom Pages workflows](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages). Pages serves the browser edition. It cannot run the Next.js API routes.

Signed-out defaults and local project overrides stay in this browser profile on the current origin. With account services, a first sign-in seeds the account’s defaults once. Personal views of synced projects follow the user’s membership. Removing a member also removes their view for that project. To try an AI suggestion, use [the display tools](REMOTE.md#suggest-a-layout). A suggestion contains display options only.

## Connect a local MCP client

Run `npm run local` on macOS or a Unix-like development machine. The script installs dependencies if needed, builds the app and starts a local server at [127.0.0.1:4783](http://127.0.0.1:4783/). On a Mac it also tries to build the on-device planner. You can still use JSON and MCP if Apple Intelligence is unavailable.

1. Choose **Import JSON → Connect an agent via MCP**. Copy the generated configuration into a client that supports MCP over stdio. It uses your Node executable, the absolute path to [scripts/mcp.mjs](../scripts/mcp.mjs) and the current port. Recopy it after moving the project.
2. Ask the agent to call `get_plan_schema`, write a plan, run `validate_plan` with `planJSON` and fix any errors. Have it call `propose_project` when it has a valid file.
3. Open the returned link on the same machine within two hours. Review the draft before saving it. Keep the full link private. It contains the key to the draft.

For an existing board, copy a selection as JSON under **AI & tools**. The local MCP server also supports [template drafts, instant previews and scoped board changes](./REMOTE.md). It reads the data you give it. It cannot browse your private library or save changes to a project. Use JSON for template and edit proposals over stdio. A local project proposal is stored under `.local/proposals/`. The server drops expired drafts when it receives new ones. Keep this folder and your client configuration out of Git. See [the local AI guide](./ai/LOCAL.md) for limits and data flow.

On a compatible Mac with macOS 26 or later, Apple Intelligence and the right Xcode SDK, `npm run prepare:apple` builds the local planner and reports its available languages. The planner works on the brief you submit, and you approve the draft. It requires no provider account in Purrgress.

## Run the Next.js server

For a plain server without local planning, run

```sh
npm ci --ignore-scripts
npm run build
npm start -- --hostname 127.0.0.1 --port 4783
```

Use a TLS reverse proxy on a trusted host when publishing this server. Keep `TRACKER_LOCAL_AI=off` and `TRACKER_LOCAL_MCP=off` on a public deployment. Never forward a public request to the local preview command. Check your proxy’s host and origin handling. The local endpoints are for the computer running them.

### Add accounts and collaboration

Start with a dedicated Supabase project. Before touching an existing database, back it up and compare its migration history. The [database guide](../supabase/README.md) covers a local sandbox, recovery and how to verify access with two accounts.

1. Enable the email provider and require confirmation. Set the site and redirect URLs in Supabase Auth. The Next.js build uses a password and the usual email confirmation link. Keep the link templates on that project.
2. Apply [the SQL migrations](../supabase/migrations/) once each in timestamp order, starting after the last applied version. Apply [the 1.3 plan validation update](../supabase/migrations/20261227000500_priority.sql) before serving clients that can save numeric priorities. Apply the [preferences and authors migration](../supabase/migrations/20261227000600_preferences.sql) before shipping clients that sync settings or show author pages. If you run the optional metrics Worker, apply [the aggregate counters](../hosted/migrations/0005_display.sql) to D1 before deploying it. The [connections migration](../supabase/migrations/20261227000100_connections.sql) follows the Template Hub migration. Apply it before serving the account panel and invitations. Next, apply [task history](../supabase/migrations/20261227000200_task_history.sql) so members see the same changes when they open the board. Existing projects start with empty history. Apply [subtask progress](../supabase/migrations/20261227000300_progress.sql) next for numeric slider history and progress on shared project cards. This adds no data to portable JSON. For moves between browsers and accounts, follow it with [project storage](../supabase/migrations/20261227000400_storage.sql) before updating the app. This migration preserves existing projects. It adds a receipt for each completed move out of an account so a retry can confirm the result without storing a second plan. Continue through the [1.4 plan update](../supabase/migrations/20261228000100_decisions.sql), [evidence](../supabase/migrations/20261228000200_evidence.sql), [reports](../supabase/migrations/20261228000300_reports.sql), [template translations](../supabase/migrations/20261228000400_translations.sql), [checkout records](../supabase/migrations/20261228000500_checkout.sql) and [included reports and group seats](../supabase/migrations/20261228000600_included.sql) in that order. Apply [optional hosted limits](../supabase/hosted/quotas.sql) only after 0.23. Account sign-in and sharing work without a payment provider. Expose the `public` schema through the Data API. Keep `tracker_internal` private.
3. Copy [the environment template](../.env.example) to `.env.local`. Set `NEXT_PUBLIC_SUPABASE_URL` without a trailing slash and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` to the project’s `sb_publishable_` key. Rebuild Next.js. Both values ship to the browser. Never put a service key, database password or model credential in them. Read [Supabase’s API key guide](https://supabase.com/docs/guides/api/api-keys).
4. Use two different browser profiles to test. As the owner, copy a local board to your account and pair a name on the board with a confirmed address. In the second profile accept the invitation from the bell. Verify the person can update an assigned task and cannot edit unrelated tasks with contributor access. Check that revoking access takes effect.
5. Serve the account app at the root of its HTTPS origin. Give the app camera access only on its own origin if you want live scanning. Anyone can use a QR image or paste the link without granting camera access. Keep URL fragments out of analytics and logs.
6. Keep a backup schedule for the database. An exported plan restores the work and its progress. Memberships, notifications and account links stay in the database.

Project permissions (owner, editor, contributor and viewer) are separate from quotas. The local sandbox includes test tiers and simulated mail. There is no payment checkout. The hosted planner is optional and off by default. Only an operator who has configured the server credentials, origin, database proof and explicit quotas can turn it on. Review the [operator notes](../supabase/README.md) and data being sent before enabling paid requests.

#### Sign-in on purrgress.app

The hosted build takes codes in the app. Its Supabase project needs a working SMTP sender and three [email templates](https://supabase.com/docs/guides/auth/auth-email-templates). Map **Confirm signup** to [confirmation.html](../supabase/templates/confirmation.html), **Magic link** to [magic_link.html](../supabase/templates/magic_link.html) and **Reset password** to [recovery.html](../supabase/templates/recovery.html). Test both a new address and a returning one. The first code comes from the confirmation template, the next sign-in code from the magic link template.

For [passkeys](https://supabase.com/docs/guides/auth/passkeys), set the relying party ID to `www.purrgress.app`, the origin to `https://www.purrgress.app` and the display name to `Purrgress`. The app checks the origin in [the client](../lib/cloud/client.ts). For your own hosted domain, use your own origin and relying party ID in both places. Verify that you can add a passkey, sign out, sign back in with it, remove it and sign in by email. GitHub Pages uses browser storage only.

[Back to Purrgress](../README.md) · [Verification commands](./qa/RESULTS.md) · [Reporting a problem](../SECURITY.md)
