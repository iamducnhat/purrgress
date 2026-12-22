# Using a remote AI client

[Open Purrgress](https://purrgress.app/?lang=en#import) and copy the MCP address under **Import JSON**. Add `https://www.purrgress.app/mcp` in a client that supports remote MCP over Streamable HTTP. Use the full address including `www` so the client can send a POST directly. The public server needs no key.

Try asking your agent to turn a short plan into a board.

> I want to make a twelve-photo zine by the end of next month. Ask about my schedule first. Get the Purrgress schema and show me the tasks and dependencies. Ask before sending the plan to Purrgress. If it validates, give me a private review link.

| Tool | Result |
| --- | --- |
| `get_plan_schema` | Rules, both JSON schemas and sample plans |
| `validate_plan` | Validation issues or a summary of the proposed JSON. It saves no draft. |
| `propose_project` | A review link for a valid plan. It expires in two hours. |

Open the link, check the dates, people and dependencies, then choose **Create project**. This saves the board in that browser. The agent cannot list, read, edit or delete your saved boards. The public service has no sign-up, account sync or subscription. Optional accounts are on the [roadmap](https://purrgress.app/tour?lang=en#roadmap).

## Privacy and storage

The remote service receives the JSON your AI sends. Use only content you agree to share with both services. Purrgress encrypts each proposal using a fresh AES-GCM key before writing to Workers KV. The key is in the link fragment. The browser removes it from the address, posts its digest to request the ciphertext, decrypts locally and checks the expiry and plan again. Anyone with the full URL can review the draft until it expires. A copy may remain in your AI conversation. Keep that link private.

If a review link does not work immediately, open the original link again after a minute. If it expires, ask for the JSON file and import it directly. For sensitive work you can use the standalone static edition or the [local MCP server](./HOSTING.md#connect-a-local-mcp-client).

**Usage data** starts off. If you turn it on, the hosted browser app can send a pair of fixed labels for an action. Turn it off at any time. Global Privacy Control and Do Not Track disable these optional counts. There are no tracking cookies, persistent visitor IDs or third-party analytics scripts. The edge provider still handles normal web traffic, network metadata and rate limits.

Daily totals use UTC. They cover home opens by a broad source group, tour opens, planning and review actions, copy and export requests, saved projects by method, saved JSON imports by format, tracking methods, changes to board views and themes, and failures to read or save. A project save can also report the referring site group of that browser tab. This is a separate breakdown of the same save. It cannot tell where someone first discovered the app.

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

## Deployment notes

For a fork, change the hostname allowlist, site URLs, Worker name, domain routes, rate limit namespaces and canonical metadata to your own settings. Configure a dedicated KV namespace and D1 database in the ignored Wrangler configuration. Apply the SQL migrations before deploying the Worker. Restrict the apex redirect to that hostname, preserve path and query, and avoid a second redirect in the static files. The public Worker has no dashboard or account endpoint. Review aggregate counts privately in D1 using `hosted/report.sql`. Never put credentials, production configuration or private drafts in a public archive.
